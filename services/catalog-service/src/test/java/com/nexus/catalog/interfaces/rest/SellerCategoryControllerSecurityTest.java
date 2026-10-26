package com.nexus.catalog.interfaces.rest;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.nexus.catalog.application.dto.command.CreateStoreCategoryCommand;
import com.nexus.catalog.application.dto.response.ManagedCategoryResponse;
import com.nexus.catalog.application.dto.response.PaginationResponse;
import com.nexus.catalog.application.dto.response.StoreCategoryMappingResponse;
import com.nexus.catalog.application.service.CategoryManagementService;
import com.nexus.catalog.domain.model.CategoryScope;
import com.nexus.catalog.domain.model.StoreCategoryGlobalMappingStatus;
import com.nexus.catalog.infrastructure.config.SecurityConfig;
import com.nexus.catalog.interfaces.rest.dto.SellerCategoryPageResponse;
import com.nexus.catalog.interfaces.rest.dto.SellerCategoryResponse;
import com.nexus.catalog.interfaces.rest.dto.SellerCreateCategoryRequest;
import com.nexus.common.api.GlobalExceptionHandler;
import org.junit.jupiter.api.Test;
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

import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(SellerCategoryController.class)
@Import({SecurityConfig.class, GlobalExceptionHandler.class, CategoryManagementActorResolver.class})
class SellerCategoryControllerSecurityTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @MockBean
    private CategoryManagementService categoryManagementService;

    @MockBean
    private JwtDecoder jwtDecoder;

    @Test
    void guestCannotAccessSellerCategoryEndpoints() throws Exception {
        mockMvc.perform(get("/api/v1/seller/categories"))
                .andExpect(status().isUnauthorized());

        mockMvc.perform(post("/api/v1/seller/categories")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void buyerCannotAccessSellerCategoryEndpoints() throws Exception {
        UUID buyerId = UUID.randomUUID();
        when(jwtDecoder.decode("buyer-token")).thenReturn(jwt(buyerId, "BUYER"));

        mockMvc.perform(get("/api/v1/seller/categories")
                        .header("Authorization", "Bearer buyer-token"))
                .andExpect(status().isForbidden());

        SellerCreateCategoryRequest request = new SellerCreateCategoryRequest(
                "Mechanical Keyboards", null, UUID.randomUUID(), "Desc", "Reason");

        mockMvc.perform(post("/api/v1/seller/categories")
                        .header("Authorization", "Bearer buyer-token")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isForbidden());
    }

    @Test
    void sellerCreateCategory_validatesRequiredFields() throws Exception {
        UUID sellerId = UUID.randomUUID();
        when(jwtDecoder.decode("seller-token")).thenReturn(jwt(sellerId, "SELLER"));

        // Missing name
        SellerCreateCategoryRequest missingName = new SellerCreateCategoryRequest(
                "", null, UUID.randomUUID(), "Desc", "Reason");
        mockMvc.perform(post("/api/v1/seller/categories")
                        .header("Authorization", "Bearer seller-token")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(missingName)))
                .andExpect(status().isBadRequest());

        // Missing globalCategoryId
        SellerCreateCategoryRequest missingGlobal = new SellerCreateCategoryRequest(
                "Audio", null, null, "Desc", "Reason");
        mockMvc.perform(post("/api/v1/seller/categories")
                        .header("Authorization", "Bearer seller-token")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(missingGlobal)))
                .andExpect(status().isBadRequest());
    }

    @Test
    void sellerCanCreateStoreCategory() throws Exception {
        UUID sellerId = UUID.randomUUID();
        UUID storeCatId = UUID.randomUUID();
        UUID globalCatId = UUID.randomUUID();
        UUID mappingReqId = UUID.randomUUID();
        when(jwtDecoder.decode("seller-token")).thenReturn(jwt(sellerId, "SELLER"));

        StoreCategoryMappingResponse mapping = new StoreCategoryMappingResponse(
                storeCatId, globalCatId, StoreCategoryGlobalMappingStatus.PENDING,
                sellerId, Instant.now(), null, null, null, 0L, mappingReqId);

        ManagedCategoryResponse serviceResponse = new ManagedCategoryResponse(
                storeCatId, "Audio & Gear", null, 1, CategoryScope.STORE, sellerId, "ACTIVE", mapping);

        when(categoryManagementService.createStoreCategory(any(), any(CreateStoreCategoryCommand.class)))
                .thenReturn(serviceResponse);

        SellerCreateCategoryRequest request = new SellerCreateCategoryRequest(
                "Audio & Gear", null, globalCatId, "Description", "New Store Category");

        mockMvc.perform(post("/api/v1/seller/categories")
                        .header("Authorization", "Bearer seller-token")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.data.storeCategoryId").value(storeCatId.toString()))
                .andExpect(jsonPath("$.data.mappingRequestId").value(mappingReqId.toString()))
                .andExpect(jsonPath("$.data.globalCategoryId").value(globalCatId.toString()))
                .andExpect(jsonPath("$.data.name").value("Audio & Gear"))
                .andExpect(jsonPath("$.data.mappingStatus").value("PENDING"));
    }

    @Test
    void sellerCanListStoreCategories_withMappingStatusAndProductCount() throws Exception {
        UUID sellerId = UUID.randomUUID();
        UUID storeCatId = UUID.randomUUID();
        UUID globalCatId = UUID.randomUUID();
        UUID mappingReqId = UUID.randomUUID();
        when(jwtDecoder.decode("seller-token")).thenReturn(jwt(sellerId, "SELLER"));

        SellerCategoryResponse item = new SellerCategoryResponse(
                storeCatId,
                storeCatId,
                "Bespoke Keyboards",
                null,
                1,
                globalCatId,
                "Electronics",
                mappingReqId,
                StoreCategoryGlobalMappingStatus.APPROVED,
                StoreCategoryGlobalMappingStatus.APPROVED,
                "Approved by admin",
                Instant.now(),
                UUID.randomUUID(),
                5L,
                null,
                Instant.now()
        );

        when(categoryManagementService.getSellerCategories(any(), eq("APPROVED"), any()))
                .thenReturn(new PageImpl<>(List.of(item), PageRequest.of(0, 20), 1));

        mockMvc.perform(get("/api/v1/seller/categories")
                        .header("Authorization", "Bearer seller-token")
                        .param("status", "APPROVED")
                        .param("page", "1")
                        .param("limit", "20"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.items[0].storeCategoryId").value(storeCatId.toString()))
                .andExpect(jsonPath("$.data.items[0].name").value("Bespoke Keyboards"))
                .andExpect(jsonPath("$.data.items[0].globalCategoryName").value("Electronics"))
                .andExpect(jsonPath("$.data.items[0].mappingStatus").value("APPROVED"))
                .andExpect(jsonPath("$.data.items[0].status").value("APPROVED"))
                .andExpect(jsonPath("$.data.items[0].productCount").value(5))
                .andExpect(jsonPath("$.data.pagination.total").value(1))
                .andExpect(jsonPath("$.data.pagination.page").value(1))
                .andExpect(jsonPath("$.data.pagination.limit").value(20));
    }

    @Test
    void sellerCanUpdateCategory() throws Exception {
        UUID sellerId = UUID.randomUUID();
        UUID storeCatId = UUID.randomUUID();
        UUID globalCatId = UUID.randomUUID();
        UUID mappingReqId = UUID.randomUUID();
        when(jwtDecoder.decode("seller-token")).thenReturn(jwt(sellerId, "SELLER"));

        SellerCategoryResponse updatedResponse = new SellerCategoryResponse(
                storeCatId,
                storeCatId,
                "Updated Name",
                null,
                1,
                globalCatId,
                "Electronics",
                mappingReqId,
                StoreCategoryGlobalMappingStatus.PENDING,
                StoreCategoryGlobalMappingStatus.PENDING,
                null,
                null,
                null,
                0L,
                null,
                Instant.now()
        );

        when(categoryManagementService.updateSellerCategory(any(), eq(storeCatId), eq("Updated Name"), eq(globalCatId), any(), any()))
                .thenReturn(updatedResponse);

        com.nexus.catalog.interfaces.rest.dto.SellerUpdateCategoryRequest request =
                new com.nexus.catalog.interfaces.rest.dto.SellerUpdateCategoryRequest(
                        "Updated Name", globalCatId, "Description", "Resubmitting");

        mockMvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch("/api/v1/seller/categories/{id}", storeCatId)
                        .header("Authorization", "Bearer seller-token")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.name").value("Updated Name"))
                .andExpect(jsonPath("$.data.mappingStatus").value("PENDING"));
    }

    @Test
    void sellerCanDeleteCategory() throws Exception {
        UUID sellerId = UUID.randomUUID();
        UUID storeCatId = UUID.randomUUID();
        when(jwtDecoder.decode("seller-token")).thenReturn(jwt(sellerId, "SELLER"));

        mockMvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete("/api/v1/seller/categories/{id}", storeCatId)
                        .header("Authorization", "Bearer seller-token"))
                .andExpect(status().isOk());

        verify(categoryManagementService).deleteSellerCategory(any(), eq(storeCatId));
    }

    private Jwt jwt(UUID userId, String role) {
        return new Jwt(
                "token-value",
                Instant.now(),
                Instant.now().plusSeconds(3600),
                Map.of("alg", "none"),
                Map.of("sub", userId.toString(), "role", role)
        );
    }
}
