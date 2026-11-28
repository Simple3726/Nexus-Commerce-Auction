package com.nexus.catalog.application.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyBoolean;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.ArgumentMatchers.isNull;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.nexus.catalog.application.dto.response.CategoryDetailResponse;
import com.nexus.catalog.application.dto.response.CategoryNavigationItemResponse;
import com.nexus.catalog.application.dto.response.CategoryProductResponse;
import com.nexus.catalog.application.dto.request.CategoryProductFilter;
import com.nexus.catalog.application.dto.request.CategoryProductSort;
import com.nexus.catalog.application.policy.CategoryHierarchyPolicy;
import com.nexus.catalog.domain.model.CategoryScope;
import com.nexus.catalog.domain.model.ProductCondition;
import com.nexus.catalog.domain.model.ProductCurrencyPolicy;
import com.nexus.catalog.domain.model.ProductStatus;
import com.nexus.catalog.infrastructure.exception.CatalogErrorCode;
import com.nexus.catalog.infrastructure.persistence.CategoryJpaEntity;
import com.nexus.catalog.infrastructure.persistence.CategoryJpaRepository;
import com.nexus.catalog.infrastructure.persistence.CategoryTraversalRow;
import com.nexus.catalog.infrastructure.persistence.ProductJpaEntity;
import com.nexus.catalog.infrastructure.persistence.ProductJpaRepository;
import com.nexus.common.exception.BusinessException;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;

@ExtendWith(MockitoExtension.class)
class CategoryNavigationServiceImplTest {

    @Mock
    private CategoryJpaRepository categoryRepository;

    @Mock
    private ProductJpaRepository productRepository;

    @InjectMocks
    private CategoryNavigationServiceImpl navigationService;

    @Test
    void getPublicCategories_listsActiveRootsWithStableSorting() {
        CategoryJpaEntity root = category(UUID.randomUUID(), null, "Electronics", "ACTIVE");
        Page<CategoryJpaEntity> source = new PageImpl<>(List.of(root));
        when(categoryRepository.findPublicRootsInContext(eq(CategoryScope.GLOBAL), isNull(), any(Pageable.class)))
                .thenReturn(source);

        Page<CategoryNavigationItemResponse> response = navigationService.getPublicCategories(
                CategoryScope.GLOBAL, null, null,
                PageRequest.of(0, 20)
        );

        assertThat(response.getContent()).extracting(CategoryNavigationItemResponse::id).containsExactly(root.getId());
        ArgumentCaptor<Pageable> pageableCaptor = ArgumentCaptor.forClass(Pageable.class);
        verify(categoryRepository).findPublicRootsInContext(
                eq(CategoryScope.GLOBAL), isNull(), pageableCaptor.capture());
        assertThat(pageableCaptor.getValue().getSort().getOrderFor("name").isAscending()).isTrue();
        assertThat(pageableCaptor.getValue().getSort().getOrderFor("id").isAscending()).isTrue();
    }

    @Test
    void getPublicCategories_rejectsUnknownParent() {
        UUID parentId = UUID.randomUUID();
        when(categoryRepository.findLineageInContext(
                parentId, CategoryScope.GLOBAL.name(), null, CategoryHierarchyPolicy.maxDepth())).thenReturn(List.of());

        assertThatThrownBy(() -> navigationService.getPublicCategories(
                CategoryScope.GLOBAL, null, parentId, PageRequest.of(0, 20)))
                .isInstanceOf(BusinessException.class)
                .satisfies(e -> assertThat(((BusinessException) e).getErrorCode())
                        .isEqualTo(CatalogErrorCode.CATEGORY_NOT_FOUND));
        verify(categoryRepository, never()).findPublicChildrenInContext(any(), any(), any(), any());
    }

    @Test
    void getPublicCategories_hidesActiveParentBelowInactiveAncestor() {
        CategoryJpaEntity inactiveRoot = category(UUID.randomUUID(), null, "Archived", "INACTIVE");
        CategoryJpaEntity activeParent = category(UUID.randomUUID(), inactiveRoot.getId(), "Visible-looking child", "ACTIVE");
        when(categoryRepository.findLineageInContext(
                activeParent.getId(), CategoryScope.GLOBAL.name(), null, CategoryHierarchyPolicy.maxDepth()))
                .thenReturn(List.of(inactiveRoot, activeParent));

        assertThatThrownBy(() -> navigationService.getPublicCategories(
                CategoryScope.GLOBAL, null, activeParent.getId(), PageRequest.of(0, 20)))
                .isInstanceOf(BusinessException.class)
                .satisfies(e -> assertThat(((BusinessException) e).getErrorCode())
                        .isEqualTo(CatalogErrorCode.CATEGORY_NOT_FOUND));
        verify(categoryRepository, never()).findPublicChildrenInContext(any(), any(), any(), any());
        assertThat(activeParent.getStatus()).isEqualTo("ACTIVE");
    }

