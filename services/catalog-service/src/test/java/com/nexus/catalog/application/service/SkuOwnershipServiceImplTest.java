package com.nexus.catalog.application.service;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

import com.nexus.catalog.application.dto.response.SkuOwnershipResponse;
import com.nexus.catalog.application.port.SellerStoreDirectoryService;
import com.nexus.catalog.domain.model.ProductCondition;
import com.nexus.catalog.domain.model.ProductStatus;
import com.nexus.catalog.infrastructure.exception.CatalogErrorCode;
import com.nexus.catalog.infrastructure.persistence.CategoryJpaEntity;
import com.nexus.catalog.infrastructure.persistence.CategoryJpaRepository;
import com.nexus.catalog.infrastructure.persistence.ProductHideStateJpaRepository;
import com.nexus.catalog.infrastructure.persistence.ProductImageJpaEntity;
import com.nexus.catalog.infrastructure.persistence.ProductImageJpaRepository;
import com.nexus.catalog.infrastructure.persistence.ProductJpaEntity;
import com.nexus.catalog.infrastructure.persistence.ProductJpaRepository;
import com.nexus.catalog.infrastructure.persistence.ProductVariantJpaEntity;
import com.nexus.catalog.infrastructure.persistence.ProductVariantJpaRepository;
import com.nexus.common.exception.BusinessException;
import java.math.BigDecimal;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

@ExtendWith(MockitoExtension.class)
class SkuOwnershipServiceImplTest {

    @Mock
    private ProductJpaRepository productRepository;

    @Mock
    private ProductVariantJpaRepository variantRepository;

    @Mock
    private ProductHideStateJpaRepository hideStateRepository;

    @Mock
    private ProductImageJpaRepository imageRepository;

    @InjectMocks
    private SkuOwnershipServiceImpl skuOwnershipService;

    private UUID sellerId;
    private UUID productId;
    private UUID variantId;
    private String skuCode;
    private ProductJpaEntity activeProduct;
    private ProductVariantJpaEntity activeVariant;

    @BeforeEach
    void setUp() {
        sellerId = UUID.randomUUID();
        productId = UUID.randomUUID();
        variantId = UUID.randomUUID();
        skuCode = "ROLEX-SUB-41";

        activeProduct = ProductJpaEntity.builder()
                .id(productId)
                .categoryId(UUID.randomUUID())
                .sellerId(sellerId)
                .name("Rolex Submariner 41mm")
                .condition(ProductCondition.NEW)
                .displayPrice(new BigDecimal("250000000.00"))
                .status(ProductStatus.ACTIVE)
                .isAuctionEnabled(true)
                .build();

        activeVariant = ProductVariantJpaEntity.builder()
                .id(variantId)
                .productId(productId)
                .sku(skuCode)
                .variantName("Oystersteel Black Dial")
                .price(new BigDecimal("250000000.00"))
                .status("ACTIVE")
                .stockQuantity(5)
                .build();
    }

    @Test
    @DisplayName("verifyOwnership: Lookup by Variant UUID succeeds with eligible=true and primary image")
    void testVerifyOwnership_ByVariantUuid_Success() {
        when(variantRepository.findByIdAndDeletedAtIsNull(variantId)).thenReturn(Optional.of(activeVariant));
        when(productRepository.findByIdAndDeletedAtIsNull(productId)).thenReturn(Optional.of(activeProduct));
        when(hideStateRepository.existsByProductIdAndHiddenTrue(productId)).thenReturn(false);

        ProductImageJpaEntity primaryImage = ProductImageJpaEntity.builder()
                .id(UUID.randomUUID())
                .productId(productId)
                .imageUrl("https://cdn.nexus.com/rolex-primary.jpg")
                .isPrimary(true)
                .sortOrder(0)
                .build();
        when(imageRepository.findByProductIdOrderBySortOrderAscIdAsc(productId)).thenReturn(List.of(primaryImage));

        SkuOwnershipResponse response = skuOwnershipService.verifyOwnership(variantId.toString(), sellerId);

        assertNotNull(response);
        assertTrue(response.isEligible());
        assertNull(response.getIneligibleReason());
        assertEquals(productId, response.getProductId());
        assertEquals(variantId, response.getVariantId());
        assertEquals(skuCode, response.getSku());
        assertEquals(sellerId, response.getSellerId());
        assertEquals("Rolex Submariner 41mm", response.getProductName());
        assertEquals("https://cdn.nexus.com/rolex-primary.jpg", response.getImageUrl());
        assertEquals("ACTIVE", response.getStatus());
        assertEquals("ACTIVE", response.getVariantStatus());
        assertEquals(5, response.getStockQuantity());
    }

