package com.nexus.catalog.application.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.ArgumentMatchers.isNull;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.nexus.catalog.application.dto.response.CategoryDetailResponse;
import com.nexus.catalog.application.dto.response.CategoryNavigationItemResponse;
import com.nexus.catalog.application.dto.response.CategoryProductResponse;
import com.nexus.catalog.application.policy.CategoryHierarchyPolicy;
import com.nexus.catalog.domain.model.CategoryScope;
import com.nexus.catalog.domain.model.ProductCondition;
import com.nexus.catalog.domain.model.ProductStatus;
import com.nexus.catalog.infrastructure.exception.CatalogErrorCode;
import com.nexus.catalog.infrastructure.persistence.CategoryJpaEntity;
import com.nexus.catalog.infrastructure.persistence.CategoryJpaRepository;
import com.nexus.catalog.infrastructure.persistence.ProductJpaEntity;
import com.nexus.catalog.infrastructure.persistence.ProductJpaRepository;
import com.nexus.common.exception.BusinessException;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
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
        when(categoryRepository.findByIdInContext(parentId, CategoryScope.GLOBAL, null)).thenReturn(Optional.empty());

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
        when(categoryRepository.findByIdInContext(activeParent.getId(), CategoryScope.GLOBAL, null)).thenReturn(Optional.of(activeParent));
        when(categoryRepository.findByIdInContext(inactiveRoot.getId(), CategoryScope.GLOBAL, null)).thenReturn(Optional.of(inactiveRoot));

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
        when(categoryRepository.findByIdInContext(selected.getId(), CategoryScope.GLOBAL, null)).thenReturn(Optional.of(selected));
        when(categoryRepository.findByIdInContext(parent.getId(), CategoryScope.GLOBAL, null)).thenReturn(Optional.of(parent));
        when(categoryRepository.findByIdInContext(root.getId(), CategoryScope.GLOBAL, null)).thenReturn(Optional.of(root));

        CategoryDetailResponse response = navigationService.getPublicCategoryDetail(
                CategoryScope.GLOBAL, null, selected.getId());

        assertThat(response.breadcrumbs()).extracting(breadcrumb -> breadcrumb.name())
                .containsExactly("Electronics", "Headphones", "Bluetooth");
    }

    @Test
    void getPublicCategoryDetail_rejectsInactiveSelectedCategory() {
        CategoryJpaEntity inactive = category(UUID.randomUUID(), null, "Hidden", "INACTIVE");
        when(categoryRepository.findByIdInContext(inactive.getId(), CategoryScope.GLOBAL, null)).thenReturn(Optional.of(inactive));

        assertThatThrownBy(() -> navigationService.getPublicCategoryDetail(CategoryScope.GLOBAL, null, inactive.getId()))
                .isInstanceOf(BusinessException.class)
                .satisfies(e -> assertThat(((BusinessException) e).getErrorCode())
                        .isEqualTo(CatalogErrorCode.CATEGORY_NOT_FOUND));
    }

    @Test
    void getPublicCategoryDetail_rejectsSoftDeletedSelectedCategory() {
        CategoryJpaEntity deleted = category(UUID.randomUUID(), null, "Deleted", "ACTIVE");
        deleted.setDeletedAt(Instant.now());
        when(categoryRepository.findByIdInContext(deleted.getId(), CategoryScope.GLOBAL, null)).thenReturn(Optional.of(deleted));

        assertThatThrownBy(() -> navigationService.getPublicCategoryDetail(CategoryScope.GLOBAL, null, deleted.getId()))
                .isInstanceOf(BusinessException.class)
                .satisfies(e -> assertThat(((BusinessException) e).getErrorCode())
                        .isEqualTo(CatalogErrorCode.CATEGORY_NOT_FOUND));
    }

    @Test
    void getPublicCategoryDetail_hidesActiveChildBelowInactiveAncestor() {
        CategoryJpaEntity inactiveRoot = category(UUID.randomUUID(), null, "Archived", "INACTIVE");
        CategoryJpaEntity activeChild = category(UUID.randomUUID(), inactiveRoot.getId(), "Child", "ACTIVE");
        when(categoryRepository.findByIdInContext(activeChild.getId(), CategoryScope.GLOBAL, null)).thenReturn(Optional.of(activeChild));
        when(categoryRepository.findByIdInContext(inactiveRoot.getId(), CategoryScope.GLOBAL, null)).thenReturn(Optional.of(inactiveRoot));

        assertThatThrownBy(() -> navigationService.getPublicCategoryDetail(CategoryScope.GLOBAL, null, activeChild.getId()))
                .isInstanceOf(BusinessException.class)
                .satisfies(e -> assertThat(((BusinessException) e).getErrorCode())
                        .isEqualTo(CatalogErrorCode.CATEGORY_NOT_FOUND));
        assertThat(activeChild.getStatus()).isEqualTo("ACTIVE");
    }

    @Test
    void getPublicCategoryDetail_hidesBranchBelowSoftDeletedAncestor() {
        CategoryJpaEntity deletedRoot = category(UUID.randomUUID(), null, "Deleted root", "ACTIVE");
        deletedRoot.setDeletedAt(Instant.now());
        CategoryJpaEntity activeChild = category(UUID.randomUUID(), deletedRoot.getId(), "Child", "ACTIVE");
        when(categoryRepository.findByIdInContext(activeChild.getId(), CategoryScope.GLOBAL, null)).thenReturn(Optional.of(activeChild));
        when(categoryRepository.findByIdInContext(deletedRoot.getId(), CategoryScope.GLOBAL, null)).thenReturn(Optional.of(deletedRoot));

        assertThatThrownBy(() -> navigationService.getPublicCategoryDetail(CategoryScope.GLOBAL, null, activeChild.getId()))
                .isInstanceOf(BusinessException.class)
                .satisfies(e -> assertThat(((BusinessException) e).getErrorCode())
                        .isEqualTo(CatalogErrorCode.CATEGORY_NOT_FOUND));
    }

    @Test
    void getPublicCategoryDetail_rejectsMissingAncestorWithoutReturningDetail() {
        CategoryJpaEntity child = category(UUID.randomUUID(), UUID.randomUUID(), "Orphan", "ACTIVE");
        when(categoryRepository.findByIdInContext(child.getId(), CategoryScope.GLOBAL, null)).thenReturn(Optional.of(child));
        when(categoryRepository.findByIdInContext(child.getParentId(), CategoryScope.GLOBAL, null)).thenReturn(Optional.empty());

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
        when(categoryRepository.findByIdInContext(selected.getId(), CategoryScope.GLOBAL, null)).thenReturn(Optional.of(selected));
        when(categoryRepository.findByIdInContext(parent.getId(), CategoryScope.GLOBAL, null)).thenReturn(Optional.of(parent));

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

        when(categoryRepository.findByIdInContext(levelFour.getId(), CategoryScope.GLOBAL, null))
                .thenReturn(Optional.of(levelFour));
        when(categoryRepository.findByIdInContext(levelThree.getId(), CategoryScope.GLOBAL, null))
                .thenReturn(Optional.of(levelThree));
        when(categoryRepository.findByIdInContext(levelTwo.getId(), CategoryScope.GLOBAL, null))
                .thenReturn(Optional.of(levelTwo));

        assertThatThrownBy(() -> navigationService.getPublicCategoryDetail(
                CategoryScope.GLOBAL, null, levelFour.getId()))
                .isInstanceOf(BusinessException.class)
                .satisfies(e -> assertThat(((BusinessException) e).getErrorCode())
                        .isEqualTo(CatalogErrorCode.CATEGORY_HIERARCHY_INVALID));
        verify(categoryRepository, never()).findByIdInContext(root.getId(), CategoryScope.GLOBAL, null);
    }

    @Test
    void getPublicProductsByCategory_includesDirectChildrenAndGrandchildrenWithoutDuplicates() {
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

        when(categoryRepository.findByIdInContext(root.getId(), CategoryScope.GLOBAL, null)).thenReturn(Optional.of(root));
        when(categoryRepository.findByParentIdInContext(any(), eq(CategoryScope.GLOBAL), isNull())).thenReturn(
                List.of(child), List.of(grandchild), List.of()
        );
        when(productRepository.findActivePublicProductsByCategoryIds(any(), anyInt(), any())).thenReturn(products);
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

        @SuppressWarnings("unchecked")
        ArgumentCaptor<Set<UUID>> categoryIdsCaptor = ArgumentCaptor.forClass(Set.class);
        ArgumentCaptor<Pageable> pageableCaptor = ArgumentCaptor.forClass(Pageable.class);
        verify(productRepository).findActivePublicProductsByCategoryIds(
                categoryIdsCaptor.capture(), eq(CategoryHierarchyPolicy.maxDepth()), pageableCaptor.capture());
        assertThat(categoryIdsCaptor.getValue()).containsExactlyInAnyOrder(root.getId(), child.getId(), grandchild.getId());
        assertThat(pageableCaptor.getValue().getPageNumber()).isZero();
        assertThat(pageableCaptor.getValue().getPageSize()).isEqualTo(2);
        assertThat(pageableCaptor.getValue().getSort().isUnsorted()).isTrue();
    }

    @Test
    void getPublicProductsByCategory_prunesInactiveChildBranch() {
        CategoryJpaEntity root = category(UUID.randomUUID(), null, "Electronics", "ACTIVE");
        CategoryJpaEntity inactiveChild = category(UUID.randomUUID(), root.getId(), "Archived", "INACTIVE");
        CategoryJpaEntity activeGrandchild = category(UUID.randomUUID(), inactiveChild.getId(), "Legacy item", "ACTIVE");
        when(categoryRepository.findByIdInContext(root.getId(), CategoryScope.GLOBAL, null)).thenReturn(Optional.of(root));
        when(categoryRepository.findByParentIdInContext(any(), eq(CategoryScope.GLOBAL), isNull())).thenReturn(
                List.of(inactiveChild), List.of(activeGrandchild), List.of()
        );
        when(productRepository.findActivePublicProductsByCategoryIds(any(), anyInt(), any()))
                .thenReturn(Page.empty(PageRequest.of(0, 20)));

        Page<CategoryProductResponse> response = navigationService.getPublicProductsByCategory(
                CategoryScope.GLOBAL, null, root.getId(), PageRequest.of(0, 20));

        assertThat(response).isEmpty();
        @SuppressWarnings("unchecked")
        ArgumentCaptor<Set<UUID>> categoryIdsCaptor = ArgumentCaptor.forClass(Set.class);
        verify(productRepository).findActivePublicProductsByCategoryIds(
                categoryIdsCaptor.capture(), eq(CategoryHierarchyPolicy.maxDepth()), any());
        assertThat(categoryIdsCaptor.getValue()).containsExactly(root.getId());
        verify(categoryRepository, never()).findByParentIdInContext(
                eq(Set.of(inactiveChild.getId())), eq(CategoryScope.GLOBAL), isNull());
        assertThat(inactiveChild.getStatus()).isEqualTo("INACTIVE");
        assertThat(activeGrandchild.getStatus()).isEqualTo("ACTIVE");
    }

    @Test
    void getPublicProductsByCategory_hidesSelectedCategoryBelowInactiveGrandparent() {
        CategoryJpaEntity inactiveGrandparent = category(UUID.randomUUID(), null, "Archived", "INACTIVE");
        CategoryJpaEntity activeParent = category(UUID.randomUUID(), inactiveGrandparent.getId(), "Parent", "ACTIVE");
        CategoryJpaEntity activeChild = category(UUID.randomUUID(), activeParent.getId(), "Child", "ACTIVE");
        when(categoryRepository.findByIdInContext(activeChild.getId(), CategoryScope.GLOBAL, null)).thenReturn(Optional.of(activeChild));
        when(categoryRepository.findByIdInContext(activeParent.getId(), CategoryScope.GLOBAL, null)).thenReturn(Optional.of(activeParent));
        when(categoryRepository.findByIdInContext(inactiveGrandparent.getId(), CategoryScope.GLOBAL, null)).thenReturn(Optional.of(inactiveGrandparent));

        assertThatThrownBy(() -> navigationService.getPublicProductsByCategory(
                CategoryScope.GLOBAL, null, activeChild.getId(), PageRequest.of(0, 20)))
                .isInstanceOf(BusinessException.class)
                .satisfies(e -> assertThat(((BusinessException) e).getErrorCode())
                        .isEqualTo(CatalogErrorCode.CATEGORY_NOT_FOUND));
        verify(productRepository, never()).findActivePublicProductsByCategoryIds(any(), anyInt(), any());
        assertThat(activeParent.getStatus()).isEqualTo("ACTIVE");
        assertThat(activeChild.getStatus()).isEqualTo("ACTIVE");
    }

    @Test
    void getPublicProductsByCategory_returnsValidEmptyPage() {
        CategoryJpaEntity root = category(UUID.randomUUID(), null, "Electronics", "ACTIVE");
        when(categoryRepository.findByIdInContext(root.getId(), CategoryScope.GLOBAL, null)).thenReturn(Optional.of(root));
        when(categoryRepository.findByParentIdInContext(any(), eq(CategoryScope.GLOBAL), isNull())).thenReturn(List.of());
        when(productRepository.findActivePublicProductsByCategoryIds(any(), anyInt(), any()))
                .thenReturn(Page.empty(PageRequest.of(1, 10)));

        Page<CategoryProductResponse> response = navigationService.getPublicProductsByCategory(
                CategoryScope.GLOBAL, null, root.getId(), PageRequest.of(1, 10));

        assertThat(response).isEmpty();
        assertThat(response.getTotalElements()).isZero();
    }

    @Test
    void getPublicProductsByStoreCategoryUsesSellerConstrainedQuery() {
        UUID sellerA = UUID.randomUUID();
        CategoryJpaEntity storeRoot = category(UUID.randomUUID(), null, "Store A", "ACTIVE");
        storeRoot.setScope(CategoryScope.STORE);
        storeRoot.setSellerId(sellerA);
        ProductJpaEntity sellerAProduct = product(storeRoot.getId());
        sellerAProduct.setSellerId(sellerA);
        when(categoryRepository.findByIdInContext(storeRoot.getId(), CategoryScope.STORE, sellerA))
                .thenReturn(Optional.of(storeRoot));
        when(categoryRepository.findByParentIdInContext(any(), eq(CategoryScope.STORE), eq(sellerA)))
                .thenReturn(List.of());
        when(productRepository.findActiveProductsByEligibleCategoryIdsForSeller(any(), eq(sellerA), any()))
                .thenReturn(new PageImpl<>(List.of(sellerAProduct), PageRequest.of(0, 20), 1));

        Page<CategoryProductResponse> response = navigationService.getPublicProductsByCategory(
                CategoryScope.STORE, sellerA, storeRoot.getId(), PageRequest.of(0, 20));

        assertThat(response.getContent()).extracting(CategoryProductResponse::id).containsExactly(sellerAProduct.getId());
        verify(productRepository).findActiveProductsByEligibleCategoryIdsForSeller(
                eq(Set.of(storeRoot.getId())), eq(sellerA), any());
        verify(productRepository, never()).findActivePublicProductsByCategoryIds(any(), anyInt(), any());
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

}