    @Test
    void getPublicCategories_returnsValidEmptyPage() {
        when(categoryRepository.findPublicRootsInContext(eq(CategoryScope.GLOBAL), isNull(), any(Pageable.class)))
                .thenReturn(Page.empty(PageRequest.of(0, 20)));

        Page<CategoryNavigationItemResponse> response = navigationService.getPublicCategories(
                CategoryScope.GLOBAL, null, null,
                PageRequest.of(0, 20)
        );

        assertThat(response).isEmpty();
        assertThat(response.getTotalElements()).isZero();
    }

    @Test
    void getPublicCategories_usesTheRequestedStoreOwnerContext() {
        UUID sellerA = UUID.randomUUID();
        CategoryJpaEntity storeARoot = category(UUID.randomUUID(), null, "Store A", "ACTIVE");
        storeARoot.setScope(CategoryScope.STORE);
        storeARoot.setSellerId(sellerA);
        when(categoryRepository.findPublicRootsInContext(eq(CategoryScope.STORE), eq(sellerA), any(Pageable.class)))
                .thenReturn(new PageImpl<>(List.of(storeARoot)));

        Page<CategoryNavigationItemResponse> response = navigationService.getPublicCategories(
                CategoryScope.STORE, sellerA, null, PageRequest.of(0, 20));

        assertThat(response.getContent()).extracting(CategoryNavigationItemResponse::id)
                .containsExactly(storeARoot.getId());
        verify(categoryRepository).findPublicRootsInContext(eq(CategoryScope.STORE), eq(sellerA), any(Pageable.class));
    }

    @Test
    void getPublicCategoryDetail_acceptsAValidThreeLevelLineageAndBuildsBreadcrumbs() {
        CategoryJpaEntity root = category(UUID.randomUUID(), null, "Electronics", "ACTIVE");
        CategoryJpaEntity parent = category(UUID.randomUUID(), root.getId(), "Headphones", "ACTIVE");
        CategoryJpaEntity selected = category(UUID.randomUUID(), parent.getId(), "Bluetooth", "ACTIVE");
        parent.setLevel(2);
        selected.setLevel(CategoryHierarchyPolicy.maxDepth());
        when(categoryRepository.findLineageInContext(
                selected.getId(), CategoryScope.GLOBAL.name(), null, CategoryHierarchyPolicy.maxDepth()))
                .thenReturn(List.of(root, parent, selected));

        CategoryDetailResponse response = navigationService.getPublicCategoryDetail(
                CategoryScope.GLOBAL, null, selected.getId());

        assertThat(response.breadcrumbs()).extracting(breadcrumb -> breadcrumb.name())
                .containsExactly("Electronics", "Headphones", "Bluetooth");
    }

    @Test
    void getPublicCategoryDetail_rejectsInactiveSelectedCategory() {
        CategoryJpaEntity inactive = category(UUID.randomUUID(), null, "Hidden", "INACTIVE");
        when(categoryRepository.findLineageInContext(
                inactive.getId(), CategoryScope.GLOBAL.name(), null, CategoryHierarchyPolicy.maxDepth()))
                .thenReturn(List.of(inactive));

        assertThatThrownBy(() -> navigationService.getPublicCategoryDetail(CategoryScope.GLOBAL, null, inactive.getId()))
                .isInstanceOf(BusinessException.class)
                .satisfies(e -> assertThat(((BusinessException) e).getErrorCode())
                        .isEqualTo(CatalogErrorCode.CATEGORY_NOT_FOUND));
    }