    @Test
    @DisplayName("verifyOwnership: Lookup by SKU Code string succeeds")
    void testVerifyOwnership_BySkuCode_Success() {
        when(variantRepository.findBySkuAndDeletedAtIsNull(skuCode)).thenReturn(Optional.of(activeVariant));
        when(productRepository.findByIdAndDeletedAtIsNull(productId)).thenReturn(Optional.of(activeProduct));
        when(hideStateRepository.existsByProductIdAndHiddenTrue(productId)).thenReturn(false);
        when(imageRepository.findByProductIdOrderBySortOrderAscIdAsc(productId)).thenReturn(List.of());

        SkuOwnershipResponse response = skuOwnershipService.verifyOwnership(skuCode, sellerId);

        assertNotNull(response);
        assertTrue(response.isEligible());
        assertEquals(skuCode, response.getSku());
        assertNull(response.getImageUrl());
    }

    @Test
    @DisplayName("verifyOwnership: Lookup by Product UUID when product has exactly 1 variant succeeds")
    void testVerifyOwnership_ByProductUuid_SingleVariant() {
        when(variantRepository.findByIdAndDeletedAtIsNull(productId)).thenReturn(Optional.empty());
        when(variantRepository.findBySkuAndDeletedAtIsNull(productId.toString())).thenReturn(Optional.empty());
        when(variantRepository.findBySkuIgnoreCaseAndDeletedAtIsNull(productId.toString())).thenReturn(Optional.empty());

        when(productRepository.findByIdAndDeletedAtIsNull(productId)).thenReturn(Optional.of(activeProduct));
        when(variantRepository.findByProductIdAndDeletedAtIsNull(productId)).thenReturn(List.of(activeVariant));
        when(hideStateRepository.existsByProductIdAndHiddenTrue(productId)).thenReturn(false);
        when(imageRepository.findByProductIdOrderBySortOrderAscIdAsc(productId)).thenReturn(List.of());

        SkuOwnershipResponse response = skuOwnershipService.verifyOwnership(productId.toString(), sellerId);

        assertNotNull(response);
        assertTrue(response.isEligible());
        assertEquals(variantId, response.getVariantId());
    }

    @Test
    @DisplayName("verifyOwnership: Lookup by Product UUID when product has multiple variants throws INVALID_REQUEST")
    void testVerifyOwnership_ByProductUuid_MultipleVariants_Throws() {
        when(variantRepository.findByIdAndDeletedAtIsNull(productId)).thenReturn(Optional.empty());
        when(variantRepository.findBySkuAndDeletedAtIsNull(productId.toString())).thenReturn(Optional.empty());
        when(variantRepository.findBySkuIgnoreCaseAndDeletedAtIsNull(productId.toString())).thenReturn(Optional.empty());

        ProductVariantJpaEntity v2 = ProductVariantJpaEntity.builder().id(UUID.randomUUID()).productId(productId).sku("V2").build();
        when(productRepository.findByIdAndDeletedAtIsNull(productId)).thenReturn(Optional.of(activeProduct));
        when(variantRepository.findByProductIdAndDeletedAtIsNull(productId)).thenReturn(List.of(activeVariant, v2));

        BusinessException be = assertThrows(BusinessException.class, () ->
                skuOwnershipService.verifyOwnership(productId.toString(), sellerId)
        );
        assertEquals(CatalogErrorCode.INVALID_REQUEST, be.getErrorCode());
        assertTrue(be.getMessage().contains("multiple variants"));
    }

