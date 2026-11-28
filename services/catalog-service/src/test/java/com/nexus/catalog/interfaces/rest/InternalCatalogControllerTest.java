package com.nexus.catalog.interfaces.rest;

import static org.junit.jupiter.api.Assertions.assertDoesNotThrow;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.nexus.catalog.application.dto.response.ProductCategorySnapshotResponse;
import com.nexus.catalog.application.dto.response.SkuOwnershipResponse;
import com.nexus.catalog.application.service.SkuOwnershipService;
import com.nexus.catalog.infrastructure.config.SecurityConfig;
import com.nexus.catalog.infrastructure.exception.CatalogErrorCode;
import com.nexus.common.api.GlobalExceptionHandler;
import com.nexus.common.exception.BusinessException;
import java.util.UUID;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.context.annotation.Import;
import org.springframework.mock.env.MockEnvironment;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;

@WebMvcTest(InternalCatalogController.class)
@Import({SecurityConfig.class, GlobalExceptionHandler.class})
@TestPropertySource(properties = {
        "nexus.internal.token=test-internal-secret-token"
})
class InternalCatalogControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @MockBean
    private SkuOwnershipService skuOwnershipService;

    @MockBean
    private JwtDecoder jwtDecoder;

    private final String validToken = "test-internal-secret-token";

    @Test
    @DisplayName("GET /api/v1/internal/catalog/skus/{id}/ownership without X-Internal-Token returns 401")
    void testMissingToken_Returns401() throws Exception {
        UUID sellerId = UUID.randomUUID();
        mockMvc.perform(get("/api/v1/internal/catalog/skus/ROLEX-SUB-41/ownership")
                        .param("sellerId", sellerId.toString()))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.error.code").value("CAT_INVALID_INTERNAL_TOKEN"));
    }

    @Test
    @DisplayName("GET /api/v1/internal/catalog/skus/{id}/ownership with invalid token returns 401")
    void testInvalidToken_Returns401() throws Exception {
        UUID sellerId = UUID.randomUUID();
        mockMvc.perform(get("/api/v1/internal/catalog/skus/ROLEX-SUB-41/ownership")
                        .header("X-Internal-Token", "wrong-token")
                        .param("sellerId", sellerId.toString()))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.error.code").value("CAT_INVALID_INTERNAL_TOKEN"));
    }

    @Test
    @DisplayName("GET /api/v1/internal/catalog/skus/{id}/ownership with valid token returns 200 and data")
    void testValidToken_Success() throws Exception {
        UUID sellerId = UUID.randomUUID();
        UUID productId = UUID.randomUUID();
        UUID variantId = UUID.randomUUID();

        SkuOwnershipResponse response = SkuOwnershipResponse.builder()
                .productId(productId)
                .variantId(variantId)
                .sku("ROLEX-SUB-41")
                .sellerId(sellerId)
                .productName("Rolex Submariner 41mm")
                .variantName("Oystersteel")
                .imageUrl("https://cdn.nexus.com/rolex.jpg")
                .status("ACTIVE")
                .variantStatus("ACTIVE")
                .isAuctionEnabled(true)
                .stockQuantity(10)
                .eligible(true)
                .build();

        when(skuOwnershipService.verifyOwnership(eq("ROLEX-SUB-41"), eq(sellerId)))
                .thenReturn(response);

        mockMvc.perform(get("/api/v1/internal/catalog/skus/ROLEX-SUB-41/ownership")
                        .header("X-Internal-Token", validToken)
                        .param("sellerId", sellerId.toString()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.productId").value(productId.toString()))
                .andExpect(jsonPath("$.data.variantId").value(variantId.toString()))
                .andExpect(jsonPath("$.data.sku").value("ROLEX-SUB-41"))
                .andExpect(jsonPath("$.data.sellerId").value(sellerId.toString()))
                .andExpect(jsonPath("$.data.productName").value("Rolex Submariner 41mm"))
                .andExpect(jsonPath("$.data.imageUrl").value("https://cdn.nexus.com/rolex.jpg"))
                .andExpect(jsonPath("$.data.eligible").value(true));
    }

    @Test
    @DisplayName("GET /api/v1/internal/catalog/skus/{id}/ownership with invalid UUID sellerId returns 400")
    void testInvalidUuidSellerId_Returns400() throws Exception {
        mockMvc.perform(get("/api/v1/internal/catalog/skus/ROLEX-SUB-41/ownership")
                        .header("X-Internal-Token", validToken)
                        .param("sellerId", "not-a-valid-uuid"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.success").value(false));
    }

    @Test
    @DisplayName("GET /api/v1/internal/catalog/skus/{id}/ownership when seller does not own product returns 403")
    void testSellerNotOwner_Returns403() throws Exception {
        UUID sellerId = UUID.randomUUID();

        when(skuOwnershipService.verifyOwnership(eq("ROLEX-SUB-41"), eq(sellerId)))
                .thenThrow(new BusinessException(CatalogErrorCode.UNAUTHORIZED_PRODUCT_ACCESS, "Seller does not own this product/SKU"));

        mockMvc.perform(get("/api/v1/internal/catalog/skus/ROLEX-SUB-41/ownership")
                        .header("X-Internal-Token", validToken)
                        .param("sellerId", sellerId.toString()))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.error.code").value("CAT_UNAUTHORIZED_ACCESS"));
    }

    @Test
    @DisplayName("GET /api/v1/internal/catalog/skus/{id}/ownership when SKU not found returns 404")
    void testSkuNotFound_Returns404() throws Exception {
        UUID sellerId = UUID.randomUUID();

        when(skuOwnershipService.verifyOwnership(eq("NON-EXISTENT"), eq(sellerId)))
                .thenThrow(new BusinessException(CatalogErrorCode.VARIANT_NOT_FOUND, "Product variant not found"));

        mockMvc.perform(get("/api/v1/internal/catalog/skus/NON-EXISTENT/ownership")
                        .header("X-Internal-Token", validToken)
                        .param("sellerId", sellerId.toString()))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.error.code").value("CAT_VARIANT_NOT_FOUND"));
    }

    @Test
    @DisplayName("GET /api/v1/internal/catalog/skus/{id}/ownership when SKU ineligible returns 200 with eligible=false")
    void testIneligibleSku_Returns200WithEligibleFalse() throws Exception {
        UUID sellerId = UUID.randomUUID();
        UUID productId = UUID.randomUUID();
        UUID variantId = UUID.randomUUID();

        SkuOwnershipResponse response = SkuOwnershipResponse.builder()
                .productId(productId)
                .variantId(variantId)
                .sku("ROLEX-SUB-41")
                .sellerId(sellerId)
                .productName("Rolex Submariner 41mm")
                .status("DRAFT")
                .variantStatus("ACTIVE")
                .eligible(false)
                .ineligibleReason("Sản phẩm chưa ở trạng thái ACTIVE (hiện tại: DRAFT)")
                .build();

        when(skuOwnershipService.verifyOwnership(eq("ROLEX-SUB-41"), eq(sellerId)))
                .thenReturn(response);

        mockMvc.perform(get("/api/v1/internal/catalog/skus/ROLEX-SUB-41/ownership")
                        .header("X-Internal-Token", validToken)
                        .param("sellerId", sellerId.toString()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.eligible").value(false))
                .andExpect(jsonPath("$.data.ineligibleReason").value("Sản phẩm chưa ở trạng thái ACTIVE (hiện tại: DRAFT)"));
    }

    @Test
    @DisplayName("productionStartup: prod/staging profile with DEFAULT_TOKEN throws IllegalStateException")
    void testProductionStartup_FailsWithDefaultToken() {
        for (String restrictedProfile : new String[]{"prod", "production", "staging"}) {
            MockEnvironment env = new MockEnvironment();
            env.setActiveProfiles(restrictedProfile);

            IllegalStateException ex = assertThrows(IllegalStateException.class, () ->
                    new InternalCatalogController(skuOwnershipService, InternalCatalogController.DEFAULT_TOKEN, env)
            );
            assertTrue(ex.getMessage().contains("fail-closed startup"));
        }
    }

    @Test
    @DisplayName("productionStartup: prod/staging profile with blank token throws IllegalStateException")
    void testProductionStartup_FailsWithBlankToken() {
        MockEnvironment env = new MockEnvironment();
        env.setActiveProfiles("production");

        IllegalStateException ex = assertThrows(IllegalStateException.class, () ->
                new InternalCatalogController(skuOwnershipService, "   ", env)
        );
        assertTrue(ex.getMessage().contains("fail-closed startup"));
    }

    @Test
    @DisplayName("productionStartup: prod/staging profile with custom token succeeds")
    void testProductionStartup_SucceedsWithCustomToken() {
        for (String restrictedProfile : new String[]{"prod", "production", "staging"}) {
            MockEnvironment env = new MockEnvironment();
            env.setActiveProfiles(restrictedProfile);

            assertDoesNotThrow(() ->
                    new InternalCatalogController(skuOwnershipService, "secure-production-internal-token-999", env)
            );
        }
    }

    @Test
    @DisplayName("nonProductionStartup: dev/test/local profiles succeed with DEFAULT_TOKEN")
    void testNonProductionStartup_SucceedsWithDefaultToken() {
        for (String devProfile : new String[]{"dev", "test", "local"}) {
            MockEnvironment env = new MockEnvironment();
            env.setActiveProfiles(devProfile);

            assertDoesNotThrow(() ->
                    new InternalCatalogController(skuOwnershipService, InternalCatalogController.DEFAULT_TOKEN, env)
            );
        }
    }

    @Test
    @DisplayName("PATCH /api/v1/internal/catalog/skus/{skuId}/stock updates stock successfully")
    void testUpdateSkuStock_Success() throws Exception {
        UUID skuId = UUID.randomUUID();

        mockMvc.perform(patch("/api/v1/internal/catalog/skus/" + skuId + "/stock")
                        .header("X-Internal-Token", validToken)
                        .param("stockQuantity", "25"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true));

        verify(skuOwnershipService).updateSkuStock(eq(skuId), eq(25));
    }

    @Test
    @DisplayName("PATCH /api/v1/internal/catalog/skus/{skuId}/stock-delta adjusts stock successfully")
    void testAdjustSkuStock_Success() throws Exception {
        UUID skuId = UUID.randomUUID();

        mockMvc.perform(patch("/api/v1/internal/catalog/skus/" + skuId + "/stock-delta")
                        .header("X-Internal-Token", validToken)
                        .param("delta", "-3"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true));

        verify(skuOwnershipService).adjustSkuStock(eq(skuId), eq(-3));
    }

    @Test
    @DisplayName("PATCH /api/v1/internal/catalog/skus/{skuId}/stock without token returns 401")
    void testUpdateSkuStock_Unauthorized() throws Exception {
        UUID skuId = UUID.randomUUID();

        mockMvc.perform(patch("/api/v1/internal/catalog/skus/" + skuId + "/stock")
                        .param("stockQuantity", "25"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    @DisplayName("GET /api/v1/internal/catalog/skus/batch without X-Internal-Token returns 401")
    void testBatchSnapshots_MissingToken_Returns401() throws Exception {
        UUID skuId = UUID.randomUUID();
        mockMvc.perform(get("/api/v1/internal/catalog/skus/batch")
                        .param("skuIds", skuId.toString()))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.error.code").value("CAT_INVALID_INTERNAL_TOKEN"));
    }

    @Test
    @DisplayName("GET /api/v1/internal/catalog/skus/batch with valid token returns 200 and snapshot list")
    void testBatchSnapshots_ValidToken_Returns200() throws Exception {
        UUID skuId = UUID.randomUUID();
        UUID productId = UUID.randomUUID();
        UUID sellerId = UUID.randomUUID();

        SkuOwnershipResponse item = SkuOwnershipResponse.builder()
                .productId(productId)
                .variantId(skuId)
                .sku("ROLEX-DAYTONA-01")
                .sellerId(sellerId)
                .productName("Rolex Daytona")
                .variantName("Steel")
                .imageUrl("https://cdn.nexus.com/daytona.jpg")
                .status("ACTIVE")
                .variantStatus("ACTIVE")
                .build();

        when(skuOwnershipService.getSkuSnapshotsBatch(any())).thenReturn(java.util.List.of(item));

        mockMvc.perform(get("/api/v1/internal/catalog/skus/batch")
                        .header("X-Internal-Token", validToken)
                        .param("skuIds", skuId.toString()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data[0].variantId").value(skuId.toString()))
                .andExpect(jsonPath("$.data[0].sku").value("ROLEX-DAYTONA-01"))
                .andExpect(jsonPath("$.data[0].productName").value("Rolex Daytona"))
                .andExpect(jsonPath("$.data[0].imageUrl").value("https://cdn.nexus.com/daytona.jpg"));
    }

    @Test
    @DisplayName("GET /api/v1/internal/catalog/products/categories without token returns 401")
    void testBatchCategories_MissingToken_Returns401() throws Exception {
        UUID productId = UUID.randomUUID();
        mockMvc.perform(get("/api/v1/internal/catalog/products/categories")
                        .param("productIds", productId.toString()))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.error.code").value("CAT_INVALID_INTERNAL_TOKEN"));
    }

    @Test
    @DisplayName("GET /api/v1/internal/catalog/products/categories with valid token returns resolved category list")
    void testBatchCategories_ValidToken_Returns200() throws Exception {
        UUID productId = UUID.randomUUID();
        UUID categoryId = UUID.randomUUID();

        when(skuOwnershipService.getProductCategoriesBatch(any()))
                .thenReturn(java.util.List.of(
                        new ProductCategorySnapshotResponse(productId, categoryId, "Điện tử")
                ));

        mockMvc.perform(get("/api/v1/internal/catalog/products/categories")
                        .header("X-Internal-Token", validToken)
                        .param("productIds", productId.toString()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data[0].productId").value(productId.toString()))
                .andExpect(jsonPath("$.data[0].categoryId").value(categoryId.toString()))
                .andExpect(jsonPath("$.data[0].categoryName").value("Điện tử"));
    }
}