    @Test
    void getPublicCategoryDetail_rejectsSoftDeletedSelectedCategory() {
        CategoryJpaEntity deleted = category(UUID.randomUUID(), null, "Deleted", "ACTIVE");
        deleted.setDeletedAt(Instant.now());
        when(categoryRepository.findLineageInContext(
                deleted.getId(), CategoryScope.GLOBAL.name(), null, CategoryHierarchyPolicy.maxDepth()))
                .thenReturn(List.of(deleted));

        assertThatThrownBy(() -> navigationService.getPublicCategoryDetail(CategoryScope.GLOBAL, null, deleted.getId()))
                .isInstanceOf(BusinessException.class)
                .satisfies(e -> assertThat(((BusinessException) e).getErrorCode())
                        .isEqualTo(CatalogErrorCode.CATEGORY_NOT_FOUND));
    }

    @Test
    void getPublicCategoryDetail_hidesActiveChildBelowInactiveAncestor() {
        CategoryJpaEntity inactiveRoot = category(UUID.randomUUID(), null, "Archived", "INACTIVE");
        CategoryJpaEntity activeChild = category(UUID.randomUUID(), inactiveRoot.getId(), "Child", "ACTIVE");
        when(categoryRepository.findLineageInContext(
                activeChild.getId(), CategoryScope.GLOBAL.name(), null, CategoryHierarchyPolicy.maxDepth()))
                .thenReturn(List.of(inactiveRoot, activeChild));

        assertThatThrownBy(() -> navigationService.getPublicCategoryDetail(CategoryScope.GLOBAL, null, activeChild.getId()))
                .isInstanceOf(BusinessException.class)
                .satisfies(e -> assertThat(((BusinessException) e).getErrorCode())
                        .isEqualTo(CatalogErrorCode.CATEGORY_NOT_FOUND));
        assertThat(activeChild.getStatus()).isEqualTo("ACTIVE");
    }

    @Test
    void getPublicCategoryDetail_hidesInactiveAncestorBeforeReportingItsMissingParent() {
        CategoryJpaEntity inactiveAncestor = category(UUID.randomUUID(), UUID.randomUUID(), "Archived", "INACTIVE");
        CategoryJpaEntity activeChild = category(UUID.randomUUID(), inactiveAncestor.getId(), "Child", "ACTIVE");
        when(categoryRepository.findLineageInContext(
                activeChild.getId(), CategoryScope.GLOBAL.name(), null, CategoryHierarchyPolicy.maxDepth()))
                .thenReturn(List.of(inactiveAncestor, activeChild));

        assertThatThrownBy(() -> navigationService.getPublicCategoryDetail(
                CategoryScope.GLOBAL, null, activeChild.getId()))
                .isInstanceOf(BusinessException.class)
                .satisfies(e -> assertThat(((BusinessException) e).getErrorCode())
                        .isEqualTo(CatalogErrorCode.CATEGORY_NOT_FOUND));
    }

    @Test
    void getPublicCategoryDetail_hidesBranchBelowSoftDeletedAncestor() {
        CategoryJpaEntity deletedRoot = category(UUID.randomUUID(), null, "Deleted root", "ACTIVE");
        deletedRoot.setDeletedAt(Instant.now());
        CategoryJpaEntity activeChild = category(UUID.randomUUID(), deletedRoot.getId(), "Child", "ACTIVE");
        when(categoryRepository.findLineageInContext(
                activeChild.getId(), CategoryScope.GLOBAL.name(), null, CategoryHierarchyPolicy.maxDepth()))
                .thenReturn(List.of(deletedRoot, activeChild));

        assertThatThrownBy(() -> navigationService.getPublicCategoryDetail(CategoryScope.GLOBAL, null, activeChild.getId()))
                .isInstanceOf(BusinessException.class)
                .satisfies(e -> assertThat(((BusinessException) e).getErrorCode())
                        .isEqualTo(CatalogErrorCode.CATEGORY_NOT_FOUND));
    }

    @Test
    void getPublicCategoryDetail_rejectsMissingAncestorWithoutReturningDetail() {
        CategoryJpaEntity child = category(UUID.randomUUID(), UUID.randomUUID(), "Orphan", "ACTIVE");
        when(categoryRepository.findLineageInContext(
                child.getId(), CategoryScope.GLOBAL.name(), null, CategoryHierarchyPolicy.maxDepth()))
                .thenReturn(List.of(child));

        assertThatThrownBy(() -> navigationService.getPublicCategoryDetail(CategoryScope.GLOBAL, null, child.getId()))
                .isInstanceOf(BusinessException.class)
                .satisfies(e -> assertThat(((BusinessException) e).getErrorCode())
                        .isEqualTo(CatalogErrorCode.CATEGORY_HIERARCHY_INVALID));
    }