    @Test
    @DisplayName("verifyOwnership: Seller does not own product throws UNAUTHORIZED_PRODUCT_ACCESS (403)")
    void testVerifyOwnership_WrongSeller_ThrowsForbidden() {
        when(variantRepository.findByIdAndDeletedAtIsNull(variantId)).thenReturn(Optional.of(activeVariant));
        when(productRepository.findByIdAndDeletedAtIsNull(productId)).thenReturn(Optional.of(activeProduct));

        UUID anotherSellerId = UUID.randomUUID();

        BusinessException be = assertThrows(BusinessException.class, () ->
                skuOwnershipService.verifyOwnership(variantId.toString(), anotherSellerId)
        );
        assertEquals(CatalogErrorCode.UNAUTHORIZED_PRODUCT_ACCESS, be.getErrorCode());
    }

    @Test
    @DisplayName("verifyOwnership: Variant not found throws VARIANT_NOT_FOUND (404)")
    void testVerifyOwnership_VariantNotFound_ThrowsNotFound() {
        when(variantRepository.findByIdAndDeletedAtIsNull(variantId)).thenReturn(Optional.empty());
        when(variantRepository.findBySkuAndDeletedAtIsNull(variantId.toString())).thenReturn(Optional.empty());
        when(variantRepository.findBySkuIgnoreCaseAndDeletedAtIsNull(variantId.toString())).thenReturn(Optional.empty());
        when(productRepository.findByIdAndDeletedAtIsNull(variantId)).thenReturn(Optional.empty());

        BusinessException be = assertThrows(BusinessException.class, () ->
                skuOwnershipService.verifyOwnership(variantId.toString(), sellerId)
        );
        assertEquals(CatalogErrorCode.VARIANT_NOT_FOUND, be.getErrorCode());
    }

    @Test
    @DisplayName("verifyOwnership: Product status DRAFT returns eligible=false with reason")
    void testVerifyOwnership_ProductDraft_Ineligible() {
        activeProduct.setStatus(ProductStatus.DRAFT);

        when(variantRepository.findByIdAndDeletedAtIsNull(variantId)).thenReturn(Optional.of(activeVariant));
        when(productRepository.findByIdAndDeletedAtIsNull(productId)).thenReturn(Optional.of(activeProduct));
        when(hideStateRepository.existsByProductIdAndHiddenTrue(productId)).thenReturn(false);
        when(imageRepository.findByProductIdOrderBySortOrderAscIdAsc(productId)).thenReturn(List.of());

        SkuOwnershipResponse response = skuOwnershipService.verifyOwnership(variantId.toString(), sellerId);

        assertNotNull(response);
        assertFalse(response.isEligible());
        assertNotNull(response.getIneligibleReason());
        assertTrue(response.getIneligibleReason().contains("chưa ở trạng thái ACTIVE"));
    }

    @Test
    @DisplayName("verifyOwnership: Product hidden by moderation returns eligible=false with reason")
    void testVerifyOwnership_ProductHidden_Ineligible() {
        when(variantRepository.findByIdAndDeletedAtIsNull(variantId)).thenReturn(Optional.of(activeVariant));
        when(productRepository.findByIdAndDeletedAtIsNull(productId)).thenReturn(Optional.of(activeProduct));
        when(hideStateRepository.existsByProductIdAndHiddenTrue(productId)).thenReturn(true);
        when(imageRepository.findByProductIdOrderBySortOrderAscIdAsc(productId)).thenReturn(List.of());

        SkuOwnershipResponse response = skuOwnershipService.verifyOwnership(variantId.toString(), sellerId);

        assertNotNull(response);
        assertFalse(response.isEligible());
        assertNotNull(response.getIneligibleReason());
        assertTrue(response.getIneligibleReason().contains("bị ẩn bởi ban quản trị"));
    }

