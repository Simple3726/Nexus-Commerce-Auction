package com.nexus.catalog.application.service;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

import com.nexus.catalog.application.dto.response.SkuOwnershipResponse;
import com.nexus.catalog.domain.model.ProductCondition;
import com.nexus.catalog.domain.model.ProductStatus;
import com.nexus.catalog.infrastructure.exception.CatalogErrorCode;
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
}