    @Test
    void getPublicCategoryDetail_rejectsParentCycles() {
        CategoryJpaEntity selected = category(UUID.randomUUID(), null, "A", "ACTIVE");
        CategoryJpaEntity parent = category(UUID.randomUUID(), selected.getId(), "B", "ACTIVE");
        selected.setParentId(parent.getId());
        when(categoryRepository.findLineageInContext(
                selected.getId(), CategoryScope.GLOBAL.name(), null, CategoryHierarchyPolicy.maxDepth()))
                .thenReturn(List.of(parent, selected));

        assertThatThrownBy(() -> navigationService.getPublicCategoryDetail(CategoryScope.GLOBAL, null, selected.getId()))
                .isInstanceOf(BusinessException.class)
                .satisfies(e -> assertThat(((BusinessException) e).getErrorCode())
                        .isEqualTo(CatalogErrorCode.CATEGORY_HIERARCHY_INVALID));
    }

    @Test
    void getPublicCategoryDetail_rejectsLineageDeeperThanTheDatabaseHierarchyPolicy() {
        CategoryJpaEntity root = category(UUID.randomUUID(), null, "Root", "ACTIVE");
        CategoryJpaEntity levelTwo = category(UUID.randomUUID(), root.getId(), "Level two", "ACTIVE");
        CategoryJpaEntity levelThree = category(UUID.randomUUID(), levelTwo.getId(), "Level three", "ACTIVE");
        CategoryJpaEntity levelFour = category(UUID.randomUUID(), levelThree.getId(), "Level four", "ACTIVE");
        levelTwo.setLevel(2);
        levelThree.setLevel(3);
        levelFour.setLevel(CategoryHierarchyPolicy.maxDepth() + 1);

        when(categoryRepository.findLineageInContext(
                levelFour.getId(), CategoryScope.GLOBAL.name(), null, CategoryHierarchyPolicy.maxDepth()))
                .thenReturn(List.of(levelTwo, levelThree, levelFour));

        assertThatThrownBy(() -> navigationService.getPublicCategoryDetail(
                CategoryScope.GLOBAL, null, levelFour.getId()))
                .isInstanceOf(BusinessException.class)
                .satisfies(e -> assertThat(((BusinessException) e).getErrorCode())
                        .isEqualTo(CatalogErrorCode.CATEGORY_HIERARCHY_INVALID));
        verify(categoryRepository, never()).findByIdInContext(root.getId(), CategoryScope.GLOBAL, null);
    }

    @Test
    void getPublicProductsByCategory_usesLineageValidationAndOneTargetedProductQueryForGlobalScope() {
        CategoryJpaEntity root = category(UUID.randomUUID(), null, "Electronics", "ACTIVE");
        CategoryJpaEntity child = category(UUID.randomUUID(), root.getId(), "Headphones", "ACTIVE");
        CategoryJpaEntity grandchild = category(UUID.randomUUID(), child.getId(), "Bluetooth", "ACTIVE");
        ProductJpaEntity directProduct = product(root.getId());
        ProductJpaEntity childProduct = product(child.getId());
        ProductJpaEntity multiCategoryProduct = product(root.getId());
        Page<ProductJpaEntity> products = new PageImpl<>(
                List.of(directProduct, childProduct, multiCategoryProduct),
                PageRequest.of(0, 2),
                3
        );

        when(categoryRepository.findLineageInContext(
                root.getId(), CategoryScope.GLOBAL.name(), null, CategoryHierarchyPolicy.maxDepth()))
                .thenReturn(List.of(root));
        when(productRepository.findActivePublicProductsBySelectedCategory(
                any(), any(), any(), anyInt(), anyInt(), any())).thenReturn(products);
        Page<CategoryProductResponse> response = navigationService.getPublicProductsByCategory(
                CategoryScope.GLOBAL, null, root.getId(), PageRequest.of(0, 2));

        assertThat(response.getTotalElements()).isEqualTo(3);
        assertThat(response.getContent()).extracting(CategoryProductResponse::id)
                .containsExactly(directProduct.getId(), childProduct.getId(), multiCategoryProduct.getId());
        assertThat(CategoryProductResponse.class.getRecordComponents())
                .extracting(component -> component.getName())
                .doesNotContain("categoryId", "categoryIds");
        assertThat(directProduct.getStatus()).isEqualTo(ProductStatus.ACTIVE);
        assertThat(childProduct.getStatus()).isEqualTo(ProductStatus.ACTIVE);
        assertThat(multiCategoryProduct.getStatus()).isEqualTo(ProductStatus.ACTIVE);

        ArgumentCaptor<Pageable> pageableCaptor = ArgumentCaptor.forClass(Pageable.class);
        verify(productRepository).findActivePublicProductsBySelectedCategory(
                eq(root.getId()),
                eq(CategoryScope.GLOBAL.name()),
                isNull(),
                eq(1),
                eq(CategoryHierarchyPolicy.maxDepth()),
                pageableCaptor.capture());
        verify(categoryRepository).findLineageInContext(
                root.getId(), CategoryScope.GLOBAL.name(), null, CategoryHierarchyPolicy.maxDepth());
        verify(categoryRepository, never()).findByIdInContext(any(), any(), any());
        verify(categoryRepository, never()).findByParentIdInContext(any(), any(), any());
        verify(categoryRepository, never()).findPublicDescendantTraversalInContext(
                any(), any(), any(), anyInt(), anyInt());
        assertThat(pageableCaptor.getValue().getPageNumber()).isZero();
        assertThat(pageableCaptor.getValue().getPageSize()).isEqualTo(2);
        assertThat(pageableCaptor.getValue().getSort().isUnsorted()).isTrue();
    }