    @Test
    @DisplayName("verifyOwnership: Variant status INACTIVE returns eligible=false with reason")
    void testVerifyOwnership_VariantInactive_Ineligible() {
        activeVariant.setStatus("INACTIVE");

        when(variantRepository.findByIdAndDeletedAtIsNull(variantId)).thenReturn(Optional.of(activeVariant));
        when(productRepository.findByIdAndDeletedAtIsNull(productId)).thenReturn(Optional.of(activeProduct));
        when(hideStateRepository.existsByProductIdAndHiddenTrue(productId)).thenReturn(false);
        when(imageRepository.findByProductIdOrderBySortOrderAscIdAsc(productId)).thenReturn(List.of());

        SkuOwnershipResponse response = skuOwnershipService.verifyOwnership(variantId.toString(), sellerId);

        assertNotNull(response);
        assertFalse(response.isEligible());
        assertNotNull(response.getIneligibleReason());
        assertTrue(response.getIneligibleReason().contains("không ở trạng thái ACTIVE"));
    }

    @Test
    @DisplayName("verifyOwnership: Out of stock (stockQuantity = 0) returns eligible=false with reason")
    void testVerifyOwnership_OutOfStock_Ineligible() {
        activeVariant.setStockQuantity(0);

        when(variantRepository.findByIdAndDeletedAtIsNull(variantId)).thenReturn(Optional.of(activeVariant));
        when(productRepository.findByIdAndDeletedAtIsNull(productId)).thenReturn(Optional.of(activeProduct));
        when(hideStateRepository.existsByProductIdAndHiddenTrue(productId)).thenReturn(false);
        when(imageRepository.findByProductIdOrderBySortOrderAscIdAsc(productId)).thenReturn(List.of());

        SkuOwnershipResponse response = skuOwnershipService.verifyOwnership(variantId.toString(), sellerId);

        assertNotNull(response);
        assertFalse(response.isEligible());
        assertNotNull(response.getIneligibleReason());
        assertTrue(response.getIneligibleReason().contains("hết hàng"));
    }

    @Test
    @DisplayName("getSkuSnapshotsBatch: null or empty returns empty list without repository calls")
    void testGetSkuSnapshotsBatch_NullOrEmpty() {
        assertTrue(skuOwnershipService.getSkuSnapshotsBatch(null).isEmpty());
        assertTrue(skuOwnershipService.getSkuSnapshotsBatch(List.of()).isEmpty());
        verifyNoInteractions(variantRepository, productRepository, imageRepository);
    }

