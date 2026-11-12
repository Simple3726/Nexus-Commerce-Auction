package com.nexus.catalog.interfaces.rest;

import com.nexus.catalog.application.dto.response.ProductListData;
import com.nexus.catalog.application.dto.response.ProductListEnvelope;
import com.nexus.catalog.application.dto.response.ProductResponse;
import com.nexus.catalog.application.dto.response.ProductSellerResponse;
import com.nexus.catalog.application.dto.response.PaginationResponse;
import com.nexus.catalog.application.dto.response.PublicProductDetailResponse;
import com.nexus.catalog.application.port.SellerVerificationService;
import com.nexus.catalog.application.service.ProductService;
import com.nexus.catalog.domain.model.ProductCondition;
import com.nexus.catalog.domain.model.ProductStatus;
import com.nexus.catalog.infrastructure.config.SecurityConfig;
import com.nexus.common.api.GlobalExceptionHandler;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.BadJwtException;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.test.web.servlet.MockMvc;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.Collections;
import java.util.UUID;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(ProductController.class)
@Import({SecurityConfig.class, GlobalExceptionHandler.class})
class ProductControllerSecurityTest {

    @Autowired
    private MockMvc mockMvc;

    @MockBean
    private ProductService productService;

    @MockBean
    private SellerVerificationService sellerVerificationService;

    @MockBean
    private com.nexus.catalog.application.service.SearchService searchService;

    @MockBean
    private JwtDecoder jwtDecoder;

    @Test
    void guestCanReadProductListing() throws Exception {
        when(productService.getProductCards(1, 20, "newest")).thenReturn(ProductListEnvelope.of(
                new ProductListData(Collections.emptyList(), new PaginationResponse(1, 20, 0, 0))));

        mockMvc.perform(get("/api/v1/products"))
                .andExpect(status().isOk());
    }

