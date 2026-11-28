package com.nexus.catalog.interfaces.rest;

import com.nexus.catalog.application.dto.request.SearchProductQuery;
import com.nexus.catalog.application.dto.response.*;
import com.nexus.catalog.application.service.SearchService;
import com.nexus.catalog.domain.model.ProductCondition;
import com.nexus.catalog.domain.model.ProductStatus;
import com.nexus.catalog.infrastructure.config.SecurityConfig;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.context.annotation.Import;
import org.springframework.test.web.servlet.MockMvc;

import java.math.BigDecimal;
import java.util.Collections;
import java.util.List;
import java.util.UUID;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(SearchController.class)
@Import(SecurityConfig.class)
class SearchControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @MockBean
    private SearchService searchService;

    @Test
    void guestCanSearchProductsWithDefaultParams() throws Exception {
        PaginationResponse pagination = new PaginationResponse(1, 20, 0, 0);
        ProductListData data = new ProductListData(Collections.emptyList(), pagination);
        when(searchService.searchProducts(any(SearchProductQuery.class))).thenReturn(ProductListEnvelope.of(data));

        mockMvc.perform(get("/api/v1/search"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.items").isArray())
                .andExpect(jsonPath("$.data.pagination.page").value(1));
    }

    @Test
    void guestCanSearchWithFiltersAndReceiveResults() throws Exception {
        UUID productId = UUID.randomUUID();
        UUID categoryId = UUID.randomUUID();
        ProductCardResponse card = new ProductCardResponse(
                productId,
                "Seiko Vintage 5",
                "Vintage watch in pristine condition",
                BigDecimal.valueOf(1500000),
                "VND",
                ProductCondition.LIKE_NEW,
                ProductStatus.ACTIVE,
                true,
                "http://example.com/thumb.jpg",
                new CategoryBriefResponse(categoryId, "Watches"),
                UUID.randomUUID(),
                1,
                UUID.randomUUID(),
                null,
                null,
                null,
                null,
                null
        );

        PaginationResponse pagination = new PaginationResponse(1, 10, 1, 1);
        ProductListData data = new ProductListData(List.of(card), pagination);
        when(searchService.searchProducts(any(SearchProductQuery.class))).thenReturn(ProductListEnvelope.of(data));

        mockMvc.perform(get("/api/v1/search")
                        .param("q", "seiko")
                        .param("categoryId", categoryId.toString())
                        .param("minPrice", "1000000")
                        .param("maxPrice", "2000000")
                        .param("condition", "LIKE_NEW")
                        .param("isAuction", "true")
                        .param("sort", "price_asc")
                        .param("page", "1")
                        .param("limit", "10"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.items[0].id").value(productId.toString()))
                .andExpect(jsonPath("$.data.items[0].name").value("Seiko Vintage 5"))
                .andExpect(jsonPath("$.data.items[0].is_auction_enabled").value(true));
    }

    @Test
    void guestCanGetAutocompleteSuggestions() throws Exception {
        UUID productId = UUID.randomUUID();
        AutocompleteResponse response = new AutocompleteResponse(
                List.of("seiko 5", "seiko vintage", "seiko automatic"),
                List.of(new AutocompleteResponse.AutocompleteProductResponse(
                        productId,
                        "Seiko 5 Automatic",
                        "http://example.com/seiko.jpg",
                        BigDecimal.valueOf(2500000),
                        "VND",
                        false
                ))
        );
        when(searchService.autocomplete("seiko")).thenReturn(response);

        mockMvc.perform(get("/api/v1/search/autocomplete").param("q", "seiko"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.keywords").isArray())
                .andExpect(jsonPath("$.data.keywords[0]").value("seiko 5"))
                .andExpect(jsonPath("$.data.products[0].id").value(productId.toString()))
                .andExpect(jsonPath("$.data.products[0].name").value("Seiko 5 Automatic"));
    }

    @Test
    void guestCanGetSimilarProducts() throws Exception {
        UUID productId = UUID.randomUUID();
        UUID similarId = UUID.randomUUID();
        ProductCardResponse similarCard = new ProductCardResponse(
                similarId,
                "Citizen Vintage Chrono",
                "Great watch",
                BigDecimal.valueOf(1800000),
                "VND",
                ProductCondition.LIKE_NEW,
                ProductStatus.ACTIVE,
                false,
                "http://example.com/citizen.jpg",
                null,
                UUID.randomUUID(),
                1,
                null,
                null,
                null,
                null,
                null,
                null
        );
        when(searchService.getSimilarProducts(eq(productId), eq(6))).thenReturn(List.of(similarCard));

        mockMvc.perform(get("/api/v1/search/" + productId + "/similar"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data[0].id").value(similarId.toString()))
                .andExpect(jsonPath("$.data[0].name").value("Citizen Vintage Chrono"));
    }

    @Test
    void guestCanGetCompatibleProducts() throws Exception {
        UUID productId = UUID.randomUUID();
        UUID accId = UUID.randomUUID();
        ProductCardResponse accessoryCard = new ProductCardResponse(
                accId,
                "Horween Leather Strap 20mm",
                "Handcrafted strap",
                BigDecimal.valueOf(450000),
                "VND",
                ProductCondition.NEW,
                ProductStatus.ACTIVE,
                false,
                "http://example.com/strap.jpg",
                null,
                UUID.randomUUID(),
                1,
                null,
                null,
                null,
                null,
                null,
                null
        );
        when(searchService.getCompatibleProducts(eq(productId), eq(6))).thenReturn(List.of(accessoryCard));

        mockMvc.perform(get("/api/v1/search/" + productId + "/compatible"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data[0].id").value(accId.toString()))
                .andExpect(jsonPath("$.data[0].name").value("Horween Leather Strap 20mm"));
    }

    @Test
    void guestCanFilterSearchBySellerId() throws Exception {
        UUID sellerId = UUID.randomUUID();
        PaginationResponse pagination = new PaginationResponse(1, 12, 0, 0);
        when(searchService.searchProducts(any(SearchProductQuery.class)))
                .thenReturn(ProductListEnvelope.of(new ProductListData(Collections.emptyList(), pagination)));

        mockMvc.perform(get("/api/v1/search")
                        .param("sellerId", sellerId.toString())
                        .param("page", "1")
                        .param("limit", "12"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.pagination.total").value(0));

        org.mockito.ArgumentCaptor<SearchProductQuery> captor = org.mockito.ArgumentCaptor.forClass(SearchProductQuery.class);
        org.mockito.Mockito.verify(searchService).searchProducts(captor.capture());
        org.assertj.core.api.Assertions.assertThat(captor.getValue().sellerId()).isEqualTo(sellerId);
    }

    @Test
    void guestCanFilterSearchByDomainType() throws Exception {
        PaginationResponse pagination = new PaginationResponse(1, 3, 0, 0);
        when(searchService.searchProducts(any(SearchProductQuery.class)))
                .thenReturn(ProductListEnvelope.of(new ProductListData(Collections.emptyList(), pagination)));

        mockMvc.perform(get("/api/v1/search")
                        .param("domainType", "PRIVATE_SALES")
                        .param("page", "1")
                        .param("limit", "3"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true));

        org.mockito.ArgumentCaptor<SearchProductQuery> captor = org.mockito.ArgumentCaptor.forClass(SearchProductQuery.class);
        org.mockito.Mockito.verify(searchService).searchProducts(captor.capture());
        org.assertj.core.api.Assertions.assertThat(captor.getValue().domainType())
                .isEqualTo(com.nexus.catalog.domain.model.ProductDomainType.PRIVATE_SALES);
        org.assertj.core.api.Assertions.assertThat(captor.getValue().limit()).isEqualTo(3);
    }
}