    @Test
    void getPublicProductsByCategory_bindsTypedFilterAndVndPricePolicyToTargetedQuery() {
        CategoryJpaEntity root = category(UUID.randomUUID(), null, "Electronics", "ACTIVE");
        ProductJpaEntity product = product(root.getId());
        CategoryProductFilter filter = new CategoryProductFilter(
                new BigDecimal("10000"), new BigDecimal("20000"), ProductCondition.NEW, CategoryProductSort.PRICE_ASC);
        when(categoryRepository.findLineageInContext(
                root.getId(), CategoryScope.GLOBAL.name(), null, CategoryHierarchyPolicy.maxDepth()))
                .thenReturn(List.of(root));
        when(productRepository.findActivePublicProductsBySelectedCategoryFiltered(
                any(), any(), any(), anyInt(), anyInt(), any(), any(), any(), any(), anyBoolean(), any(), any()))
                .thenReturn(new PageImpl<>(List.of(product), PageRequest.of(0, 20), 1));

        Page<CategoryProductResponse> response = navigationService.getPublicProductsByCategory(
                CategoryScope.GLOBAL, null, root.getId(), filter, PageRequest.of(0, 20));

        assertThat(response.getContent()).extracting(CategoryProductResponse::id).containsExactly(product.getId());
        verify(productRepository).findActivePublicProductsBySelectedCategoryFiltered(
                eq(root.getId()),
                eq(CategoryScope.GLOBAL.name()),
                isNull(),
                eq(1),
                eq(CategoryHierarchyPolicy.maxDepth()),
                eq(new BigDecimal("10000")),
                eq(new BigDecimal("20000")),
                eq(ProductCondition.NEW.name()),
                eq(CategoryProductSort.PRICE_ASC.name()),
                eq(true),
                eq(ProductCurrencyPolicy.VND),
                any());
        verify(productRepository, never()).findActivePublicProductsBySelectedCategory(
                any(), any(), any(), anyInt(), anyInt(), any());
    }

    @Test
    void getPublicProductsByCategory_rejectsLikeNewFilterBeforeAnyCategoryQuery() {
        assertThatThrownBy(() -> navigationService.getPublicProductsByCategory(
                CategoryScope.GLOBAL,
                null,
                UUID.randomUUID(),
                new CategoryProductFilter(null, null, ProductCondition.LIKE_NEW, CategoryProductSort.NEWEST),
                PageRequest.of(0, 20)))
                .isInstanceOf(BusinessException.class)
                .satisfies(error -> assertThat(((BusinessException) error).getErrorCode())
                        .isEqualTo(CatalogErrorCode.INVALID_REQUEST));
        verify(categoryRepository, never()).findLineageInContext(any(), any(), any(), anyInt());
        verify(productRepository, never()).findActivePublicProductsBySelectedCategory(
                any(), any(), any(), anyInt(), anyInt(), any());
        verify(productRepository, never()).findActivePublicProductsBySelectedCategoryFiltered(
                any(), any(), any(), anyInt(), anyInt(), any(), any(), any(), any(), anyBoolean(), any(), any());
    }