    @Test
    @DisplayName("getSkuSnapshotsBatch: resolves multi-SKU variants, legacy single-variant product, primary vs fallback image, and skips deleted product")
    void testGetSkuSnapshotsBatch_MultiSkuAndEdgeCases() {
        UUID prod1Id = UUID.randomUUID();
        UUID var1AId = UUID.randomUUID();
        UUID var1BId = UUID.randomUUID();
        UUID legacyProdId = UUID.randomUUID();
        UUID legacyVarId = UUID.randomUUID();
        UUID deletedProdId = UUID.randomUUID();
        UUID deletedProdVarId = UUID.randomUUID();
        UUID missingId = UUID.randomUUID();

        ProductVariantJpaEntity var1A = ProductVariantJpaEntity.builder()
                .id(var1AId).productId(prod1Id).sku("PLANAR-BLK-01").variantName("Black").status("ACTIVE").build();
        ProductVariantJpaEntity var1B = ProductVariantJpaEntity.builder()
                .id(var1BId).productId(prod1Id).sku("PLANAR-SLV-02").variantName("Silver").status("ACTIVE").build();
        ProductVariantJpaEntity legacyVar = ProductVariantJpaEntity.builder()
                .id(legacyVarId).productId(legacyProdId).sku("LEGACY-SINGLE-01").variantName("Default").status("ACTIVE").build();
        ProductVariantJpaEntity deletedProdVar = ProductVariantJpaEntity.builder()
                .id(deletedProdVarId).productId(deletedProdId).sku("DELETED-PROD-01").variantName("Old").status("ACTIVE").build();

        ProductJpaEntity prod1 = ProductJpaEntity.builder()
                .id(prod1Id).sellerId(sellerId).name("HiFiMan Planar").status(ProductStatus.ACTIVE).build();
        ProductJpaEntity legacyProd = ProductJpaEntity.builder()
                .id(legacyProdId).sellerId(sellerId).name("Legacy Watch").status(ProductStatus.ACTIVE).build();
        ProductJpaEntity deletedProd = ProductJpaEntity.builder()
                .id(deletedProdId).sellerId(sellerId).name("Deleted Item").status(ProductStatus.INACTIVE)
                .deletedAt(java.time.Instant.now()).build();

        List<UUID> requestedIds = List.of(var1AId, var1BId, var1AId, legacyProdId, deletedProdVarId, missingId);

        when(variantRepository.findAllById(any()))
                .thenReturn(List.of(var1A, var1B, deletedProdVar));
        when(variantRepository.findByProductIdInAndDeletedAtIsNull(any()))
                .thenReturn(List.of(legacyVar));
        when(productRepository.findAllById(any()))
                .thenReturn(List.of(prod1, legacyProd, deletedProd));

        ProductImageJpaEntity nonPrimaryFirst = ProductImageJpaEntity.builder()
                .id(UUID.randomUUID()).productId(prod1Id).imageUrl("https://cdn.nexus.com/first.jpg")
                .isPrimary(false).sortOrder(0).build();
        ProductImageJpaEntity primarySecond = ProductImageJpaEntity.builder()
                .id(UUID.randomUUID()).productId(prod1Id).imageUrl("https://cdn.nexus.com/primary.jpg")
                .isPrimary(true).sortOrder(1).build();
        when(imageRepository.findByProductIdInOrderBySortOrderAscIdAsc(any()))
                .thenReturn(List.of(nonPrimaryFirst, primarySecond));

        List<SkuOwnershipResponse> result = skuOwnershipService.getSkuSnapshotsBatch(requestedIds);

        assertEquals(3, result.size());

        SkuOwnershipResponse r1 = result.get(0);
        assertEquals(prod1Id, r1.getProductId());
        assertEquals(var1AId, r1.getVariantId());
        assertEquals("PLANAR-BLK-01", r1.getSku());
        assertEquals("HiFiMan Planar", r1.getProductName());
        assertEquals("https://cdn.nexus.com/primary.jpg", r1.getImageUrl());

        SkuOwnershipResponse r2 = result.get(1);
        assertEquals(var1BId, r2.getVariantId());
        assertEquals("PLANAR-SLV-02", r2.getSku());

        SkuOwnershipResponse rLegacy = result.get(2);
        assertEquals(legacyProdId, rLegacy.getProductId());
        assertEquals(legacyVarId, rLegacy.getVariantId());
        assertEquals("LEGACY-SINGLE-01", rLegacy.getSku());
        assertNull(rLegacy.getImageUrl());

        verify(variantRepository, times(1)).findAllById(any());
        verify(productRepository, times(1)).findAllById(any());
        verify(imageRepository, times(1)).findByProductIdInOrderBySortOrderAscIdAsc(any());
    }

