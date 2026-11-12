package com.nexus.catalog.infrastructure.persistence;

import static org.junit.jupiter.api.Assertions.*;

import com.nexus.catalog.application.dto.response.SkuOwnershipResponse;
import com.nexus.catalog.application.service.SkuOwnershipService;
import com.nexus.catalog.infrastructure.exception.CatalogErrorCode;
import com.nexus.common.exception.BusinessException;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.annotation.Transactional;

@SpringBootTest
@ActiveProfiles("test")
@Transactional
class SkuOwnershipPersistenceIntegrationTest extends AbstractPostgresIntegrationTest {

    @Autowired
    private SkuOwnershipService skuOwnershipService;

    @Autowired
    private ProductVariantJpaRepository variantRepository;

    @Autowired
    private ProductJpaRepository productRepository;

    // Seeded data from V2__seed_dev_data.sql
    private static final UUID SEED_SELLER_ID = UUID.fromString("33333333-3333-4333-8333-333333333333");
    private static final UUID SEED_PRODUCT_ID = UUID.fromString("11111111-1111-4111-8111-111111111111");
    private static final UUID SEED_VARIANT_ID = UUID.fromString("aaaaaaaa-1111-4111-8111-111111111111");
    private static final String SEED_SKU = "PLANAR-STD-01";

    @Test
    @DisplayName("Repository: findByIdAndDeletedAtIsNull returns active seeded variant")
    void testFindByIdAndDeletedAtIsNull() {
        Optional<ProductVariantJpaEntity> variantOpt = variantRepository.findByIdAndDeletedAtIsNull(SEED_VARIANT_ID);
        assertTrue(variantOpt.isPresent());
        assertEquals(SEED_SKU, variantOpt.get().getSku());
        assertEquals(SEED_PRODUCT_ID, variantOpt.get().getProductId());
    }

    @Test
    @DisplayName("Repository: findBySkuAndDeletedAtIsNull returns active seeded variant")
    void testFindBySkuAndDeletedAtIsNull() {
        Optional<ProductVariantJpaEntity> variantOpt = variantRepository.findBySkuAndDeletedAtIsNull(SEED_SKU);
        assertTrue(variantOpt.isPresent());
        assertEquals(SEED_VARIANT_ID, variantOpt.get().getId());
    }

    @Test
    @DisplayName("Repository: findBySkuIgnoreCaseAndDeletedAtIsNull returns variant case-insensitively")
    void testFindBySkuIgnoreCaseAndDeletedAtIsNull() {
        Optional<ProductVariantJpaEntity> variantOpt = variantRepository.findBySkuIgnoreCaseAndDeletedAtIsNull(SEED_SKU.toLowerCase());
        assertTrue(variantOpt.isPresent());
        assertEquals(SEED_VARIANT_ID, variantOpt.get().getId());
    }

    @Test
    @DisplayName("Service: verifyOwnership on seeded data with stock returns eligible=true")
    void testVerifyOwnership_SeededData_Success() {
        // Set in-stock quantity for the seeded variant in this transaction
        ProductVariantJpaEntity variant = variantRepository.findById(SEED_VARIANT_ID).orElseThrow();
        variant.setStockQuantity(10);
        variantRepository.saveAndFlush(variant);

        SkuOwnershipResponse response = skuOwnershipService.verifyOwnership(SEED_VARIANT_ID.toString(), SEED_SELLER_ID);

        assertNotNull(response);
        assertEquals(SEED_PRODUCT_ID, response.getProductId());
        assertEquals(SEED_VARIANT_ID, response.getVariantId());
        assertEquals(SEED_SKU, response.getSku());
        assertEquals(SEED_SELLER_ID, response.getSellerId());
        assertEquals("Studio Reference Planar Headphones", response.getProductName());
        assertEquals("Standard Edition", response.getVariantName());
        assertEquals("ACTIVE", response.getStatus());
        assertEquals("ACTIVE", response.getVariantStatus());
        assertEquals(10, response.getStockQuantity());
        assertTrue(response.isEligible());
        assertNull(response.getIneligibleReason());
    }

    @Test
    @DisplayName("Service: verifyOwnership on seeded data with zero stock returns eligible=false")
    void testVerifyOwnership_SeededData_ZeroStock_Ineligible() {
        // By default V15 initialized stock_quantity to 0
        ProductVariantJpaEntity variant = variantRepository.findById(SEED_VARIANT_ID).orElseThrow();
        variant.setStockQuantity(0);
        variantRepository.saveAndFlush(variant);

        SkuOwnershipResponse response = skuOwnershipService.verifyOwnership(SEED_VARIANT_ID.toString(), SEED_SELLER_ID);

        assertNotNull(response);
        assertFalse(response.isEligible());
        assertNotNull(response.getIneligibleReason());
        assertTrue(response.getIneligibleReason().contains("hết hàng"));
    }

    @Test
    @DisplayName("Service: verifyOwnership with wrong sellerId throws UNAUTHORIZED_PRODUCT_ACCESS")
    void testVerifyOwnership_WrongSeller_Throws() {
        UUID wrongSeller = UUID.randomUUID();

        BusinessException be = assertThrows(BusinessException.class, () ->
                skuOwnershipService.verifyOwnership(SEED_SKU, wrongSeller)
        );
        assertEquals(CatalogErrorCode.UNAUTHORIZED_PRODUCT_ACCESS, be.getErrorCode());
    }
}