    @Test
    void getPublicProductsByCategory_prunesInactiveChildBranch() {
        CategoryJpaEntity root = category(UUID.randomUUID(), null, "Electronics", "ACTIVE");
        CategoryJpaEntity inactiveChild = category(UUID.randomUUID(), root.getId(), "Archived", "INACTIVE");
        CategoryJpaEntity activeGrandchild = category(UUID.randomUUID(), inactiveChild.getId(), "Legacy item", "ACTIVE");
        when(categoryRepository.findLineageInContext(
                root.getId(), CategoryScope.GLOBAL.name(), null, CategoryHierarchyPolicy.maxDepth()))
                .thenReturn(List.of(root));
        when(productRepository.findActivePublicProductsBySelectedCategory(
                any(), any(), any(), anyInt(), anyInt(), any()))
                .thenReturn(Page.empty(PageRequest.of(0, 20)));

        Page<CategoryProductResponse> response = navigationService.getPublicProductsByCategory(
                CategoryScope.GLOBAL, null, root.getId(), PageRequest.of(0, 20));

        assertThat(response).isEmpty();
        verify(productRepository).findActivePublicProductsBySelectedCategory(
                eq(root.getId()),
                eq(CategoryScope.GLOBAL.name()),
                isNull(),
                eq(1),
                eq(CategoryHierarchyPolicy.maxDepth()),
                any());
        verify(categoryRepository, never()).findPublicDescendantTraversalInContext(
                any(), any(), any(), anyInt(), anyInt());
        assertThat(inactiveChild.getStatus()).isEqualTo("INACTIVE");
        assertThat(activeGrandchild.getStatus()).isEqualTo("ACTIVE");
    }

    @Test
    void getPublicProductsByCategory_hidesSelectedCategoryBelowInactiveGrandparent() {
        CategoryJpaEntity inactiveGrandparent = category(UUID.randomUUID(), null, "Archived", "INACTIVE");
        CategoryJpaEntity activeParent = category(UUID.randomUUID(), inactiveGrandparent.getId(), "Parent", "ACTIVE");
        CategoryJpaEntity activeChild = category(UUID.randomUUID(), activeParent.getId(), "Child", "ACTIVE");
        when(categoryRepository.findLineageInContext(
                activeChild.getId(), CategoryScope.GLOBAL.name(), null, CategoryHierarchyPolicy.maxDepth()))
                .thenReturn(List.of(inactiveGrandparent, activeParent, activeChild));

        assertThatThrownBy(() -> navigationService.getPublicProductsByCategory(
                CategoryScope.GLOBAL, null, activeChild.getId(), PageRequest.of(0, 20)))
                .isInstanceOf(BusinessException.class)
                .satisfies(e -> assertThat(((BusinessException) e).getErrorCode())
                        .isEqualTo(CatalogErrorCode.CATEGORY_NOT_FOUND));
        verify(productRepository, never()).findActivePublicProductsBySelectedCategory(
                any(), any(), any(), anyInt(), anyInt(), any());
        assertThat(activeParent.getStatus()).isEqualTo("ACTIVE");
        assertThat(activeChild.getStatus()).isEqualTo("ACTIVE");
    }

    @Test
    void getPublicProductsByStoreCategory_rejectsACycleReportedByTheRecursiveDescendantTraversal() {
        UUID sellerId = UUID.randomUUID();
        CategoryJpaEntity root = category(UUID.randomUUID(), null, "Electronics", "ACTIVE");
        root.setScope(CategoryScope.STORE);
        root.setSellerId(sellerId);
        when(categoryRepository.findLineageInContext(
                root.getId(), CategoryScope.STORE.name(), sellerId, CategoryHierarchyPolicy.maxDepth()))
                .thenReturn(List.of(root));
        when(categoryRepository.findPublicDescendantTraversalInContext(
                root.getId(), CategoryScope.STORE.name(), sellerId, 1, CategoryHierarchyPolicy.maxDepth()))
                .thenReturn(List.of(
                        traversalRow(root.getId(), false),
                        traversalRow(root.getId(), true)
                ));

        assertThatThrownBy(() -> navigationService.getPublicProductsByCategory(
                CategoryScope.STORE, sellerId, root.getId(), PageRequest.of(0, 20)))
                .isInstanceOf(BusinessException.class)
                .satisfies(e -> assertThat(((BusinessException) e).getErrorCode())
                        .isEqualTo(CatalogErrorCode.CATEGORY_HIERARCHY_INVALID));
        verify(productRepository, never()).findActiveProductsByEligibleCategoryIdsForSeller(any(), any(), any());
        verify(productRepository, never()).findActivePublicProductsBySelectedCategory(
                any(), any(), any(), anyInt(), anyInt(), any());
    }

