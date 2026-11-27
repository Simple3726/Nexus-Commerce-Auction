package com.nexus.catalog.interfaces.rest;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.ArgumentMatchers.isNull;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.nexus.catalog.application.dto.response.CategoryDetailResponse;
import com.nexus.catalog.application.dto.response.CategoryNavigationItemResponse;
import com.nexus.catalog.application.dto.response.CategoryProductResponse;
import com.nexus.catalog.application.dto.request.CategoryProductFilter;
import com.nexus.catalog.application.service.CategoryManagementService;
import com.nexus.catalog.application.service.CategoryNavigationService;
import com.nexus.catalog.domain.model.CategoryScope;
import com.nexus.catalog.domain.model.ProductCondition;
import com.nexus.catalog.infrastructure.config.SecurityConfig;
import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.context.annotation.Import;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import org.springframework.test.web.servlet.MockMvc;

@WebMvcTest(CategoryController.class)
@Import(SecurityConfig.class)
class CategoryControllerSecurityTest {

    @Autowired
    private MockMvc mockMvc;

    @MockBean
    private CategoryNavigationService categoryNavigationService;

    @MockBean
    private CategoryManagementService categoryManagementService;

    @MockBean
    private CategoryManagementActorResolver actorResolver;

    @Test
    void guestCanReadGlobalCategoriesWithoutJwt() throws Exception {
        when(categoryNavigationService.getPublicCategories(eq(CategoryScope.GLOBAL), isNull(), isNull(), any()))
                .thenReturn(Page.empty(PageRequest.of(0, 20)));

        mockMvc.perform(get("/api/v1/categories").param("scope", "GLOBAL"))
                .andExpect(status().isOk());
        verify(categoryNavigationService).getPublicCategories(eq(CategoryScope.GLOBAL), isNull(), isNull(), any());
    }

    @Test
    void guestCanReadStoreCategoriesWithoutJwt() throws Exception {
        UUID sellerId = UUID.randomUUID();
        CategoryNavigationItemResponse category = new CategoryNavigationItemResponse(
                UUID.randomUUID(), null, "Seller category", 1, CategoryScope.STORE, sellerId);
        when(categoryNavigationService.getPublicCategories(eq(CategoryScope.STORE), eq(sellerId), isNull(), any()))
                .thenReturn(new PageImpl<>(List.of(category), PageRequest.of(0, 20), 1));

        mockMvc.perform(get("/api/v1/categories")
                        .param("scope", "STORE")
                        .param("sellerId", sellerId.toString()))
                .andExpect(status().isOk());
        verify(categoryNavigationService).getPublicCategories(eq(CategoryScope.STORE), eq(sellerId), isNull(), any());
    }

    @Test
    void guestCanReadCategoryDetailAndProductsWithoutJwt() throws Exception {
        UUID sellerId = UUID.randomUUID();
        UUID categoryId = UUID.randomUUID();
        when(categoryNavigationService.getPublicCategoryDetail(CategoryScope.STORE, sellerId, categoryId))
                .thenReturn(new CategoryDetailResponse(categoryId, null, "Store category", 1,
                        CategoryScope.STORE, sellerId, List.of()));
        when(categoryNavigationService.getPublicProductsByCategory(
                eq(CategoryScope.STORE), eq(sellerId), eq(categoryId), any(CategoryProductFilter.class), any()))
                .thenReturn(new PageImpl<>(List.of(productResponse(categoryId, sellerId)), PageRequest.of(0, 20), 1));

        mockMvc.perform(get("/api/v1/categories/{id}", categoryId)
                        .param("scope", "STORE")
                        .param("sellerId", sellerId.toString()))
                .andExpect(status().isOk());
        when(categoryNavigationService.getPublicCategoryDetailBySlug(CategoryScope.GLOBAL, null, "ao-so-mi-ao-polo"))
                .thenReturn(new CategoryDetailResponse(categoryId, null, "Áo sơ mi & Áo polo", 3,
                        CategoryScope.GLOBAL, null, List.of(), "ao-so-mi-ao-polo"));
        mockMvc.perform(get("/api/v1/categories/by-slug/{slug}", "ao-so-mi-ao-polo"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.slug").value("ao-so-mi-ao-polo"))
                .andExpect(jsonPath("$.data.name").value("Áo sơ mi & Áo polo"));
        mockMvc.perform(get("/api/v1/categories/{id}/products", categoryId)
                        .param("scope", "STORE")
                        .param("sellerId", sellerId.toString())
                        .param("minPrice", "10000")
                        .param("condition", "USED")
                        .param("sort", "price_asc"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.items[0].sellerId").value(sellerId.toString()))
                .andExpect(jsonPath("$.data.items[0].isAuctionEnabled").value(false))
                .andExpect(jsonPath("$.data.items[0].categoryId").doesNotExist())
                .andExpect(jsonPath("$.data.items[0].categoryIds").doesNotExist())
                .andExpect(jsonPath("$.data.items[0].status").doesNotExist())
                .andExpect(jsonPath("$.data.items[0].version").doesNotExist());
    }

    @Test
    void guestCannotMutateCategories() throws Exception {
        mockMvc.perform(post("/api/v1/categories").contentType("application/json").content("{}"))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(delete("/api/v1/categories/{id}", UUID.randomUUID()))
                .andExpect(status().isUnauthorized());
    }

    private CategoryProductResponse productResponse(UUID categoryId, UUID sellerId) {
        return new CategoryProductResponse(UUID.randomUUID(), sellerId, "Product", "Description",
                ProductCondition.NEW, BigDecimal.TEN, "VND", false, null);
    }
}