    @Test
    void guestCanReadProductDetail() throws Exception {
        UUID productId = UUID.randomUUID();
        when(productService.getProductById(productId)).thenReturn(publicProductDetailResponse(productId));

        mockMvc.perform(get("/api/v1/products/{id}", productId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.id").value(productId.toString()))
                .andExpect(jsonPath("$.data.categoryId").doesNotExist())
                .andExpect(jsonPath("$.data.categoryIds").doesNotExist());
    }

    @Test
    void guestCanReadProductSellerInfo() throws Exception {
        UUID productId = UUID.randomUUID();
        UUID sellerId = UUID.randomUUID();
        UUID storeId = UUID.randomUUID();

        ProductSellerResponse response = new ProductSellerResponse(
                new ProductSellerResponse.SellerSummary(sellerId, "Khánh Văn", "https://example.com/avatar.jpg"),
                new ProductSellerResponse.StoreSummary(storeId, "Khánh Văn Store", 12L,
                        new ProductSellerResponse.RatingSummary(4.8, 120L), null, null)
        );
        when(productService.getProductSellerInfo(productId)).thenReturn(response);

        mockMvc.perform(get("/api/v1/products/{productId}/seller", productId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.message").value("Get seller information successfully"))
                .andExpect(jsonPath("$.data.seller.id").value(sellerId.toString()))
                .andExpect(jsonPath("$.data.seller.name").value("Khánh Văn"))
                .andExpect(jsonPath("$.data.seller.avatar").value("https://example.com/avatar.jpg"))
                .andExpect(jsonPath("$.data.store.id").value(storeId.toString()))
                .andExpect(jsonPath("$.data.store.name").value("Khánh Văn Store"))
                .andExpect(jsonPath("$.data.store.totalProducts").value(12))
                .andExpect(jsonPath("$.data.store.rating.averageRating").value(4.8))
                .andExpect(jsonPath("$.data.store.rating.totalReviews").value(120));
    }

    @Test
    void authenticatedUserCanReadProductSellerInfo() throws Exception {
        UUID productId = UUID.randomUUID();
        UUID currentUserId = UUID.randomUUID();
        UUID sellerId = UUID.randomUUID();
        UUID storeId = UUID.randomUUID();

        when(jwtDecoder.decode("buyer-token")).thenReturn(jwt(currentUserId, "BUYER"));

        ProductSellerResponse response = new ProductSellerResponse(
                new ProductSellerResponse.SellerSummary(sellerId, "Khánh Văn", null),
                new ProductSellerResponse.StoreSummary(storeId, "Khánh Văn Store", 1L,
                        new ProductSellerResponse.RatingSummary(5.0, 1L), null, null)
        );
        when(productService.getProductSellerInfo(productId, currentUserId, false)).thenReturn(response);

        mockMvc.perform(get("/api/v1/products/{productId}/seller", productId)
                        .header("Authorization", "Bearer buyer-token"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.message").value("Get seller information successfully"))
                .andExpect(jsonPath("$.data.seller.id").value(sellerId.toString()));
    }

    @Test
    void guestCannotModifyProducts() throws Exception {
        UUID productId = UUID.randomUUID();

        mockMvc.perform(post("/api/v1/products").contentType(MediaType.APPLICATION_JSON).content("{}"))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(patch("/api/v1/products/{id}", productId)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(delete("/api/v1/products/{id}", productId))
                .andExpect(status().isUnauthorized());

        verify(productService, org.mockito.Mockito.never()).createProduct(any(UUID.class), any(UUID.class), any());
        verify(productService, org.mockito.Mockito.never()).updateProduct(eq(productId), any(UUID.class), org.mockito.ArgumentMatchers.anyBoolean(), any());
        verify(productService, org.mockito.Mockito.never()).deleteProduct(eq(productId), any(UUID.class), org.mockito.ArgumentMatchers.anyBoolean());
    }

    @Test
    void guestCannotAccessOtherApi() throws Exception {
        mockMvc.perform(get("/api/v1/other"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void sellerCannotCreateProductForAnotherSellerNamedInTheBody() throws Exception {
        UUID jwtSellerId = UUID.randomUUID();
        UUID clientSuppliedSellerId = UUID.randomUUID();
        UUID categoryId = UUID.randomUUID();
        when(jwtDecoder.decode("seller-token")).thenReturn(jwt(jwtSellerId, "SELLER"));
        mockMvc.perform(post("/api/v1/products")
                        .header("Authorization", "Bearer seller-token")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"categoryId":"%s","sellerId":"%s","name":"JWT-owned product",
                                 "condition":"NEW","displayPrice":100000,"currency":"VND","isAuctionEnabled":false}
                                """.formatted(categoryId, clientSuppliedSellerId)))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.error.code").value("CAT_UNAUTHORIZED_ACCESS"));

        verify(productService, org.mockito.Mockito.never()).createProduct(any(UUID.class), any(UUID.class), any());
    }

    @Test
    void sellerCreatesProductForJwtSubject() throws Exception {
        UUID sellerId = UUID.randomUUID();
        UUID categoryId = UUID.randomUUID();
        when(jwtDecoder.decode("seller-token")).thenReturn(jwt(sellerId, "SELLER"));
        when(productService.createProduct(eq(sellerId), eq(sellerId), any())).thenReturn(productResponse(UUID.randomUUID()));

        mockMvc.perform(post("/api/v1/products")
                        .header("Authorization", "Bearer seller-token")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(createProductBody(categoryId, sellerId)))
                .andExpect(status().isCreated());

        verify(productService).createProduct(eq(sellerId), eq(sellerId), any());
        verify(sellerVerificationService, org.mockito.Mockito.never()).requireActiveSeller(any(UUID.class), any());
    }

    @Test
    void adminCreatesProductsForEachVerifiedTargetSeller() throws Exception {
        UUID adminId = UUID.randomUUID();
        UUID sellerAId = UUID.randomUUID();
        UUID sellerBId = UUID.randomUUID();
        UUID categoryId = UUID.randomUUID();
        when(jwtDecoder.decode("admin-token")).thenReturn(jwt(adminId, "ADMIN"));
        when(productService.createProduct(eq(adminId), eq(sellerAId), any())).thenReturn(productResponse(UUID.randomUUID()));
        when(productService.createProduct(eq(adminId), eq(sellerBId), any())).thenReturn(productResponse(UUID.randomUUID()));

        mockMvc.perform(post("/api/v1/products")
                        .header("Authorization", "Bearer admin-token")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(createProductBody(categoryId, sellerAId)))
                .andExpect(status().isCreated());
        mockMvc.perform(post("/api/v1/products")
                        .header("Authorization", "Bearer admin-token")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(createProductBody(categoryId, sellerBId)))
                .andExpect(status().isCreated());

        verify(sellerVerificationService).requireActiveSeller(sellerAId, "test-token");
        verify(sellerVerificationService).requireActiveSeller(sellerBId, "test-token");
        verify(productService).createProduct(eq(adminId), eq(sellerAId), any());
        verify(productService).createProduct(eq(adminId), eq(sellerBId), any());
    }

    @Test
    void adminCannotCreateProductForRejectedTargetSeller() throws Exception {
        UUID adminId = UUID.randomUUID();
        UUID targetUserId = UUID.randomUUID();
        UUID categoryId = UUID.randomUUID();
        when(jwtDecoder.decode("admin-token")).thenReturn(jwt(adminId, "ADMIN"));
        doThrow(new com.nexus.common.exception.BusinessException(
                com.nexus.catalog.infrastructure.exception.CatalogErrorCode.TARGET_SELLER_INVALID))
                .when(sellerVerificationService).requireActiveSeller(targetUserId, "test-token");

        mockMvc.perform(post("/api/v1/products")
                        .header("Authorization", "Bearer admin-token")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(createProductBody(categoryId, targetUserId)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.code").value("CAT_TARGET_SELLER_INVALID"));

        verify(productService, org.mockito.Mockito.never()).createProduct(any(UUID.class), any(UUID.class), any());
    }

    @Test
    void buyerJwtCannotModifyProducts() throws Exception {
        UUID buyerId = UUID.randomUUID();
        UUID categoryId = UUID.randomUUID();
        when(jwtDecoder.decode("buyer-token")).thenReturn(jwt(buyerId, "BUYER"));

        mockMvc.perform(post("/api/v1/products")
                        .header("Authorization", "Bearer buyer-token")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"categoryId":"%s","sellerId":"%s","name":"Buyer product",
                                 "condition":"NEW","displayPrice":100000,"currency":"VND","isAuctionEnabled":false}
                                """.formatted(categoryId, buyerId)))
                .andExpect(status().isForbidden());

        verify(productService, org.mockito.Mockito.never()).createProduct(any(UUID.class), any(UUID.class), any());
    }

    @Test
    void invalidBearerTokenIsRejectedBeforeTheController() throws Exception {
        when(jwtDecoder.decode("invalid-token")).thenThrow(new BadJwtException("invalid signature"));

        mockMvc.perform(post("/api/v1/products")
                        .header("Authorization", "Bearer invalid-token")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isUnauthorized());

        verify(productService, org.mockito.Mockito.never()).createProduct(any(UUID.class), any(UUID.class), any());
    }

    @Test
    void expiredBearerTokenIsRejectedBeforeTheController() throws Exception {
        when(jwtDecoder.decode("expired-token")).thenThrow(new BadJwtException("Jwt expired"));

        mockMvc.perform(post("/api/v1/products")
                        .header("Authorization", "Bearer expired-token")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isUnauthorized());

        verify(productService, org.mockito.Mockito.never()).createProduct(any(UUID.class), any(UUID.class), any());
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

    private String createProductBody(UUID categoryId, UUID sellerId) {
        return """
                {"categoryId":"%s","sellerId":"%s","name":"Product",
                 "condition":"NEW","displayPrice":100000,"currency":"VND","isAuctionEnabled":false}
                """.formatted(categoryId, sellerId);
    }

    private ProductResponse productResponse(UUID productId) {
        return new ProductResponse(
                productId,
                UUID.randomUUID(),
                UUID.randomUUID(),
                "Product name",
                "Description",
                ProductCondition.NEW,
                new BigDecimal("125000"),
                "VND",
                false,
                ProductStatus.ACTIVE,
                0L,
                null,
                null
        );
    }

    private PublicProductDetailResponse publicProductDetailResponse(UUID productId) {
        return new PublicProductDetailResponse(
                productId,
                UUID.randomUUID(),
                "Product name",
                "Description",
                ProductCondition.NEW,
                new BigDecimal("125000"),
                "VND",
                false,
                ProductStatus.ACTIVE,
                0L,
                null,
                null
        );
    }
}