    @Test
    void getPublicProductsByCategory_doesNotQueryDescendantsAtTheMaximumDepth() {
        CategoryJpaEntity root = category(UUID.randomUUID(), null, "Root", "ACTIVE");
        CategoryJpaEntity parent = category(UUID.randomUUID(), root.getId(), "Parent", "ACTIVE");
        CategoryJpaEntity selected = category(UUID.randomUUID(), parent.getId(), "Leaf", "ACTIVE");
        selected.setLevel(CategoryHierarchyPolicy.maxDepth());
        ProductJpaEntity product = product(selected.getId());
        when(categoryRepository.findLineageInContext(
                selected.getId(), CategoryScope.GLOBAL.name(), null, CategoryHierarchyPolicy.maxDepth()))
                .thenReturn(List.of(root, parent, selected));
        when(productRepository.findActivePublicProductsBySelectedCategory(
                any(), any(), any(), anyInt(), anyInt(), any()))
                .thenReturn(new PageImpl<>(List.of(product), PageRequest.of(0, 20), 1));

        Page<CategoryProductResponse> response = navigationService.getPublicProductsByCategory(
                CategoryScope.GLOBAL, null, selected.getId(), PageRequest.of(0, 20));

        assertThat(response.getContent()).extracting(CategoryProductResponse::id).containsExactly(product.getId());
        verify(categoryRepository, never()).findPublicDescendantTraversalInContext(
                any(), any(), any(), anyInt(), anyInt());
        verify(productRepository).findActivePublicProductsBySelectedCategory(
                eq(selected.getId()),
                eq(CategoryScope.GLOBAL.name()),
                isNull(),
                eq(CategoryHierarchyPolicy.maxDepth()),
                eq(CategoryHierarchyPolicy.maxDepth()),
                any());
    }

    @Test
    void getPublicProductsByCategory_returnsValidEmptyPage() {
        CategoryJpaEntity root = category(UUID.randomUUID(), null, "Electronics", "ACTIVE");
        when(categoryRepository.findLineageInContext(
                root.getId(), CategoryScope.GLOBAL.name(), null, CategoryHierarchyPolicy.maxDepth()))
                .thenReturn(List.of(root));
        when(productRepository.findActivePublicProductsBySelectedCategory(
                any(), any(), any(), anyInt(), anyInt(), any()))
                .thenReturn(Page.empty(PageRequest.of(1, 10)));

        Page<CategoryProductResponse> response = navigationService.getPublicProductsByCategory(
                CategoryScope.GLOBAL, null, root.getId(), PageRequest.of(1, 10));

        assertThat(response).isEmpty();
        assertThat(response.getTotalElements()).isZero();
        verify(categoryRepository, never()).findPublicDescendantTraversalInContext(
                any(), any(), any(), anyInt(), anyInt());
    }

    @Test
    void getPublicProductsByStoreCategoryUsesSellerConstrainedQuery() {
        UUID sellerA = UUID.randomUUID();
        CategoryJpaEntity storeRoot = category(UUID.randomUUID(), null, "Store A", "ACTIVE");
        storeRoot.setScope(CategoryScope.STORE);
        storeRoot.setSellerId(sellerA);
        ProductJpaEntity sellerAProduct = product(storeRoot.getId());
        sellerAProduct.setSellerId(sellerA);
        when(categoryRepository.findLineageInContext(
                storeRoot.getId(), CategoryScope.STORE.name(), sellerA, CategoryHierarchyPolicy.maxDepth()))
                .thenReturn(List.of(storeRoot));
        when(categoryRepository.findPublicDescendantTraversalInContext(
                storeRoot.getId(), CategoryScope.STORE.name(), sellerA, 1, CategoryHierarchyPolicy.maxDepth()))
                .thenReturn(List.of(traversalRow(storeRoot.getId(), false)));
        when(productRepository.findActiveProductsByEligibleCategoryIdsForSeller(any(), eq(sellerA), any()))
                .thenReturn(new PageImpl<>(List.of(sellerAProduct), PageRequest.of(0, 20), 1));

        Page<CategoryProductResponse> response = navigationService.getPublicProductsByCategory(
                CategoryScope.STORE, sellerA, storeRoot.getId(), PageRequest.of(0, 20));

        assertThat(response.getContent()).extracting(CategoryProductResponse::id).containsExactly(sellerAProduct.getId());
        verify(productRepository).findActiveProductsByEligibleCategoryIdsForSeller(
                eq(Set.of(storeRoot.getId())), eq(sellerA), any());
        verify(productRepository, never()).findActivePublicProductsBySelectedCategory(
                any(), any(), any(), anyInt(), anyInt(), any());
    }

