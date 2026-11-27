package com.nexus.catalog.interfaces.rest;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.nexus.catalog.application.dto.request.SearchProductQuery;
import com.nexus.catalog.application.dto.response.AutocompleteResponse;
import com.nexus.catalog.application.dto.response.CategoryBriefResponse;
import com.nexus.catalog.application.dto.response.CategoryProductResponse;
import com.nexus.catalog.application.dto.response.PaginationResponse;
import com.nexus.catalog.application.dto.response.ProductCardResponse;
import com.nexus.catalog.application.dto.response.ProductListData;
import com.nexus.catalog.application.dto.response.ProductListEnvelope;
import com.nexus.catalog.application.dto.response.StoreCategoryMappingResponse;
import com.nexus.catalog.application.port.SellerVerificationService;
import com.nexus.catalog.application.security.CategoryManagementActor;
import com.nexus.catalog.application.service.CategoryManagementService;
import com.nexus.catalog.application.service.CategoryNavigationService;
import com.nexus.catalog.application.service.ProductService;
import com.nexus.catalog.application.service.SearchService;
import com.nexus.catalog.domain.model.CatalogActorRole;
import com.nexus.catalog.domain.model.ProductCondition;
import com.nexus.catalog.domain.model.ProductStatus;
import com.nexus.catalog.domain.model.StoreCategoryGlobalMappingStatus;
import com.nexus.catalog.infrastructure.config.SecurityConfig;
import com.nexus.catalog.interfaces.rest.dto.AdminCategoryMappingResponse;
import com.nexus.common.api.GlobalExceptionHandler;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.context.annotation.Import;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.MediaType;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.test.web.servlet.MockMvc;

