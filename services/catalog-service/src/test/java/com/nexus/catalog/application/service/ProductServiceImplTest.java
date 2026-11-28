package com.nexus.catalog.application.service;

import com.nexus.catalog.application.dto.request.CreateProductRequest;
import com.nexus.catalog.application.dto.request.ProductImageRequest;
import com.nexus.catalog.application.dto.request.UpdateProductRequest;
import com.nexus.catalog.application.dto.response.ProductListEnvelope;
import com.nexus.catalog.application.dto.response.ProductResponse;
import com.nexus.catalog.application.dto.response.ProductSellerResponse;
import com.nexus.catalog.application.dto.response.PublicProductDetailResponse;
import com.nexus.catalog.application.port.AuctionReferencePort;
import com.nexus.catalog.application.port.SellerStoreDirectoryService;
import com.nexus.catalog.application.policy.CategoryHierarchyPolicy;
import com.nexus.catalog.domain.model.CategoryScope;
import com.nexus.catalog.domain.model.ProductCondition;
import com.nexus.catalog.domain.model.ProductCurrencyPolicy;
import com.nexus.catalog.domain.model.ProductStatus;
import com.nexus.catalog.domain.model.StoreCategoryGlobalMappingStatus;
import com.nexus.catalog.infrastructure.persistence.CategoryJpaRepository;
import com.nexus.catalog.infrastructure.persistence.ProductImageJpaRepository;
import com.nexus.catalog.infrastructure.persistence.ProductImageJpaEntity;
import com.nexus.catalog.infrastructure.persistence.ProductJpaEntity;
import com.nexus.catalog.infrastructure.persistence.ProductJpaRepository;
import com.nexus.catalog.infrastructure.persistence.ProductPublicCategoryRow;
import com.nexus.catalog.infrastructure.persistence.ProductCategoryMembershipJpaEntity;
import com.nexus.catalog.infrastructure.persistence.ProductCategoryMembershipJpaRepository;
import com.nexus.catalog.infrastructure.persistence.ProductVariantJpaRepository;
import com.nexus.catalog.infrastructure.persistence.ProductVariantJpaEntity;
import com.nexus.catalog.infrastructure.persistence.StoreCategoryGlobalMappingJpaEntity;
import com.nexus.catalog.infrastructure.persistence.StoreCategoryGlobalMappingJpaRepository;
import com.nexus.catalog.infrastructure.event.CatalogOutboxPublisher;
import com.nexus.catalog.infrastructure.exception.CatalogErrorCode;
import com.nexus.catalog.infrastructure.persistence.CategoryJpaEntity;
import com.nexus.common.exception.BusinessException;
import jakarta.validation.Validation;
import jakarta.validation.Validator;
import org.junit.jupiter.api.BeforeEach;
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