    @Test
    void getPublicCategoryDetailBySlug_resolvesActiveCategoryAndBreadcrumbs() {
        UUID rootId = UUID.randomUUID();
        UUID childId = UUID.randomUUID();
        CategoryJpaEntity root = category(rootId, null, "Thời trang & Đồ hiệu xa xỉ", "ACTIVE");
        root.setSlug("thoi-trang-do-hieu-xa-xi");
        CategoryJpaEntity child = category(childId, rootId, "Áo sơ mi & Áo polo", "ACTIVE");
        child.setLevel(2);
        child.setSlug("ao-so-mi-ao-polo");

        when(categoryRepository.findActiveBySlugInContext("ao-so-mi-ao-polo", CategoryScope.GLOBAL, null))
                .thenReturn(java.util.Optional.of(child));
        when(categoryRepository.findLineageInContext(
                childId, CategoryScope.GLOBAL.name(), null, CategoryHierarchyPolicy.maxDepth()))
                .thenReturn(List.of(root, child));

        CategoryDetailResponse response = navigationService.getPublicCategoryDetailBySlug(
                CategoryScope.GLOBAL, null, "ao-so-mi-ao-polo");

        assertThat(response.id()).isEqualTo(childId);
        assertThat(response.slug()).isEqualTo("ao-so-mi-ao-polo");
        assertThat(response.breadcrumbs()).hasSize(2);
        assertThat(response.breadcrumbs().get(0).slug()).isEqualTo("thoi-trang-do-hieu-xa-xi");
        assertThat(response.breadcrumbs().get(1).slug()).isEqualTo("ao-so-mi-ao-polo");
    }

    @Test
    void getPublicCategoryDetailBySlug_throwsNotFoundWhenMissingOrBlank() {
        assertThatThrownBy(() -> navigationService.getPublicCategoryDetailBySlug(
                CategoryScope.GLOBAL, null, "   "))
                .isInstanceOf(BusinessException.class)
                .satisfies(e -> assertThat(((BusinessException) e).getErrorCode())
                        .isEqualTo(CatalogErrorCode.CATEGORY_NOT_FOUND));

        when(categoryRepository.findActiveBySlugInContext("khong-ton-tai", CategoryScope.GLOBAL, null))
                .thenReturn(java.util.Optional.empty());

        assertThatThrownBy(() -> navigationService.getPublicCategoryDetailBySlug(
                CategoryScope.GLOBAL, null, "khong-ton-tai"))
                .isInstanceOf(BusinessException.class)
                .satisfies(e -> assertThat(((BusinessException) e).getErrorCode())
                        .isEqualTo(CatalogErrorCode.CATEGORY_NOT_FOUND));
    }

    private CategoryJpaEntity category(UUID id, UUID parentId, String name, String status) {
        return CategoryJpaEntity.builder()
                .id(id)
                .parentId(parentId)
                .name(name)
                .level(parentId == null ? 1 : 2)
                .status(status)
                .scope(CategoryScope.GLOBAL)
                .build();
    }

    private ProductJpaEntity product(UUID categoryId) {
        return ProductJpaEntity.builder()
                .id(UUID.randomUUID())
                .categoryId(categoryId)
                .sellerId(UUID.randomUUID())
                .name("Product")
                .condition(ProductCondition.NEW)
                .displayPrice(BigDecimal.TEN)
                .status(ProductStatus.ACTIVE)
                .build();
    }

    private CategoryTraversalRow traversalRow(UUID categoryId, boolean cycleDetected) {
        return new CategoryTraversalRow() {
            @Override
            public UUID getCategoryId() {
                return categoryId;
            }

            @Override
            public boolean isCycleDetected() {
                return cycleDetected;
            }
        };
    }

}