@WebMvcTest(controllers = {
        ProductController.class,
        SearchController.class,
        CategoryController.class,
        CategoryMappingReviewController.class
})
@Import({SecurityConfig.class, GlobalExceptionHandler.class})
class CatalogApiContractAndReviewQueueControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @MockBean
    private ProductService productService;

    @MockBean
    private SellerVerificationService sellerVerificationService;

    @MockBean
    private SearchService searchService;

    @MockBean
    private CategoryNavigationService categoryNavigationService;

    @MockBean
    private CategoryManagementService categoryManagementService;

    @MockBean
    private CategoryManagementActorResolver actorResolver;

    @MockBean
    private JwtDecoder jwtDecoder;

    // -------------------------------------------------------------------------
    // Group A — GET /api/v1/products filtering & validation
    // -------------------------------------------------------------------------

    @Test
    void listProductsDelegatesFilteredQueryToSearchService() throws Exception {
        UUID categoryId = UUID.randomUUID();
        ProductListEnvelope emptyEnvelope = ProductListEnvelope.of(
                new ProductListData(List.of(), new PaginationResponse(1, 20, 0L, 0))
        );
        when(searchService.searchProducts(any(SearchProductQuery.class))).thenReturn(emptyEnvelope);

        mockMvc.perform(get("/api/v1/products")
                        .param("q", "xyznonexistent12345")
                        .param("categoryId", categoryId.toString())
                        .param("minPrice", "999999999")
                        .param("maxPrice", "1000000000")
                        .param("condition", "NEW")
                        .param("isAuction", "true")
                        .param("brand", "Seiko")
                        .param("sort", "price_asc")
                        .param("page", "1")
                        .param("limit", "20"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.items").isEmpty())
                .andExpect(jsonPath("$.data.pagination.total").value(0));

        ArgumentCaptor<SearchProductQuery> captor = ArgumentCaptor.forClass(SearchProductQuery.class);
        verify(searchService).searchProducts(captor.capture());
        verify(productService, never()).getProductCards(any(), any(), any());

        SearchProductQuery captured = captor.getValue();
        assertThat(captured.q()).isEqualTo("xyznonexistent12345");
        assertThat(captured.categoryId()).isEqualTo(categoryId);
        assertThat(captured.minPrice()).isEqualByComparingTo("999999999");
        assertThat(captured.maxPrice()).isEqualByComparingTo("1000000000");
        assertThat(captured.condition()).isEqualTo(ProductCondition.NEW);
        assertThat(captured.isAuction()).isTrue();
        assertThat(captured.brand()).isEqualTo("Seiko");
        assertThat(captured.sort()).isEqualTo("price_asc");
    }

    @Test
    void listProductsRejectsInvalidPriceRangeAndNegativePrices() throws Exception {
        mockMvc.perform(get("/api/v1/products")
                        .param("minPrice", "500000")
                        .param("maxPrice", "100000"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.error.code").value("INVALID_REQUEST"));

        mockMvc.perform(get("/api/v1/products")
                        .param("minPrice", "-1"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.error.code").value("INVALID_REQUEST"));

        mockMvc.perform(get("/api/v1/products")
                        .param("categoryId", "not-a-uuid"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.success").value(false));

        mockMvc.perform(get("/api/v1/products")
                        .param("q", "a".repeat(201)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.error.code").value("INVALID_REQUEST"));
    }

    // -------------------------------------------------------------------------
    // Group B — JSON Contract Consistency across /products, /search, /autocomplete, /categories/{id}/products
    // -------------------------------------------------------------------------

    @Test
    void publicCatalogEndpointsEmitConsistentCanonicalCamelCaseFieldsAndBackwardCompatibleAliases() throws Exception {
        UUID productId = UUID.randomUUID();
        UUID sellerId = UUID.randomUUID();
        UUID variantId = UUID.randomUUID();
        UUID categoryId = UUID.randomUUID();

        ProductCardResponse card = new ProductCardResponse(
                productId,
                "Đồng hồ Seiko 5 Automatic",
                "Classic automatic watch",
                new BigDecimal("3500000"),
                "VND",
                ProductCondition.LIKE_NEW,
                ProductStatus.ACTIVE,
                true,
                "https://cdn.example.com/seiko.jpg",
                new CategoryBriefResponse(categoryId, "Watches"),
                sellerId,
                1,
                variantId,
                new BigDecimal("4000000"),
                4.8,
                12,
                null,
                null
        );
        ProductListEnvelope envelope = ProductListEnvelope.of(
                new ProductListData(List.of(card), new PaginationResponse(1, 20, 1L, 1))
        );
        when(productService.getProductCards(1, 20, "newest")).thenReturn(envelope);
        when(searchService.searchProducts(any(SearchProductQuery.class))).thenReturn(envelope);
        when(searchService.autocomplete("dong")).thenReturn(new AutocompleteResponse(
                List.of("Đồng hồ Seiko 5 Automatic"),
                List.of(new AutocompleteResponse.AutocompleteProductResponse(
                        productId,
                        "Đồng hồ Seiko 5 Automatic",
                        "https://cdn.example.com/seiko.jpg",
                        new BigDecimal("3500000"),
                        "VND",
                        true
                ))
        ));
        when(categoryNavigationService.getPublicProductsByCategory(any(), any(), eq(categoryId), any(), any()))
                .thenReturn(new PageImpl<>(
                        List.of(new CategoryProductResponse(
                                productId,
                                sellerId,
                                "Đồng hồ Seiko 5 Automatic",
                                "Classic automatic watch",
                                ProductCondition.LIKE_NEW,
                                new BigDecimal("3500000"),
                                "VND",
                                true,
                                Instant.now()
                        )),
                        PageRequest.of(0, 20),
                        1
                ));

        // 1. GET /api/v1/products emits canonical camelCase AND legacy snake_case aliases
        mockMvc.perform(get("/api/v1/products"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.items[0].displayPrice").value(3500000))
                .andExpect(jsonPath("$.data.items[0].isAuctionEnabled").value(true))
                .andExpect(jsonPath("$.data.items[0].sellerId").value(sellerId.toString()))
                .andExpect(jsonPath("$.data.items[0].variantCount").value(1))
                .andExpect(jsonPath("$.data.items[0].defaultVariantId").value(variantId.toString()))
                .andExpect(jsonPath("$.data.items[0].originalPrice").value(4000000))
                .andExpect(jsonPath("$.data.items[0].reviewCount").value(12))
                .andExpect(jsonPath("$.data.items[0].display_price").value(3500000))
                .andExpect(jsonPath("$.data.items[0].is_auction_enabled").value(true))
                .andExpect(jsonPath("$.data.items[0].seller_id").value(sellerId.toString()));

        // 2. GET /api/v1/search emits identical canonical camelCase AND legacy snake_case aliases
        mockMvc.perform(get("/api/v1/search").param("q", "seiko"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.items[0].displayPrice").value(3500000))
                .andExpect(jsonPath("$.data.items[0].isAuctionEnabled").value(true))
                .andExpect(jsonPath("$.data.items[0].sellerId").value(sellerId.toString()))
                .andExpect(jsonPath("$.data.items[0].display_price").value(3500000))
                .andExpect(jsonPath("$.data.items[0].is_auction_enabled").value(true));

        // 3. GET /api/v1/search/autocomplete emits canonical camelCase
        mockMvc.perform(get("/api/v1/search/autocomplete").param("q", "dong"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.products[0].displayPrice").value(3500000))
                .andExpect(jsonPath("$.data.products[0].isAuctionEnabled").value(true));

        // 4. GET /api/v1/categories/{id}/products emits canonical camelCase
        mockMvc.perform(get("/api/v1/categories/{id}/products", categoryId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.items[0].displayPrice").value(3500000))
                .andExpect(jsonPath("$.data.items[0].isAuctionEnabled").value(true))
                .andExpect(jsonPath("$.data.items[0].sellerId").value(sellerId.toString()));
    }

    // -------------------------------------------------------------------------
    // Group C — GET /api/v1/category-mappings/review-queue & route safety
    // -------------------------------------------------------------------------

    @Test
    void reviewQueueRequiresAdminAuthenticationAndAuthorization() throws Exception {
        // Anonymous -> 401
        mockMvc.perform(get("/api/v1/category-mappings/review-queue"))
                .andExpect(status().isUnauthorized());

        // BUYER -> 403
        authenticate("buyer-token", UUID.randomUUID(), CatalogActorRole.BUYER);
        mockMvc.perform(get("/api/v1/category-mappings/review-queue")
                        .header("Authorization", "Bearer buyer-token"))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.error.code").value("CAT_CATEGORY_UNAUTHORIZED"));

        // SELLER -> 403
        authenticate("seller-token", UUID.randomUUID(), CatalogActorRole.SELLER);
        mockMvc.perform(get("/api/v1/category-mappings/review-queue")
                        .header("Authorization", "Bearer seller-token"))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.error.code").value("CAT_CATEGORY_UNAUTHORIZED"));
    }

    @Test
    void adminCanFetchCategoryMappingReviewQueueAndExistingRoutesRemainIntact() throws Exception {
        UUID adminId = UUID.randomUUID();
        authenticate("admin-token", adminId, CatalogActorRole.ADMIN);

        UUID requestId = UUID.randomUUID();
        UUID storeCatId = UUID.randomUUID();
        UUID globalCatId = UUID.randomUUID();
        AdminCategoryMappingResponse sample = new AdminCategoryMappingResponse(
                requestId,
                storeCatId,
                globalCatId,
                "Vintage Watches",
                null,
                "Fashion > Watches",
                2,
                "Vintage watch category",
                null,
                UUID.randomUUID(),
                null,
                StoreCategoryGlobalMappingStatus.PENDING,
                Instant.now(),
                "Initial request",
                null,
                null,
                null
        );

        when(categoryManagementService.getAdminCategoryMappings(any(), eq("PENDING"), any()))
                .thenReturn(new PageImpl<>(List.of(sample), PageRequest.of(0, 20), 1));

        // GET /review-queue returns 200 with default status=PENDING
        mockMvc.perform(get("/api/v1/category-mappings/review-queue")
                        .header("Authorization", "Bearer admin-token"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.items[0].mappingRequestId").value(requestId.toString()))
                .andExpect(jsonPath("$.data.items[0].storeCategoryId").value(storeCatId.toString()))
                .andExpect(jsonPath("$.data.items[0].status").value("PENDING"))
                .andExpect(jsonPath("$.data.pagination.page").value(1))
                .andExpect(jsonPath("$.data.pagination.limit").value(20))
                .andExpect(jsonPath("$.data.pagination.total").value(1));

        verify(categoryManagementService).getAdminCategoryMappings(any(), eq("PENDING"), eq(PageRequest.of(0, 20)));

        // Unsupported HTTP method on /review-queue still returns 405
        mockMvc.perform(delete("/api/v1/category-mappings/review-queue")
                        .header("Authorization", "Bearer admin-token"))
                .andExpect(status().isMethodNotAllowed());

        // Existing PATCH /{storeCategoryId} and POST /{storeCategoryId}/reviews still route cleanly
        StoreCategoryMappingResponse reviewResp = new StoreCategoryMappingResponse(
                storeCatId,
                globalCatId,
                StoreCategoryGlobalMappingStatus.APPROVED,
                adminId,
                Instant.now(),
                adminId,
                Instant.now(),
                "Approved",
                1L,
                requestId
        );
        when(categoryManagementService.reviewStoreCategoryMapping(any(), any())).thenReturn(reviewResp);
        when(categoryManagementService.resubmitStoreCategoryMapping(any(), any())).thenReturn(reviewResp);

        mockMvc.perform(post("/api/v1/category-mappings/{storeCategoryId}/reviews", storeCatId)
                        .header("Authorization", "Bearer admin-token")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"decision\":\"APPROVE\",\"reason\":\"Looks good\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.status").value("APPROVED"));

        mockMvc.perform(patch("/api/v1/category-mappings/{storeCategoryId}", storeCatId)
                        .header("Authorization", "Bearer admin-token")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"globalCategoryId\":\"" + globalCatId + "\",\"reason\":\"Resubmit\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true));
    }

    private void authenticate(String token, UUID userId, CatalogActorRole role) {
        Jwt jwt = Jwt.withTokenValue(token)
                .header("alg", "none")
                .subject(userId.toString())
                .claim("role", role.name())
                .build();
        when(jwtDecoder.decode(token)).thenReturn(jwt);
        when(actorResolver.resolve(jwt)).thenReturn(new CategoryManagementActor(userId, role, token));
    }
}
