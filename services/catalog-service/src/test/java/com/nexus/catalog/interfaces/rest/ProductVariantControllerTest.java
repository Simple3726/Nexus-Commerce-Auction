package com.nexus.catalog.interfaces.rest;

import com.nexus.catalog.application.dto.response.ProductVariantResponse;
import com.nexus.catalog.application.dto.response.VariantAttributeResponse;
import com.nexus.catalog.application.service.ProductVariantService;
import com.nexus.catalog.infrastructure.config.SecurityConfig;
import com.nexus.catalog.infrastructure.exception.CatalogErrorCode;
import com.nexus.common.api.GlobalExceptionHandler;
import com.nexus.common.exception.BusinessException;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.test.web.servlet.MockMvc;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(ProductVariantController.class)
@Import({SecurityConfig.class, GlobalExceptionHandler.class})
class ProductVariantControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @MockBean
    private ProductVariantService productVariantService;

    @MockBean
    private JwtDecoder jwtDecoder;

    @Test
    void sellerCanAddVariantToOwnedProduct() throws Exception {
        UUID sellerId = UUID.randomUUID();
        UUID productId = UUID.randomUUID();
        UUID variantId = UUID.randomUUID();
        UUID attributeId = UUID.fromString("a3333333-4444-5555-6666-777777777777");
        when(jwtDecoder.decode("seller-token")).thenReturn(jwt(sellerId, "SELLER"));
        when(productVariantService.addVariant(eq(productId), eq(sellerId), eq(false), any()))
                .thenReturn(new ProductVariantResponse(
                        variantId,
                        productId,
                        "NX-SONY-BLU-003",
                        "Mau Xanh Midnight",
                        new BigDecimal("8200000"),
                        "ACTIVE",
                        10,
                        List.of(new VariantAttributeResponse(attributeId, "Midnight Blue")),
                        Instant.parse("2026-10-29T10:05:00Z"),
                        Instant.parse("2026-10-29T10:05:00Z")
                ));

        mockMvc.perform(post("/api/v1/products/{productId}/variants", productId)
                        .header("Authorization", "Bearer seller-token")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "sku": "NX-SONY-BLU-003",
                                  "variantName": "Mau Xanh Midnight",
                                  "price": 8200000,
                                  "status": "ACTIVE",
                                  "initialStock": 10,
                                  "attributes": [
                                    {"attributeId": "a3333333-4444-5555-6666-777777777777", "value": "Midnight Blue"}
                                  ]
                                }
                                """))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.message").value("Variant created successfully"))
                .andExpect(jsonPath("$.data.id").value(variantId.toString()))
                .andExpect(jsonPath("$.data.sku").value("NX-SONY-BLU-003"))
                .andExpect(jsonPath("$.data.initialStock").value(10));
    }

    @Test
    void duplicateSkuReturns409Conflict() throws Exception {
        UUID sellerId = UUID.randomUUID();
        UUID productId = UUID.randomUUID();
        when(jwtDecoder.decode("seller-token")).thenReturn(jwt(sellerId, "SELLER"));
        when(productVariantService.addVariant(eq(productId), eq(sellerId), eq(false), any()))
                .thenThrow(new BusinessException(
                        CatalogErrorCode.VARIANT_SKU_DUPLICATE,
                        "SKU 'NX-SONY-BLK-001' already exists in the system"
                ));

        mockMvc.perform(post("/api/v1/products/{productId}/variants", productId)
                        .header("Authorization", "Bearer seller-token")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "sku": "NX-SONY-BLK-001",
                                  "variantName": "Mau Den",
                                  "price": 7500000
                                }
                                """))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.error.code").value("CAT_VARIANT_SKU_DUPLICATE"))
                .andExpect(jsonPath("$.error.message").value("SKU 'NX-SONY-BLK-001' already exists in the system"));
    }

    @Test
    void invalidVariantPayloadReturns400CommonValidation() throws Exception {
        UUID sellerId = UUID.randomUUID();
        UUID productId = UUID.randomUUID();
        when(jwtDecoder.decode("seller-token")).thenReturn(jwt(sellerId, "SELLER"));

        mockMvc.perform(post("/api/v1/products/{productId}/variants", productId)
                        .header("Authorization", "Bearer seller-token")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "sku": "",
                                  "variantName": "",
                                  "price": -100
                                }
                                """))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.error.code").value("COMMON_VALIDATION"));
    }

    @Test
    void nonOwnerSellerGets403Forbidden() throws Exception {
        UUID sellerId = UUID.randomUUID();
        UUID productId = UUID.randomUUID();
        when(jwtDecoder.decode("seller-token")).thenReturn(jwt(sellerId, "SELLER"));
        doThrow(new BusinessException(CatalogErrorCode.UNAUTHORIZED_PRODUCT_ACCESS))
                .when(productVariantService).addVariant(eq(productId), eq(sellerId), eq(false), any());

        mockMvc.perform(post("/api/v1/products/{productId}/variants", productId)
                        .header("Authorization", "Bearer seller-token")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "sku": "NX-SONY-BLU-003",
                                  "variantName": "Mau Xanh",
                                  "price": 8200000
                                }
                                """))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.error.code").value("CAT_UNAUTHORIZED_ACCESS"));
    }

    @Test
    void guestCanListActiveVariants() throws Exception {
        UUID productId = UUID.randomUUID();
        when(productVariantService.getVariantsByProductId(productId, null, null, false))
                .thenReturn(List.of());

        mockMvc.perform(get("/api/v1/products/{productId}/variants", productId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true));
    }

    @Test
    void sellerCanDeleteOwnVariant() throws Exception {
        UUID sellerId = UUID.randomUUID();
        UUID productId = UUID.randomUUID();
        UUID variantId = UUID.randomUUID();
        when(jwtDecoder.decode("seller-token")).thenReturn(jwt(sellerId, "SELLER"));

        mockMvc.perform(delete("/api/v1/products/{productId}/variants/{variantId}", productId, variantId)
                        .header("Authorization", "Bearer seller-token"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.message").value("Variant deleted successfully"));

        verify(productVariantService).deleteVariant(productId, variantId, sellerId, false);
    }

    private Jwt jwt(UUID userId, String role) {
        Instant now = Instant.now();
        return Jwt.withTokenValue("test-token")
                .header("alg", "RS256")
                .subject(userId.toString())
                .issuedAt(now)
                .expiresAt(now.plusSeconds(60))
                .claim("role", role)
                .build();
    }
}