import java.math.BigDecimal;
import java.util.Optional;
import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class ProductServiceImplTest {

    private final Validator validator = Validation.buildDefaultValidatorFactory().getValidator();

    @Mock
    private ProductJpaRepository productRepository;

    @Mock
    private CategoryJpaRepository categoryRepository;

    @Mock
    private ProductCategoryMembershipJpaRepository membershipRepository;

    @Mock
    private StoreCategoryGlobalMappingJpaRepository mappingRepository;

    @Mock
    private ProductVariantJpaRepository variantRepository;

    @Mock
    private ProductImageJpaRepository imageRepository;

    @Mock
    private CatalogOutboxPublisher outboxPublisher;

    @Mock
    private SellerStoreDirectoryService sellerStoreDirectoryService;

    @Mock
    private AuctionReferencePort auctionReferencePort;

    @InjectMocks
    private ProductServiceImpl productService;

    @BeforeEach
    void setUp() {
        lenient().when(categoryRepository.findByIdForShare(any(UUID.class)))
                .thenAnswer(inv -> categoryRepository.findById(inv.getArgument(0)));
    }

    @Test
    void updateProduct_whenOnlyStatusIsProvided_preservesProductDetails() {
        ProductJpaEntity product = product();
        when(productRepository.findByIdAndDeletedAtIsNull(product.getId())).thenReturn(Optional.of(product));
        when(productRepository.save(product)).thenReturn(product);

        ProductResponse response = productService.updateProduct(product.getId(), product.getSellerId(), false,
                new UpdateProductRequest(null, null, null, null, null, null, null, ProductStatus.ACTIVE));

        assertThat(response.status()).isEqualTo(ProductStatus.ACTIVE);
        assertThat(response.name()).isEqualTo("Original name");
        assertThat(response.description()).isEqualTo("Original description");
        assertThat(response.displayPrice()).isEqualByComparingTo("125000");
        assertThat(response.categoryId()).isEqualTo(product.getCategoryId());
        verify(categoryRepository, never()).existsById(any());
        verify(productRepository).save(product);
    }

    @Test
    void updateProductRequest_allowsOmittedNameButRejectsBlankName() {
        UpdateProductRequest statusOnlyRequest = new UpdateProductRequest(
                null, null, null, null, null, null, null, ProductStatus.ACTIVE);
        UpdateProductRequest blankNameRequest = new UpdateProductRequest(
                null, "   ", null, null, null, null, null, null);
        UpdateProductRequest negativePriceRequest = new UpdateProductRequest(
                null, null, null, null, new BigDecimal("-1"), null, null, null);

        assertThat(validator.validate(statusOnlyRequest)).isEmpty();
        assertThat(validator.validate(blankNameRequest))
                .extracting(violation -> violation.getPropertyPath().toString())
                .containsExactly("name");
        assertThat(validator.validate(negativePriceRequest))
                .extracting(violation -> violation.getPropertyPath().toString())
                .containsExactly("displayPrice");
    }

    @Test
    void updateProduct_whenOnlyNameIsProvided_preservesOtherFields() {
        ProductJpaEntity product = product();
        when(productRepository.findByIdAndDeletedAtIsNull(product.getId())).thenReturn(Optional.of(product));
        when(productRepository.save(product)).thenReturn(product);

        ProductResponse response = productService.updateProduct(product.getId(), product.getSellerId(), false,
                new UpdateProductRequest(null, "Renamed product", null, null, null, null, null, null));

        assertThat(response.name()).isEqualTo("Renamed product");
        assertThat(response.description()).isEqualTo("Original description");
        assertThat(response.displayPrice()).isEqualByComparingTo("125000");
        assertThat(response.status()).isEqualTo(ProductStatus.DRAFT);
        verify(productRepository).save(product);
    }

    @Test
    void deleteProduct_marksProductAsSoftDeleted() {
        ProductJpaEntity product = product();
        when(productRepository.findByIdAndDeletedAtIsNull(product.getId())).thenReturn(Optional.of(product));
        when(auctionReferencePort.checkProductReferences(product.getId()))
                .thenReturn(new AuctionReferencePort.AuctionReferenceStatus(false, false, 0, 0));

        productService.deleteProduct(product.getId(), product.getSellerId(), false);

        assertThat(product.getDeletedAt()).isNotNull();
        verify(productRepository).save(product);
        verify(outboxPublisher).publish(eq("catalog.product_deleted.v1"), eq(product.getId()), any());
    }

    @Test
    void deleteProduct_whenLinkedToAuction_throwsConflictAndDoesNotSoftDelete() {
        ProductJpaEntity product = product();
        when(productRepository.findByIdAndDeletedAtIsNull(product.getId())).thenReturn(Optional.of(product));
        when(auctionReferencePort.checkProductReferences(product.getId()))
                .thenReturn(new AuctionReferencePort.AuctionReferenceStatus(true, false, 1, 0));

        assertThatThrownBy(() -> productService.deleteProduct(product.getId(), product.getSellerId(), false))
                .isInstanceOf(BusinessException.class)
                .satisfies(e -> assertThat(((BusinessException) e).getErrorCode())
                        .isEqualTo(CatalogErrorCode.PRODUCT_LINKED_TO_AUCTION));

        assertThat(product.getDeletedAt()).isNull();
        verify(productRepository, never()).save(any());
        verifyNoInteractions(outboxPublisher);
    }

    @Test
    void deleteProduct_whenAuctionCheckUnavailable_failsClosedWith503() {
        ProductJpaEntity product = product();
        when(productRepository.findByIdAndDeletedAtIsNull(product.getId())).thenReturn(Optional.of(product));
        when(auctionReferencePort.checkProductReferences(product.getId()))
                .thenThrow(new BusinessException(CatalogErrorCode.AUCTION_INTEGRITY_CHECK_UNAVAILABLE));

        assertThatThrownBy(() -> productService.deleteProduct(product.getId(), product.getSellerId(), false))
                .isInstanceOf(BusinessException.class)
                .satisfies(e -> assertThat(((BusinessException) e).getErrorCode())
                        .isEqualTo(CatalogErrorCode.AUCTION_INTEGRITY_CHECK_UNAVAILABLE));

        assertThat(product.getDeletedAt()).isNull();
        verify(productRepository, never()).save(any());
        verifyNoInteractions(outboxPublisher);
    }

    @Test
    void getProductById_usesPublicMnEligibilityWithoutReadingMembershipsIntoThePublicResponse() {
        ProductJpaEntity product = product();
        product.setStatus(ProductStatus.ACTIVE);
        when(productRepository.findActivePublicById(product.getId(), CategoryHierarchyPolicy.maxDepth()))
                .thenReturn(Optional.of(product));

        PublicProductDetailResponse response = productService.getProductById(product.getId());

        assertThat(response.id()).isEqualTo(product.getId());
        assertThat(PublicProductDetailResponse.class.getRecordComponents())
                .extracting(component -> component.getName())
                .doesNotContain("categoryId", "categoryIds");
        verify(productRepository).findActivePublicById(product.getId(), CategoryHierarchyPolicy.maxDepth());
        verify(productRepository, never()).findByIdAndDeletedAtIsNull(product.getId());
        verify(membershipRepository, never()).findByIdProductId(product.getId());
        verify(categoryRepository).findById(product.getCategoryId());
    }

    @Test
    void getProductCards_usesUnsortedPageableForFixedNativeSqlOrder() {
        when(productRepository.findActivePublicProducts(anyInt(), any()))
                .thenReturn(Page.empty(PageRequest.of(1, 10)));

        productService.getProductCards(2, 10, "newest");

        ArgumentCaptor<Pageable> pageableCaptor = ArgumentCaptor.forClass(Pageable.class);
        verify(productRepository).findActivePublicProducts(
                eq(CategoryHierarchyPolicy.maxDepth()), pageableCaptor.capture());
        assertThat(pageableCaptor.getValue().getPageNumber()).isEqualTo(1);
        assertThat(pageableCaptor.getValue().getPageSize()).isEqualTo(10);
        assertThat(pageableCaptor.getValue().getSort().isUnsorted()).isTrue();
    }

    @Test
    void getProductCards_usesOnlyThePublicApprovedGlobalMappingBrief() {
        ProductJpaEntity globalProduct = product();
        globalProduct.setStatus(ProductStatus.ACTIVE);
        ProductJpaEntity storeAnchoredProduct = product();
        storeAnchoredProduct.setStatus(ProductStatus.ACTIVE);

        CategoryJpaEntity globalCategory = activeCategory(UUID.randomUUID(), null);

        when(productRepository.findActivePublicProducts(anyInt(), any())).thenReturn(new PageImpl<>(
                List.of(globalProduct, storeAnchoredProduct), PageRequest.of(0, 20), 2));
        when(productRepository.findPublicCategoriesForProducts(
                eq(List.of(globalProduct.getId(), storeAnchoredProduct.getId())),
                eq(CategoryHierarchyPolicy.maxDepth())
        )).thenReturn(List.of(new ProductPublicCategoryRow(
                globalProduct.getId(), globalCategory.getId(), globalCategory.getName())));
        when(variantRepository.findByProductIdInAndDeletedAtIsNull(any())).thenReturn(List.of(
                activeVariant(globalProduct.getId()), activeVariant(storeAnchoredProduct.getId())
        ));
        when(imageRepository.findByProductIdInOrderBySortOrderAscIdAsc(any())).thenReturn(List.of());

        ProductListEnvelope response = productService.getProductCards(1, 20, "newest");

        assertThat(response.data().items()).extracting(item -> item.category() == null ? null : item.category().id())
                .containsExactly(globalCategory.getId(), null);
    }

    @Test
    void getProductById_hidesProductWithoutAnEligibleMembership() {
        UUID productId = UUID.randomUUID();
        when(productRepository.findActivePublicById(productId, CategoryHierarchyPolicy.maxDepth()))
                .thenReturn(Optional.empty());

        assertThatThrownBy(() -> productService.getProductById(productId))
                .isInstanceOf(BusinessException.class)
                .satisfies(e -> assertThat(((BusinessException) e).getErrorCode())
                        .isEqualTo(CatalogErrorCode.PRODUCT_NOT_FOUND));
        verify(productRepository, never()).findByIdAndDeletedAtIsNull(productId);
    }

    @Test
    void updateProduct_throwsWhenUserNotOwnerAndNotAdmin() {
        ProductJpaEntity product = product();
        when(productRepository.findByIdAndDeletedAtIsNull(product.getId())).thenReturn(Optional.of(product));

        UUID otherUserId = UUID.randomUUID();
        UpdateProductRequest request = new UpdateProductRequest(null, "New Name", null, null, null, null, null, null);

        assertThatThrownBy(() -> productService.updateProduct(product.getId(), otherUserId, false, request))
                .isInstanceOf(BusinessException.class)
                .satisfies(e -> assertThat(((BusinessException) e).getErrorCode()).isEqualTo(CatalogErrorCode.UNAUTHORIZED_PRODUCT_ACCESS));
    }

    @Test
    void deleteProduct_throwsWhenUserNotOwnerAndNotAdmin() {
        ProductJpaEntity product = product();
        when(productRepository.findByIdAndDeletedAtIsNull(product.getId())).thenReturn(Optional.of(product));

        UUID otherUserId = UUID.randomUUID();

        assertThatThrownBy(() -> productService.deleteProduct(product.getId(), otherUserId, false))
                .isInstanceOf(BusinessException.class)
                .satisfies(e -> assertThat(((BusinessException) e).getErrorCode()).isEqualTo(CatalogErrorCode.UNAUTHORIZED_PRODUCT_ACCESS));
    }

    @Test
    void createProduct_throwsWhenCategoryInactive() {
        UUID categoryId = UUID.randomUUID();
        CategoryJpaEntity inactiveCategory = CategoryJpaEntity.builder()
                .id(categoryId)
                .name("Inactive Category")
                .level(1)
                .status("INACTIVE")
                .build();
        when(categoryRepository.findById(categoryId)).thenReturn(Optional.of(inactiveCategory));

        com.nexus.catalog.application.dto.request.CreateProductRequest request =
                new com.nexus.catalog.application.dto.request.CreateProductRequest(
                        categoryId,
                        UUID.randomUUID(),
                        "Test Product",
                        "Description",
                        ProductCondition.NEW,
                        new BigDecimal("100000"),
                        "VND",
                        false
                );

        assertThatThrownBy(() -> productService.createProduct(request.sellerId(), request.sellerId(), request))
                .isInstanceOf(BusinessException.class)
                .satisfies(e -> assertThat(((BusinessException) e).getErrorCode()).isEqualTo(CatalogErrorCode.CATEGORY_INACTIVE));
    }

    @Test
    void createProduct_defaultsAnOmittedOptionalCurrencyToVnd() {
        ProductJpaEntity product = product();
        stubApprovedStoreMembership(product.getCategoryId(), product.getSellerId());
        when(productRepository.save(any(ProductJpaEntity.class))).thenAnswer(invocation -> invocation.getArgument(0));

        productService.createProduct(product.getSellerId(), product.getSellerId(), new CreateProductRequest(
                product.getCategoryId(), product.getSellerId(), "VND product", "Description", ProductCondition.NEW,
                new BigDecimal("100000"), null, false
        ));

        ArgumentCaptor<ProductJpaEntity> productCaptor = ArgumentCaptor.forClass(ProductJpaEntity.class);
        verify(productRepository).save(productCaptor.capture());
        assertThat(productCaptor.getValue().getCurrency()).isEqualTo(ProductCurrencyPolicy.VND);
    }

    @Test
    void createProduct_rejectsUnsupportedCurrencyBeforeAnyPersistenceOrMembershipValidation() {
        ProductJpaEntity product = product();

        assertThatThrownBy(() -> productService.createProduct(product.getSellerId(), product.getSellerId(),
                new CreateProductRequest(
                        product.getCategoryId(), product.getSellerId(), "Unsupported currency", "Description",
                        ProductCondition.NEW, new BigDecimal("100000"), "USD", false
                )))
                .isInstanceOf(BusinessException.class)
                .satisfies(e -> assertThat(((BusinessException) e).getErrorCode())
                        .isEqualTo(CatalogErrorCode.INVALID_REQUEST));
        verifyNoInteractions(categoryRepository, productRepository, membershipRepository, outboxPublisher);
    }

    @Test
    void createProduct_persistsVerifiedTargetSellerAndActorAuditFields() {
        ProductJpaEntity product = product();
        UUID adminActorId = UUID.randomUUID();
        UUID verifiedTargetSellerId = UUID.randomUUID();
        stubApprovedStoreMembership(product.getCategoryId(), verifiedTargetSellerId);
        when(productRepository.save(any(ProductJpaEntity.class))).thenAnswer(invocation -> invocation.getArgument(0));

        ProductResponse response = productService.createProduct(adminActorId, verifiedTargetSellerId, new CreateProductRequest(
                product.getCategoryId(), verifiedTargetSellerId, "Admin-created product", "Description", ProductCondition.NEW,
                new BigDecimal("100000"), "VND", false
        ));

        assertThat(response.sellerId()).isEqualTo(verifiedTargetSellerId);
        ArgumentCaptor<ProductJpaEntity> productCaptor = ArgumentCaptor.forClass(ProductJpaEntity.class);
        verify(productRepository).save(productCaptor.capture());
        assertThat(productCaptor.getValue().getSellerId()).isEqualTo(verifiedTargetSellerId);
        assertThat(productCaptor.getValue().getCreatedBy()).isEqualTo(adminActorId);
        verify(membershipRepository).saveAll(org.mockito.ArgumentMatchers.argThat(memberships -> {
            List<ProductCategoryMembershipJpaEntity> values = new java.util.ArrayList<>();
            memberships.forEach(values::add);
            return values.stream().allMatch(membership -> adminActorId.equals(membership.getCreatedBy()));
        }));
    }

    @Test
    void createProduct_createsAllDistinctMembershipsAndKeepsLegacyAnchor() {
        ProductJpaEntity product = product();
        UUID anchorCategoryId = product.getCategoryId();
        UUID additionalCategoryId = UUID.randomUUID();
        stubApprovedStoreMembership(anchorCategoryId, product.getSellerId());
        stubApprovedStoreMembership(additionalCategoryId, product.getSellerId());
        when(productRepository.save(any(ProductJpaEntity.class))).thenReturn(product);

        ProductResponse response = productService.createProduct(product.getSellerId(), product.getSellerId(), new CreateProductRequest(
                anchorCategoryId,
                product.getSellerId(),
                "M:N product",
                "Description",
                ProductCondition.NEW,
                new BigDecimal("100000"),
                "VND",
                false,
                List.of(anchorCategoryId, additionalCategoryId)
        ));

        assertThat(response.categoryId()).isEqualTo(anchorCategoryId);
        assertThat(response.categoryIds()).containsExactly(anchorCategoryId, additionalCategoryId);
        verify(membershipRepository).saveAll(org.mockito.ArgumentMatchers.argThat(memberships -> {
            List<ProductCategoryMembershipJpaEntity> values = new java.util.ArrayList<>();
            memberships.forEach(values::add);
            return values.stream()
                    .map(membership -> membership.getId().getCategoryId())
                    .collect(java.util.stream.Collectors.toSet())
                    .containsAll(List.of(anchorCategoryId, additionalCategoryId));
        }));
    }

    @Test
    void createProduct_allowsStoreCategoryOwnedByTheProductSeller() {
        ProductJpaEntity product = product();
        UUID storeCategoryId = product.getCategoryId();
        CategoryJpaEntity ownStoreCategory = activeCategory(storeCategoryId, null);
        ownStoreCategory.setScope(CategoryScope.STORE);
        ownStoreCategory.setSellerId(product.getSellerId());
        when(categoryRepository.findById(storeCategoryId)).thenReturn(Optional.of(ownStoreCategory));
        UUID globalCategoryId = UUID.randomUUID();
        when(mappingRepository.findById(storeCategoryId)).thenReturn(Optional.of(
                approvedMapping(storeCategoryId, globalCategoryId)));
        when(categoryRepository.findById(globalCategoryId)).thenReturn(Optional.of(activeCategory(globalCategoryId, null)));
        when(productRepository.save(any(ProductJpaEntity.class))).thenReturn(product);

        ProductResponse response = productService.createProduct(product.getSellerId(), product.getSellerId(), new CreateProductRequest(
                storeCategoryId, product.getSellerId(), "Own store product", "Description", ProductCondition.NEW,
                new BigDecimal("100000"), "VND", false
        ));

        assertThat(response.categoryIds()).containsExactly(storeCategoryId);
        verify(productRepository).save(any(ProductJpaEntity.class));
        verify(membershipRepository).saveAll(any());
    }

    @Test
    void createProduct_forAdminRejectsStoreCategoryOfAnotherSellerBeforeAnyWrite() {
        ProductJpaEntity product = product();
        UUID adminActorId = UUID.randomUUID();
        UUID otherSellerId = UUID.randomUUID();
        UUID otherStoreCategoryId = UUID.randomUUID();
        CategoryJpaEntity ownStoreCategory = activeStoreCategory(product.getCategoryId(), null, product.getSellerId());
        CategoryJpaEntity otherStoreCategory = activeCategory(otherStoreCategoryId, null);
        otherStoreCategory.setScope(CategoryScope.STORE);
        otherStoreCategory.setSellerId(otherSellerId);
        UUID globalTargetId = UUID.randomUUID();
        when(categoryRepository.findById(product.getCategoryId())).thenReturn(Optional.of(ownStoreCategory));
        when(mappingRepository.findById(product.getCategoryId())).thenReturn(Optional.of(
                approvedMapping(product.getCategoryId(), globalTargetId)));
        when(categoryRepository.findById(globalTargetId)).thenReturn(Optional.of(activeCategory(globalTargetId, null)));
        when(categoryRepository.findById(otherStoreCategoryId)).thenReturn(Optional.of(otherStoreCategory));

        assertThatThrownBy(() -> productService.createProduct(adminActorId, product.getSellerId(), new CreateProductRequest(
                product.getCategoryId(), product.getSellerId(), "Cross store product", "Description", ProductCondition.NEW,
                new BigDecimal("100000"), "VND", false, List.of(product.getCategoryId(), otherStoreCategoryId)
        )))
                .isInstanceOf(BusinessException.class)
                .satisfies(e -> assertThat(((BusinessException) e).getErrorCode())
                        .isEqualTo(CatalogErrorCode.STORE_CATEGORY_OWNER_MISMATCH));
        verify(productRepository, never()).save(any());
        verify(membershipRepository, never()).saveAll(any());
    }

    @Test
    void createProduct_rejectsDuplicateCategoryIds() {
        ProductJpaEntity product = product();
        UUID categoryId = product.getCategoryId();
        CreateProductRequest request = new CreateProductRequest(
                categoryId,
                product.getSellerId(),
                "Duplicate categories",
                "Description",
                ProductCondition.NEW,
                new BigDecimal("100000"),
                "VND",
                false,
                List.of(categoryId, categoryId)
        );

        assertThatThrownBy(() -> productService.createProduct(product.getSellerId(), product.getSellerId(), request))
                .isInstanceOf(BusinessException.class)
                .satisfies(e -> assertThat(((BusinessException) e).getErrorCode())
                        .isEqualTo(CatalogErrorCode.INVALID_REQUEST));
        verify(productRepository, never()).save(any());
    }

    @Test
    void createProduct_rejectsDirectGlobalCategoryBeforeAnyPersistence() {
        ProductJpaEntity product = product();
        CategoryJpaEntity globalCategory = activeCategory(product.getCategoryId(), null);
        when(categoryRepository.findById(product.getCategoryId())).thenReturn(Optional.of(globalCategory));

        assertThatThrownBy(() -> productService.createProduct(product.getSellerId(), product.getSellerId(),
                new CreateProductRequest(product.getCategoryId(), product.getSellerId(), "Global direct", "Description",
                        ProductCondition.NEW, new BigDecimal("100000"), ProductCurrencyPolicy.VND, false)))
                .isInstanceOf(BusinessException.class)
                .satisfies(e -> assertThat(((BusinessException) e).getErrorCode())
                        .isEqualTo(CatalogErrorCode.PRODUCT_CATEGORY_MEMBERSHIP_CONFLICT));

        verify(productRepository, never()).save(any());
        verify(membershipRepository, never()).saveAll(any());
        verifyNoInteractions(mappingRepository);
    }

    @Test
    void createProduct_allowsPendingStoreMappingAsDraft() {
        ProductJpaEntity product = product();
        UUID storeCategoryId = product.getCategoryId();
        UUID globalCategoryId = UUID.randomUUID();
        when(categoryRepository.findById(storeCategoryId)).thenReturn(Optional.of(
                activeStoreCategory(storeCategoryId, null, product.getSellerId())));
        when(mappingRepository.findById(storeCategoryId)).thenReturn(Optional.of(
                mapping(storeCategoryId, globalCategoryId, StoreCategoryGlobalMappingStatus.PENDING)));
        when(categoryRepository.findById(globalCategoryId)).thenReturn(Optional.of(
                activeCategory(globalCategoryId, null)));
        when(productRepository.save(any(ProductJpaEntity.class))).thenAnswer(inv -> inv.getArgument(0));

        ProductResponse response = productService.createProduct(product.getSellerId(), product.getSellerId(),
                new CreateProductRequest(storeCategoryId, product.getSellerId(), "Pending category draft", "Description",
                        ProductCondition.NEW, new BigDecimal("100000"), ProductCurrencyPolicy.VND, false));

        assertThat(response.status()).isEqualTo(ProductStatus.DRAFT);
        assertThat(response.categoryIds()).containsExactly(storeCategoryId);
        verify(productRepository).save(any(ProductJpaEntity.class));
        verify(membershipRepository).saveAll(any());
    }

    @Test
    void createProduct_rejectsPendingStoreMappingWhoseGlobalTargetIsInactive() {
        ProductJpaEntity product = product();
        UUID globalCategoryId = UUID.randomUUID();
        CategoryJpaEntity inactiveGlobal = activeCategory(globalCategoryId, null);
        inactiveGlobal.setStatus("INACTIVE");
        when(categoryRepository.findById(product.getCategoryId())).thenReturn(Optional.of(
                activeStoreCategory(product.getCategoryId(), null, product.getSellerId())));
        when(mappingRepository.findById(product.getCategoryId())).thenReturn(Optional.of(
                mapping(product.getCategoryId(), globalCategoryId, StoreCategoryGlobalMappingStatus.PENDING)));
        when(categoryRepository.findById(globalCategoryId)).thenReturn(Optional.of(inactiveGlobal));

        assertThatThrownBy(() -> productService.createProduct(product.getSellerId(), product.getSellerId(),
                new CreateProductRequest(product.getCategoryId(), product.getSellerId(), "Pending inactive target", "Description",
                        ProductCondition.NEW, new BigDecimal("100000"), ProductCurrencyPolicy.VND, false)))
                .isInstanceOf(BusinessException.class)
                .satisfies(e -> assertThat(((BusinessException) e).getErrorCode())
                        .isEqualTo(CatalogErrorCode.CATEGORY_INACTIVE));

        verify(productRepository, never()).save(any());
        verify(membershipRepository, never()).saveAll(any());
    }

    @Test
    void createProduct_rejectsRejectedStoreMappingBeforeAnyPersistence() {
        assertCreateRejectsNonApprovedStoreMapping(StoreCategoryGlobalMappingStatus.REJECTED);
    }

    @Test
    void createProduct_rejectsApprovedStoreMappingWhoseGlobalTargetIsInactive() {
        ProductJpaEntity product = product();
        UUID globalCategoryId = UUID.randomUUID();
        CategoryJpaEntity inactiveGlobal = activeCategory(globalCategoryId, null);
        inactiveGlobal.setStatus("INACTIVE");
        when(categoryRepository.findById(product.getCategoryId())).thenReturn(Optional.of(
                activeStoreCategory(product.getCategoryId(), null, product.getSellerId())));
        when(mappingRepository.findById(product.getCategoryId())).thenReturn(Optional.of(
                approvedMapping(product.getCategoryId(), globalCategoryId)));
        when(categoryRepository.findById(globalCategoryId)).thenReturn(Optional.of(inactiveGlobal));

        assertThatThrownBy(() -> productService.createProduct(product.getSellerId(), product.getSellerId(),
                new CreateProductRequest(product.getCategoryId(), product.getSellerId(), "Inactive target", "Description",
                        ProductCondition.NEW, new BigDecimal("100000"), ProductCurrencyPolicy.VND, false)))
                .isInstanceOf(BusinessException.class)
                .satisfies(e -> assertThat(((BusinessException) e).getErrorCode())
                        .isEqualTo(CatalogErrorCode.CATEGORY_INACTIVE));

        verify(productRepository, never()).save(any());
        verify(membershipRepository, never()).saveAll(any());
    }

    @Test
    void createProduct_rejectsNewMembershipWithInactiveAncestor() {
        ProductJpaEntity product = product();
        UUID rootId = UUID.randomUUID();
        CategoryJpaEntity child = activeStoreCategory(product.getCategoryId(), rootId, product.getSellerId());
        CategoryJpaEntity inactiveRoot = activeStoreCategory(rootId, null, product.getSellerId());
        inactiveRoot.setStatus("INACTIVE");
        when(categoryRepository.findById(product.getCategoryId())).thenReturn(Optional.of(child));
        when(categoryRepository.findById(rootId)).thenReturn(Optional.of(inactiveRoot));

        assertThatThrownBy(() -> productService.createProduct(product.getSellerId(), product.getSellerId(), new CreateProductRequest(
                product.getCategoryId(), product.getSellerId(), "Product", "Description", ProductCondition.NEW,
                new BigDecimal("100000"), "VND", false
        )))
                .isInstanceOf(BusinessException.class)
                .satisfies(e -> assertThat(((BusinessException) e).getErrorCode())
                        .isEqualTo(CatalogErrorCode.CATEGORY_INACTIVE));
        verify(productRepository, never()).save(any());
    }

    @Test
    void createProduct_rejectsLegacyHierarchyThatExceedsCategoryHierarchyPolicy() {
        ProductJpaEntity product = product();
        UUID parentLevelTwo = UUID.randomUUID();
        UUID parentLevelThree = UUID.randomUUID();
        UUID parentBeyondPolicy = UUID.randomUUID();
        when(categoryRepository.findById(product.getCategoryId()))
                .thenReturn(Optional.of(activeStoreCategory(product.getCategoryId(), parentLevelTwo, product.getSellerId())));
        when(categoryRepository.findById(parentLevelTwo))
                .thenReturn(Optional.of(activeStoreCategory(parentLevelTwo, parentLevelThree, product.getSellerId())));
        when(categoryRepository.findById(parentLevelThree))
                .thenReturn(Optional.of(activeStoreCategory(parentLevelThree, parentBeyondPolicy, product.getSellerId())));

        assertThatThrownBy(() -> productService.createProduct(product.getSellerId(), product.getSellerId(), new CreateProductRequest(
                product.getCategoryId(), product.getSellerId(), "Too deep", "Description", ProductCondition.NEW,
                new BigDecimal("100000"), "VND", false
        )))
                .isInstanceOf(BusinessException.class)
                .satisfies(e -> assertThat(((BusinessException) e).getErrorCode())
                        .isEqualTo(CatalogErrorCode.CATEGORY_HIERARCHY_INVALID));
        verify(productRepository, never()).save(any());
        verify(membershipRepository, never()).saveAll(any());
    }

    @Test
    void updateProduct_acceptsTheCanonicalVndCurrency() {
        ProductJpaEntity product = product();
        when(productRepository.findByIdAndDeletedAtIsNull(product.getId())).thenReturn(Optional.of(product));
        when(productRepository.save(product)).thenReturn(product);

        ProductResponse response = productService.updateProduct(product.getId(), product.getSellerId(), false,
                new UpdateProductRequest(null, null, null, null, null,
                        ProductCurrencyPolicy.VND, null, null));

        assertThat(response.currency()).isEqualTo(ProductCurrencyPolicy.VND);
        assertThat(product.getCurrency()).isEqualTo(ProductCurrencyPolicy.VND);
        verify(productRepository).save(product);
    }

    @Test
    void updateProduct_rejectsUnsupportedCurrencyBeforeMembershipCommandsOrPersistence() {
        ProductJpaEntity product = product();
        when(productRepository.findByIdAndDeletedAtIsNull(product.getId())).thenReturn(Optional.of(product));

        assertThatThrownBy(() -> productService.updateProduct(product.getId(), product.getSellerId(), false,
                new UpdateProductRequest(null, null, null, null, null, "EUR", null, null)))
                .isInstanceOf(BusinessException.class)
                .satisfies(e -> assertThat(((BusinessException) e).getErrorCode())
                        .isEqualTo(CatalogErrorCode.INVALID_REQUEST));
        verifyNoInteractions(membershipRepository, outboxPublisher);
        verify(productRepository, never()).save(any());
    }

    @Test
    void updateProduct_rejectsLegacyNonVndCurrencyEvenWhenTheRequestOmitsCurrency() {
        ProductJpaEntity product = product();
        product.setCurrency("USD");
        when(productRepository.findByIdAndDeletedAtIsNull(product.getId())).thenReturn(Optional.of(product));

        assertThatThrownBy(() -> productService.updateProduct(product.getId(), product.getSellerId(), false,
                new UpdateProductRequest(null, "Renamed product", null, null, null, null, null, null)))
                .isInstanceOf(BusinessException.class)
                .satisfies(e -> assertThat(((BusinessException) e).getErrorCode())
                        .isEqualTo(CatalogErrorCode.INVALID_REQUEST));
        verifyNoInteractions(membershipRepository, outboxPublisher);
        verify(productRepository, never()).save(any());
    }

    @Test
    void updateProduct_rejectsLegacyCategoryChangeForMultipleMemberships() {
        ProductJpaEntity product = product();
        when(productRepository.findByIdAndDeletedAtIsNull(product.getId())).thenReturn(Optional.of(product));
        when(membershipRepository.findByIdProductId(product.getId())).thenReturn(List.of(
                membership(product.getId(), product.getCategoryId()),
                membership(product.getId(), UUID.randomUUID())
        ));

        assertThatThrownBy(() -> productService.updateProduct(product.getId(), product.getSellerId(), false,
                new UpdateProductRequest(UUID.randomUUID(), null, null, null, null, null, null, null)))
                .isInstanceOf(BusinessException.class)
                .satisfies(e -> assertThat(((BusinessException) e).getErrorCode())
                        .isEqualTo(CatalogErrorCode.PRODUCT_CATEGORY_MEMBERSHIP_CONFLICT));
        verify(productRepository, never()).save(any());
    }

    @Test
    void updateProduct_legacyCategoryChangeReplacesTheOnlyMembershipAndAnchor() {
        ProductJpaEntity product = product();
        UUID replacementCategoryId = UUID.randomUUID();
        ProductCategoryMembershipJpaEntity originalMembership = membership(product.getId(), product.getCategoryId());
        ProductCategoryMembershipJpaEntity replacementMembership = membership(product.getId(), replacementCategoryId);
        when(productRepository.findByIdAndDeletedAtIsNull(product.getId())).thenReturn(Optional.of(product));
        when(membershipRepository.findByIdProductId(product.getId())).thenReturn(
                List.of(originalMembership), List.of(replacementMembership)
        );
        stubApprovedStoreMembership(replacementCategoryId, product.getSellerId());
        when(productRepository.save(product)).thenReturn(product);

        ProductResponse response = productService.updateProduct(product.getId(), product.getSellerId(), false,
                new UpdateProductRequest(replacementCategoryId, null, null, null, null, null, null, null));

        assertThat(product.getCategoryId()).isEqualTo(replacementCategoryId);
        assertThat(response.categoryId()).isEqualTo(replacementCategoryId);
        assertThat(response.categoryIds()).containsExactly(replacementCategoryId);
        verify(membershipRepository).delete(originalMembership);
        verify(membershipRepository).save(org.mockito.ArgumentMatchers.argThat(membership ->
                membership.getId().getProductId().equals(product.getId())
                        && membership.getId().getCategoryId().equals(replacementCategoryId)
        ));
    }

    @Test
    void updateProduct_membershipCommandsAreAtomicAndCannotRemoveAnchor() {
        ProductJpaEntity product = product();
        UUID additionalCategoryId = UUID.randomUUID();
        when(productRepository.findByIdAndDeletedAtIsNull(product.getId())).thenReturn(Optional.of(product));
        when(membershipRepository.findByIdProductId(product.getId())).thenReturn(List.of(
                membership(product.getId(), product.getCategoryId()),
                membership(product.getId(), additionalCategoryId)
        ));

        assertThatThrownBy(() -> productService.updateProduct(product.getId(), product.getSellerId(), false,
                new UpdateProductRequest(null, null, null, null, null, null, null, null,
                        null, List.of(product.getCategoryId()))))
                .isInstanceOf(BusinessException.class)
                .satisfies(e -> assertThat(((BusinessException) e).getErrorCode())
                        .isEqualTo(CatalogErrorCode.PRODUCT_CATEGORY_MEMBERSHIP_CONFLICT));
        verify(membershipRepository, never()).deleteAll(any());
        verify(membershipRepository, never()).saveAll(any());
    }

    @Test
    void updateProduct_membershipCommandsAddAndRemoveWithinOneTransaction() {
        ProductJpaEntity product = product();
        UUID removedCategoryId = UUID.randomUUID();
        UUID addedCategoryId = UUID.randomUUID();
        ProductCategoryMembershipJpaEntity anchorMembership = membership(product.getId(), product.getCategoryId());
        ProductCategoryMembershipJpaEntity removedMembership = membership(product.getId(), removedCategoryId);
        when(productRepository.findByIdAndDeletedAtIsNull(product.getId())).thenReturn(Optional.of(product));
        when(membershipRepository.findByIdProductId(product.getId())).thenReturn(
                List.of(anchorMembership, removedMembership),
                List.of(anchorMembership, membership(product.getId(), addedCategoryId))
        );
        stubApprovedStoreMembership(addedCategoryId, product.getSellerId());
        when(productRepository.save(product)).thenReturn(product);

        ProductResponse response = productService.updateProduct(product.getId(), product.getSellerId(), false,
                new UpdateProductRequest(null, null, null, null, null, null, null, null,
                        List.of(addedCategoryId), List.of(removedCategoryId)));

        assertThat(response.categoryIds()).containsExactly(product.getCategoryId(), addedCategoryId);
        verify(membershipRepository).deleteAll(List.of(removedMembership));
        verify(membershipRepository).saveAll(org.mockito.ArgumentMatchers.argThat(memberships -> {
            List<ProductCategoryMembershipJpaEntity> values = new java.util.ArrayList<>();
            memberships.forEach(values::add);
            return values.size() == 1 && values.get(0).getId().getCategoryId().equals(addedCategoryId);
        }));
        verify(productRepository).save(product);
    }

    @Test
    void updateProduct_invalidNewMembershipDoesNotPersistPartialCommandChanges() {
        ProductJpaEntity product = product();
        UUID removedCategoryId = UUID.randomUUID();
        UUID inactiveCategoryId = UUID.randomUUID();
        when(productRepository.findByIdAndDeletedAtIsNull(product.getId())).thenReturn(Optional.of(product));
        when(membershipRepository.findByIdProductId(product.getId())).thenReturn(List.of(
                membership(product.getId(), product.getCategoryId()),
                membership(product.getId(), removedCategoryId)
        ));
        CategoryJpaEntity inactiveCategory = activeCategory(inactiveCategoryId, null);
        inactiveCategory.setStatus("INACTIVE");
        when(categoryRepository.findById(inactiveCategoryId)).thenReturn(Optional.of(inactiveCategory));

        assertThatThrownBy(() -> productService.updateProduct(product.getId(), product.getSellerId(), false,
                new UpdateProductRequest(null, null, null, null, null, null, null, null,
                        List.of(inactiveCategoryId), List.of(removedCategoryId))))
                .isInstanceOf(BusinessException.class)
                .satisfies(e -> assertThat(((BusinessException) e).getErrorCode())
                        .isEqualTo(CatalogErrorCode.CATEGORY_INACTIVE));
        verify(membershipRepository, never()).deleteAll(any());
        verify(membershipRepository, never()).saveAll(any());
        verify(productRepository, never()).save(any());
    }

    @Test
    void updateProduct_preservesLegacyMembershipWhenMembershipFieldsAreOmitted() {
        ProductJpaEntity product = product();
        UUID legacyGlobalCategoryId = product.getCategoryId();
        ProductCategoryMembershipJpaEntity legacyMembership = membership(product.getId(), legacyGlobalCategoryId);
        when(productRepository.findByIdAndDeletedAtIsNull(product.getId())).thenReturn(Optional.of(product));
        when(productRepository.save(product)).thenReturn(product);
        when(membershipRepository.findByIdProductId(product.getId())).thenReturn(List.of(legacyMembership));

        ProductResponse response = productService.updateProduct(product.getId(), product.getSellerId(), false,
                new UpdateProductRequest(null, "Renamed legacy product", null, null, null, null, null, null));

        assertThat(response.categoryIds()).containsExactly(legacyGlobalCategoryId);
        verify(membershipRepository, never()).delete(any());
        verify(membershipRepository, never()).deleteAll(any());
        verify(membershipRepository, never()).save(any());
        verify(membershipRepository, never()).saveAll(any());
        verifyNoInteractions(categoryRepository, mappingRepository);
    }

    @Test
    void updateProduct_rejectsPendingNewStoreMembershipWithoutRemovingExistingMembership() {
        ProductJpaEntity product = product();
        product.setStatus(ProductStatus.ACTIVE);
        UUID removableCategoryId = UUID.randomUUID();
        UUID pendingCategoryId = UUID.randomUUID();
        UUID globalCategoryId = UUID.randomUUID();
        when(productRepository.findByIdAndDeletedAtIsNull(product.getId())).thenReturn(Optional.of(product));
        when(membershipRepository.findByIdProductId(product.getId())).thenReturn(List.of(
                membership(product.getId(), product.getCategoryId()),
                membership(product.getId(), removableCategoryId)
        ));
        when(categoryRepository.findById(pendingCategoryId)).thenReturn(Optional.of(
                activeStoreCategory(pendingCategoryId, null, product.getSellerId())));
        when(mappingRepository.findById(pendingCategoryId)).thenReturn(Optional.of(
                mapping(pendingCategoryId, globalCategoryId, StoreCategoryGlobalMappingStatus.PENDING)));

        assertThatThrownBy(() -> productService.updateProduct(product.getId(), product.getSellerId(), false,
                new UpdateProductRequest(null, null, null, null, null, null, null, null,
                        List.of(pendingCategoryId), List.of(removableCategoryId))))
                .isInstanceOf(BusinessException.class)
                .satisfies(e -> assertThat(((BusinessException) e).getErrorCode())
                        .isEqualTo(CatalogErrorCode.PRODUCT_CATEGORY_MEMBERSHIP_CONFLICT));

        verify(membershipRepository, never()).deleteAll(any());
        verify(membershipRepository, never()).saveAll(any());
        verify(productRepository, never()).save(any());
    }

    @Test
    void updateProduct_allowsPendingNewStoreMembershipWhenProductIsDraft() {
        ProductJpaEntity product = product();
        UUID pendingCategoryId = UUID.randomUUID();
        UUID globalCategoryId = UUID.randomUUID();
        ProductCategoryMembershipJpaEntity originalMembership = membership(product.getId(), product.getCategoryId());
        ProductCategoryMembershipJpaEntity replacementMembership = membership(product.getId(), pendingCategoryId);
        when(productRepository.findByIdAndDeletedAtIsNull(product.getId())).thenReturn(Optional.of(product));
        when(membershipRepository.findByIdProductId(product.getId())).thenReturn(
                List.of(originalMembership), List.of(replacementMembership));
        when(categoryRepository.findById(pendingCategoryId)).thenReturn(Optional.of(
                activeStoreCategory(pendingCategoryId, null, product.getSellerId())));
        when(mappingRepository.findById(pendingCategoryId)).thenReturn(Optional.of(
                mapping(pendingCategoryId, globalCategoryId, StoreCategoryGlobalMappingStatus.PENDING)));
        when(categoryRepository.findById(globalCategoryId)).thenReturn(Optional.of(
                activeCategory(globalCategoryId, null)));
        when(productRepository.save(product)).thenReturn(product);

        ProductResponse response = productService.updateProduct(product.getId(), product.getSellerId(), false,
                new UpdateProductRequest(pendingCategoryId, null, null, null, null, null, null, null));

        assertThat(response.status()).isEqualTo(ProductStatus.DRAFT);
        assertThat(response.categoryId()).isEqualTo(pendingCategoryId);
        verify(membershipRepository).delete(originalMembership);
        verify(membershipRepository).save(any(ProductCategoryMembershipJpaEntity.class));
        verify(productRepository).save(product);
    }

    @Test
    void updateProduct_rejectsActivatingDraftProductWhenStoreMappingIsPending() {
        ProductJpaEntity product = product();
        UUID storeCategoryId = product.getCategoryId();
        UUID globalCategoryId = UUID.randomUUID();
        when(productRepository.findByIdAndDeletedAtIsNull(product.getId())).thenReturn(Optional.of(product));
        when(membershipRepository.findByIdProductId(product.getId())).thenReturn(List.of(
                membership(product.getId(), storeCategoryId)
        ));
        when(mappingRepository.findById(storeCategoryId)).thenReturn(Optional.of(
                mapping(storeCategoryId, globalCategoryId, StoreCategoryGlobalMappingStatus.PENDING)));

        assertThatThrownBy(() -> productService.updateProduct(product.getId(), product.getSellerId(), false,
                new UpdateProductRequest(null, null, null, null, null, null, null, ProductStatus.ACTIVE)))
                .isInstanceOf(BusinessException.class)
                .satisfies(e -> assertThat(((BusinessException) e).getErrorCode())
                        .isEqualTo(CatalogErrorCode.PRODUCT_CATEGORY_MEMBERSHIP_CONFLICT));

        verify(productRepository, never()).save(any());
    }

    @Test
    void updateProduct_allowsActivatingDraftProductWhenStoreMappingIsApproved() {
        ProductJpaEntity product = product();
        UUID storeCategoryId = product.getCategoryId();
        UUID globalCategoryId = UUID.randomUUID();
        when(productRepository.findByIdAndDeletedAtIsNull(product.getId())).thenReturn(Optional.of(product));
        when(membershipRepository.findByIdProductId(product.getId())).thenReturn(List.of(
                membership(product.getId(), storeCategoryId)
        ));
        when(mappingRepository.findById(storeCategoryId)).thenReturn(Optional.of(
                approvedMapping(storeCategoryId, globalCategoryId)));
        when(productRepository.save(product)).thenReturn(product);

        ProductResponse response = productService.updateProduct(product.getId(), product.getSellerId(), false,
                new UpdateProductRequest(null, null, null, null, null, null, null, ProductStatus.ACTIVE));

        assertThat(response.status()).isEqualTo(ProductStatus.ACTIVE);
        verify(productRepository).save(product);
    }

    @Test
    void updateProduct_rejectsAddingPendingStoreCategoryWhenActivatingDraftProduct() {
        ProductJpaEntity product = product();
        UUID pendingCategoryId = UUID.randomUUID();
        UUID globalCategoryId = UUID.randomUUID();
        when(productRepository.findByIdAndDeletedAtIsNull(product.getId())).thenReturn(Optional.of(product));
        when(membershipRepository.findByIdProductId(product.getId())).thenReturn(List.of(
                membership(product.getId(), product.getCategoryId())
        ));
        when(categoryRepository.findById(pendingCategoryId)).thenReturn(Optional.of(
                activeStoreCategory(pendingCategoryId, null, product.getSellerId())));
        when(mappingRepository.findById(pendingCategoryId)).thenReturn(Optional.of(
                mapping(pendingCategoryId, globalCategoryId, StoreCategoryGlobalMappingStatus.PENDING)));

        assertThatThrownBy(() -> productService.updateProduct(product.getId(), product.getSellerId(), false,
                new UpdateProductRequest(pendingCategoryId, null, null, null, null, null, null, ProductStatus.ACTIVE)))
                .isInstanceOf(BusinessException.class)
                .satisfies(e -> assertThat(((BusinessException) e).getErrorCode())
                        .isEqualTo(CatalogErrorCode.PRODUCT_CATEGORY_MEMBERSHIP_CONFLICT));

        verify(membershipRepository, never()).delete(any());
        verify(membershipRepository, never()).save(any());
        verify(productRepository, never()).save(any());
    }

    @Test
    void updateProduct_rejectsOtherSellerStoreCategoryBeforeAnyMembershipWrite() {
        ProductJpaEntity product = product();
        UUID otherStoreCategoryId = UUID.randomUUID();
        UUID sellerB = UUID.randomUUID();
        CategoryJpaEntity otherStoreCategory = activeCategory(otherStoreCategoryId, null);
        otherStoreCategory.setScope(CategoryScope.STORE);
        otherStoreCategory.setSellerId(sellerB);
        when(productRepository.findByIdAndDeletedAtIsNull(product.getId())).thenReturn(Optional.of(product));
        when(membershipRepository.findByIdProductId(product.getId())).thenReturn(List.of(
                membership(product.getId(), product.getCategoryId())
        ));
        when(categoryRepository.findById(otherStoreCategoryId)).thenReturn(Optional.of(otherStoreCategory));

        assertThatThrownBy(() -> productService.updateProduct(product.getId(), product.getSellerId(), false,
                new UpdateProductRequest(null, null, null, null, null, null, null, null,
                        List.of(otherStoreCategoryId), null)))
                .isInstanceOf(BusinessException.class)
                .satisfies(e -> assertThat(((BusinessException) e).getErrorCode())
                        .isEqualTo(CatalogErrorCode.STORE_CATEGORY_OWNER_MISMATCH));
        verify(membershipRepository, never()).deleteAll(any());
        verify(membershipRepository, never()).saveAll(any());
        verify(productRepository, never()).save(any());
    }

    private CategoryJpaEntity activeCategory(UUID id, UUID parentId) {
        return CategoryJpaEntity.builder()
                .id(id)
                .parentId(parentId)
                .name("Active Category")
                .level(parentId == null ? 1 : 2)
                .status("ACTIVE")
                .scope(CategoryScope.GLOBAL)
                .build();
    }

    private CategoryJpaEntity activeStoreCategory(UUID id, UUID parentId, UUID sellerId) {
        return CategoryJpaEntity.builder()
                .id(id)
                .parentId(parentId)
                .name("Active Store Category")
                .level(parentId == null ? 1 : 2)
                .status("ACTIVE")
                .scope(CategoryScope.STORE)
                .sellerId(sellerId)
                .build();
    }

    private void stubApprovedStoreMembership(UUID storeCategoryId, UUID sellerId) {
        UUID globalCategoryId = UUID.randomUUID();
        when(categoryRepository.findById(storeCategoryId)).thenReturn(Optional.of(
                activeStoreCategory(storeCategoryId, null, sellerId)));
        when(mappingRepository.findById(storeCategoryId)).thenReturn(Optional.of(
                approvedMapping(storeCategoryId, globalCategoryId)));
        when(categoryRepository.findById(globalCategoryId)).thenReturn(Optional.of(
                activeCategory(globalCategoryId, null)));
    }

    private StoreCategoryGlobalMappingJpaEntity approvedMapping(UUID storeCategoryId, UUID globalCategoryId) {
        return mapping(storeCategoryId, globalCategoryId, StoreCategoryGlobalMappingStatus.APPROVED);
    }

    private StoreCategoryGlobalMappingJpaEntity mapping(
            UUID storeCategoryId,
            UUID globalCategoryId,
            StoreCategoryGlobalMappingStatus status
    ) {
        return StoreCategoryGlobalMappingJpaEntity.builder()
                .storeCategoryId(storeCategoryId)
                .globalCategoryId(globalCategoryId)
                .status(status)
                .requestedBy(UUID.randomUUID())
                .build();
    }

    private void assertCreateRejectsNonApprovedStoreMapping(StoreCategoryGlobalMappingStatus status) {
        ProductJpaEntity product = product();
        UUID globalCategoryId = UUID.randomUUID();
        when(categoryRepository.findById(product.getCategoryId())).thenReturn(Optional.of(
                activeStoreCategory(product.getCategoryId(), null, product.getSellerId())));
        when(mappingRepository.findById(product.getCategoryId())).thenReturn(Optional.of(
                mapping(product.getCategoryId(), globalCategoryId, status)));

        assertThatThrownBy(() -> productService.createProduct(product.getSellerId(), product.getSellerId(),
                new CreateProductRequest(product.getCategoryId(), product.getSellerId(), "Not approved", "Description",
                        ProductCondition.NEW, new BigDecimal("100000"), ProductCurrencyPolicy.VND, false)))
                .isInstanceOf(BusinessException.class)
                .satisfies(e -> assertThat(((BusinessException) e).getErrorCode())
                        .isEqualTo(CatalogErrorCode.PRODUCT_CATEGORY_MEMBERSHIP_CONFLICT));

        verify(productRepository, never()).save(any());
        verify(membershipRepository, never()).saveAll(any());
    }

    @Test
    void createProduct_withImages_savesImagesToRepositoryAndReturnsThem() {
        ProductJpaEntity product = product();
        stubApprovedStoreMembership(product.getCategoryId(), product.getSellerId());

        when(productRepository.save(any(ProductJpaEntity.class))).thenAnswer(inv -> {
            ProductJpaEntity p = inv.getArgument(0);
            p.setId(product.getId());
            return p;
        });

        when(imageRepository.saveAll(any())).thenAnswer(inv -> inv.getArgument(0));

        List<ProductImageRequest> imageRequests = List.of(
                new ProductImageRequest("http://cdn.test/p1.jpg", true, 0),
                new ProductImageRequest("http://cdn.test/p2.jpg", false, 1)
        );

        CreateProductRequest request = new CreateProductRequest(
                product.getCategoryId(),
                product.getSellerId(),
                product.getName(),
                product.getDescription(),
                product.getCondition(),
                product.getDisplayPrice(),
                product.getCurrency(),
                product.isAuctionEnabled(),
                List.of(product.getCategoryId()),
                imageRequests
        );

        ProductResponse response = productService.createProduct(product.getSellerId(), product.getSellerId(), request);

        assertThat(response).isNotNull();
        assertThat(response.images()).hasSize(2);
        assertThat(response.images().get(0).imageUrl()).isEqualTo("http://cdn.test/p1.jpg");
        assertThat(response.images().get(0).isPrimary()).isTrue();
        assertThat(response.images().get(1).imageUrl()).isEqualTo("http://cdn.test/p2.jpg");
        assertThat(response.images().get(1).isPrimary()).isFalse();

        verify(imageRepository).saveAll(any());
    }

    @Test
    void updateProduct_withImages_replacesExistingImagesAndReturnsThem() {
        ProductJpaEntity product = product();
        when(productRepository.findByIdAndDeletedAtIsNull(product.getId())).thenReturn(Optional.of(product));
        when(productRepository.save(any(ProductJpaEntity.class))).thenAnswer(inv -> inv.getArgument(0));

        List<ProductImageJpaEntity> newSavedImages = List.of(
                ProductImageJpaEntity.builder()
                        .id(UUID.randomUUID())
                        .productId(product.getId())
                        .imageUrl("http://cdn.test/updated.jpg")
                        .isPrimary(true)
                        .sortOrder(0)
                        .build()
        );
        when(imageRepository.saveAll(any())).thenReturn(newSavedImages);
        when(imageRepository.findByProductIdOrderBySortOrderAscIdAsc(product.getId())).thenReturn(newSavedImages);

        List<ProductImageRequest> updatedImageRequests = List.of(
                new ProductImageRequest("http://cdn.test/updated.jpg", true, 0)
        );

        UpdateProductRequest request = new UpdateProductRequest(
                null, "Updated Name", null, null, null, null, null, null, null, null, updatedImageRequests
        );

        ProductResponse response = productService.updateProduct(product.getId(), product.getSellerId(), false, request);

        assertThat(response).isNotNull();
        assertThat(response.images()).hasSize(1);
        assertThat(response.images().get(0).imageUrl()).isEqualTo("http://cdn.test/updated.jpg");

        verify(imageRepository).deleteByProductId(product.getId());
        verify(imageRepository).flush();
        verify(imageRepository).saveAll(any());
    }

    @Test
    void getProductById_returnsImagesSorted() {
        ProductJpaEntity product = product();
        when(productRepository.findActivePublicById(eq(product.getId()), anyInt())).thenReturn(Optional.of(product));

        List<ProductImageJpaEntity> images = List.of(
                ProductImageJpaEntity.builder().id(UUID.randomUUID()).productId(product.getId()).imageUrl("http://cdn.test/i1.jpg").isPrimary(true).sortOrder(0).build(),
                ProductImageJpaEntity.builder().id(UUID.randomUUID()).productId(product.getId()).imageUrl("http://cdn.test/i2.jpg").isPrimary(false).sortOrder(1).build()
        );
        when(imageRepository.findByProductIdOrderBySortOrderAscIdAsc(product.getId())).thenReturn(images);

        PublicProductDetailResponse response = productService.getProductById(product.getId());

        assertThat(response).isNotNull();
        assertThat(response.images()).hasSize(2);
        assertThat(response.images().get(0).imageUrl()).isEqualTo("http://cdn.test/i1.jpg");
        assertThat(response.images().get(1).imageUrl()).isEqualTo("http://cdn.test/i2.jpg");
    }

    private ProductCategoryMembershipJpaEntity membership(UUID productId, UUID categoryId) {
        return ProductCategoryMembershipJpaEntity.current(productId, categoryId, UUID.randomUUID());
    }

    private ProductVariantJpaEntity activeVariant(UUID productId) {
        return ProductVariantJpaEntity.builder()
                .id(UUID.randomUUID())
                .productId(productId)
                .sku("SKU-" + UUID.randomUUID())
                .variantName("Default")
                .price(BigDecimal.TEN)
                .status("ACTIVE")
                .build();
    }

    @Test
    void getProductSellerInfo_whenPublicActiveProduct_returnsExpectedResponse() {
        ProductJpaEntity product = product();
        product.setStatus(ProductStatus.ACTIVE);
        UUID productId = product.getId();
        UUID sellerId = product.getSellerId();
        UUID storeId = UUID.randomUUID();

        when(productRepository.findActivePublicById(productId, CategoryHierarchyPolicy.maxDepth()))
                .thenReturn(Optional.of(product));
        when(productRepository.countActivePublicProductsBySellerId(sellerId))
                .thenReturn(5L);

        SellerStoreDirectoryService.SellerStoreProfile profile = new SellerStoreDirectoryService.SellerStoreProfile(
                new SellerStoreDirectoryService.SellerStoreProfile.SellerProfile(sellerId, "Khánh Văn", "https://example.com/avatar.jpg"),
                new SellerStoreDirectoryService.SellerStoreProfile.StoreProfile(storeId, "Khánh Văn Store", 4.8, 120L)
        );
        when(sellerStoreDirectoryService.getSellerStore(sellerId)).thenReturn(profile);

        ProductSellerResponse response = productService.getProductSellerInfo(productId);

        assertThat(response).isNotNull();
        assertThat(response.seller().id()).isEqualTo(sellerId);
        assertThat(response.seller().name()).isEqualTo("Khánh Văn");
        assertThat(response.seller().avatar()).isEqualTo("https://example.com/avatar.jpg");
        assertThat(response.store().id()).isEqualTo(storeId);
        assertThat(response.store().name()).isEqualTo("Khánh Văn Store");
        assertThat(response.store().totalProducts()).isEqualTo(5L);
        assertThat(response.store().rating().averageRating()).isEqualTo(4.8);
        assertThat(response.store().rating().totalReviews()).isEqualTo(120L);
        assertThat(response.store().responseRate()).isNull();
        assertThat(response.store().responseTime()).isNull();
    }

    @Test
    void getProductSellerInfo_whenProductNotFound_throwsProductNotFound() {
        UUID productId = UUID.randomUUID();
        when(productRepository.findActivePublicById(productId, CategoryHierarchyPolicy.maxDepth()))
                .thenReturn(Optional.empty());

        assertThatThrownBy(() -> productService.getProductSellerInfo(productId))
                .isInstanceOf(BusinessException.class)
                .satisfies(e -> assertThat(((BusinessException) e).getErrorCode())
                        .isEqualTo(CatalogErrorCode.PRODUCT_NOT_FOUND));
    }

    @Test
    void getProductSellerInfo_whenProductDraftAndGuest_throwsProductNotFound() {
        UUID productId = UUID.randomUUID();
        when(productRepository.findActivePublicById(productId, CategoryHierarchyPolicy.maxDepth()))
                .thenReturn(Optional.empty());

        assertThatThrownBy(() -> productService.getProductSellerInfo(productId, null, false))
                .isInstanceOf(BusinessException.class)
                .satisfies(e -> assertThat(((BusinessException) e).getErrorCode())
                        .isEqualTo(CatalogErrorCode.PRODUCT_NOT_FOUND));
    }

    @Test
    void getProductSellerInfo_whenProductDraftAndOwnerSeller_returnsResponse() {
        ProductJpaEntity product = product(); // DRAFT
        UUID productId = product.getId();
        UUID sellerId = product.getSellerId();
        UUID storeId = UUID.randomUUID();

        when(productRepository.findActivePublicById(productId, CategoryHierarchyPolicy.maxDepth()))
                .thenReturn(Optional.empty());
        when(productRepository.findByIdAndDeletedAtIsNull(productId))
                .thenReturn(Optional.of(product));
        when(productRepository.countActivePublicProductsBySellerId(sellerId))
                .thenReturn(1L);

        SellerStoreDirectoryService.SellerStoreProfile profile = new SellerStoreDirectoryService.SellerStoreProfile(
                new SellerStoreDirectoryService.SellerStoreProfile.SellerProfile(sellerId, "Khánh Văn", "https://example.com/avatar.jpg"),
                new SellerStoreDirectoryService.SellerStoreProfile.StoreProfile(storeId, "Khánh Văn Store", 5.0, 10L)
        );
        when(sellerStoreDirectoryService.getSellerStore(sellerId)).thenReturn(profile);

        ProductSellerResponse response = productService.getProductSellerInfo(productId, sellerId, false);

        assertThat(response).isNotNull();
        assertThat(response.seller().id()).isEqualTo(sellerId);
        assertThat(response.store().id()).isEqualTo(storeId);
        assertThat(response.store().totalProducts()).isEqualTo(1L);
    }

    @Test
    void getProductSellerInfo_whenProductHasNoSellerId_throwsStoreNotFound() {
        ProductJpaEntity product = product();
        product.setStatus(ProductStatus.ACTIVE);
        product.setSellerId(null);
        UUID productId = product.getId();

        when(productRepository.findActivePublicById(productId, CategoryHierarchyPolicy.maxDepth()))
                .thenReturn(Optional.of(product));

        assertThatThrownBy(() -> productService.getProductSellerInfo(productId))
                .isInstanceOf(BusinessException.class)
                .satisfies(e -> assertThat(((BusinessException) e).getErrorCode())
                        .isEqualTo(CatalogErrorCode.STORE_NOT_FOUND));
    }

    @Test
    void getProductSellerInfo_whenSellerStoreDirectoryThrows_bubblesUpException() {
        ProductJpaEntity product = product();
        product.setStatus(ProductStatus.ACTIVE);
        UUID productId = product.getId();
        UUID sellerId = product.getSellerId();

        when(productRepository.findActivePublicById(productId, CategoryHierarchyPolicy.maxDepth()))
                .thenReturn(Optional.of(product));
        when(sellerStoreDirectoryService.getSellerStore(sellerId))
                .thenThrow(new BusinessException(CatalogErrorCode.SELLER_VERIFICATION_UNAVAILABLE));

        assertThatThrownBy(() -> productService.getProductSellerInfo(productId))
                .isInstanceOf(BusinessException.class)
                .satisfies(e -> assertThat(((BusinessException) e).getErrorCode())
                        .isEqualTo(CatalogErrorCode.SELLER_VERIFICATION_UNAVAILABLE));
    }

    private ProductJpaEntity product() {
        return ProductJpaEntity.builder()
                .id(UUID.randomUUID())
                .categoryId(UUID.randomUUID())
                .sellerId(UUID.randomUUID())
                .name("Original name")
                .description("Original description")
                .condition(ProductCondition.NEW)
                .displayPrice(new BigDecimal("125000"))
                .currency(ProductCurrencyPolicy.VND)
                .isAuctionEnabled(false)
                .status(ProductStatus.DRAFT)
                .build();
    }
}