    @Test
    @DisplayName("verifyOwnership: returns enriched product & seller snapshots and tolerates seller lookup outage")
    void testVerifyOwnership_EnrichedSnapshotAndSellerFallback() {
        CategoryJpaRepository categoryRepo = mock(CategoryJpaRepository.class);
        SellerStoreDirectoryService sellerDir = mock(SellerStoreDirectoryService.class);
        SkuOwnershipServiceImpl enrichedService = new SkuOwnershipServiceImpl(
                productRepository, variantRepository, hideStateRepository, imageRepository, categoryRepo, sellerDir);

        activeProduct.setDescription("Phiên bản giới hạn đầy đủ hộp sổ thẻ 2024");
        UUID storeId = UUID.randomUUID();
        when(variantRepository.findByIdAndDeletedAtIsNull(variantId)).thenReturn(Optional.of(activeVariant));
        when(productRepository.findByIdAndDeletedAtIsNull(productId)).thenReturn(Optional.of(activeProduct));
        when(hideStateRepository.existsByProductIdAndHiddenTrue(productId)).thenReturn(false);
        when(imageRepository.findByProductIdOrderBySortOrderAscIdAsc(productId)).thenReturn(List.of(
                ProductImageJpaEntity.builder().id(UUID.randomUUID()).productId(productId)
                        .imageUrl("https://cdn.nexus.com/angle-2.jpg").isPrimary(false).sortOrder(1).build(),
                ProductImageJpaEntity.builder().id(UUID.randomUUID()).productId(productId)
                        .imageUrl("https://cdn.nexus.com/primary.jpg").isPrimary(true).sortOrder(0).build()
        ));
        when(categoryRepo.findById(activeProduct.getCategoryId())).thenReturn(Optional.of(
                CategoryJpaEntity.builder().id(activeProduct.getCategoryId()).name("Đồng hồ xa xỉ").build()
        ));
        when(sellerDir.getSellerStore(sellerId)).thenReturn(new SellerStoreDirectoryService.SellerStoreProfile(
                new SellerStoreDirectoryService.SellerStoreProfile.SellerProfile(sellerId, "Chủ shop", "https://cdn.nexus.com/avatar.jpg"),
                new SellerStoreDirectoryService.SellerStoreProfile.StoreProfile(storeId, "Luxury Timepieces VN", 4.9, 120L)
        ));

        SkuOwnershipResponse ok = enrichedService.verifyOwnership(variantId.toString(), sellerId);
        assertEquals("Phiên bản giới hạn đầy đủ hộp sổ thẻ 2024", ok.getProductDescription());
        assertEquals("NEW", ok.getProductCondition());
        assertEquals("Đồng hồ xa xỉ", ok.getCategoryName());
        assertEquals(List.of("https://cdn.nexus.com/primary.jpg", "https://cdn.nexus.com/angle-2.jpg"), ok.getImageUrls());
        assertEquals("Luxury Timepieces VN", ok.getSellerName());
        assertEquals("https://cdn.nexus.com/avatar.jpg", ok.getSellerAvatarUrl());
        assertEquals(storeId, ok.getSellerStoreId());

        // Seller directory failure must NOT break SKU ownership verification
        when(sellerDir.getSellerStore(sellerId)).thenThrow(new RuntimeException("user-service timeout"));
        SkuOwnershipResponse resilient = enrichedService.verifyOwnership(variantId.toString(), sellerId);
        assertTrue(resilient.isEligible());
        assertEquals("Đồng hồ xa xỉ", resilient.getCategoryName());
        assertNull(resilient.getSellerName());
    }

    @Test
    @DisplayName("getProductCategoriesBatch returns resolved canonical categories and omits unmapped products")
    void testGetProductCategoriesBatch_Success() {
        UUID p1 = UUID.randomUUID();
        UUID p2 = UUID.randomUUID();
        UUID cat1 = UUID.randomUUID();

        when(productRepository.findCanonicalCategoriesByProductIds(any()))
                .thenReturn(List.of(new com.nexus.catalog.infrastructure.persistence.ProductPublicCategoryRow(
                        p1, cat1, "Audio & HiFi"
                )));

        var result = skuOwnershipService.getProductCategoriesBatch(List.of(p1, p2));

        assertEquals(1, result.size());
        assertEquals(p1, result.get(0).productId());
        assertEquals(cat1, result.get(0).categoryId());
        assertEquals("Audio & HiFi", result.get(0).categoryName());
    }
}

