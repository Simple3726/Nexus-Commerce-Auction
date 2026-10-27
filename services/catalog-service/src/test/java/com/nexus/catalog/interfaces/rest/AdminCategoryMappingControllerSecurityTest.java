package com.nexus.catalog.interfaces.rest;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.nexus.catalog.application.security.CategoryManagementActor;
import com.nexus.catalog.application.service.CategoryManagementService;
import com.nexus.catalog.domain.model.CatalogActorRole;
import com.nexus.catalog.domain.model.StoreCategoryGlobalMappingStatus;
import com.nexus.catalog.infrastructure.config.SecurityConfig;
import com.nexus.catalog.interfaces.rest.dto.AdminCategoryMappingResponse;
import com.nexus.catalog.interfaces.rest.dto.AdminCategoryMappingReviewResponse;
import com.nexus.common.api.GlobalExceptionHandler;
import org.springframework.http.MediaType;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.context.annotation.Import;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.test.web.servlet.MockMvc;

@WebMvcTest(controllers = AdminCategoryMappingController.class)
@Import({SecurityConfig.class, GlobalExceptionHandler.class})
class AdminCategoryMappingControllerSecurityTest {

    @Autowired
    private MockMvc mockMvc;

    @MockBean
    private CategoryManagementService categoryManagementService;

    @MockBean
    private CategoryManagementActorResolver actorResolver;

    @MockBean
    private JwtDecoder jwtDecoder;

    @Test
    void anonymousCannotAccessListEndpoint() throws Exception {
        mockMvc.perform(get("/api/v1/admin/category-mappings"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void sellerCannotAccessListEndpoint() throws Exception {
        UUID sellerId = UUID.randomUUID();
        authenticate("seller-token", sellerId, CatalogActorRole.SELLER);

        mockMvc.perform(get("/api/v1/admin/category-mappings")
                        .header("Authorization", "Bearer seller-token"))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.error.code").value("CAT_CATEGORY_UNAUTHORIZED"));
    }

    @Test
    void buyerCannotAccessListEndpoint() throws Exception {
        UUID buyerId = UUID.randomUUID();
        authenticate("buyer-token", buyerId, CatalogActorRole.BUYER);

        mockMvc.perform(get("/api/v1/admin/category-mappings")
                        .header("Authorization", "Bearer buyer-token"))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.error.code").value("CAT_CATEGORY_UNAUTHORIZED"));
    }

    @Test
    void adminCanListCategoryMappingsWithDefaultParameters() throws Exception {
        UUID adminId = UUID.randomUUID();
        authenticate("admin-token", adminId, CatalogActorRole.ADMIN);

        UUID requestId = UUID.randomUUID();
        UUID storeCatId = UUID.randomUUID();
        UUID globalCatId = UUID.randomUUID();
        AdminCategoryMappingResponse sample = new AdminCategoryMappingResponse(
                requestId,
                storeCatId,
                globalCatId,
                "Custom Keyboards",
                null,
                "Electronics > Keyboards",
                2,
                "Bespoke keyboard store",
                null,
                UUID.randomUUID(),
                null,
                StoreCategoryGlobalMappingStatus.PENDING,
                Instant.now(),
                "Store opening",
                null,
                null,
                null
        );

        when(categoryManagementService.getAdminCategoryMappings(any(), eq("ALL"), any()))
                .thenReturn(new PageImpl<>(List.of(sample), PageRequest.of(0, 20), 1));

        mockMvc.perform(get("/api/v1/admin/category-mappings")
                        .header("Authorization", "Bearer admin-token"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.items[0].mappingRequestId").value(requestId.toString()))
                .andExpect(jsonPath("$.data.items[0].id").value(requestId.toString()))
                .andExpect(jsonPath("$.data.items[0].storeCategoryId").value(storeCatId.toString()))
                .andExpect(jsonPath("$.data.items[0].name").value("Custom Keyboards"))
                .andExpect(jsonPath("$.data.items[0].storeCategoryName").value("Custom Keyboards"))
                .andExpect(jsonPath("$.data.items[0].description").value("Bespoke keyboard store"))
                .andExpect(jsonPath("$.data.items[0].globalCategoryName").value("Electronics > Keyboards"))
                .andExpect(jsonPath("$.data.items[0].status").value("PENDING"))
                .andExpect(jsonPath("$.data.data[0].mappingRequestId").value(requestId.toString()))
                .andExpect(jsonPath("$.data.pagination.page").value(1))
                .andExpect(jsonPath("$.data.pagination.limit").value(20))
                .andExpect(jsonPath("$.data.pagination.total").value(1));

        verify(categoryManagementService).getAdminCategoryMappings(
                any(), eq("ALL"), eq(PageRequest.of(0, 20)));
    }

    @Test
    void adminCanListCategoryMappingsWithStatusFilter() throws Exception {
        UUID adminId = UUID.randomUUID();
        authenticate("admin-token", adminId, CatalogActorRole.ADMIN);

        when(categoryManagementService.getAdminCategoryMappings(any(), eq("PENDING"), any()))
                .thenReturn(new PageImpl<>(List.of(), PageRequest.of(1, 10), 0));

        mockMvc.perform(get("/api/v1/admin/category-mappings")
                        .header("Authorization", "Bearer admin-token")
                        .param("status", "PENDING")
                        .param("page", "2")
                        .param("limit", "10"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.pagination.page").value(2))
                .andExpect(jsonPath("$.data.pagination.limit").value(10));

        verify(categoryManagementService).getAdminCategoryMappings(
                any(), eq("PENDING"), eq(PageRequest.of(1, 10)));
    }

    @Test
    void adminListRejectsInvalidPage() throws Exception {
        UUID adminId = UUID.randomUUID();
        authenticate("admin-token", adminId, CatalogActorRole.ADMIN);

        mockMvc.perform(get("/api/v1/admin/category-mappings")
                        .header("Authorization", "Bearer admin-token")
                        .param("page", "0"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.code").value("INVALID_REQUEST"));
    }

    @Test
    void adminListRejectsInvalidLimit() throws Exception {
        UUID adminId = UUID.randomUUID();
        authenticate("admin-token", adminId, CatalogActorRole.ADMIN);

        mockMvc.perform(get("/api/v1/admin/category-mappings")
                        .header("Authorization", "Bearer admin-token")
                        .param("limit", "0"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.code").value("INVALID_REQUEST"));

        mockMvc.perform(get("/api/v1/admin/category-mappings")
                        .header("Authorization", "Bearer admin-token")
                        .param("limit", "101"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.code").value("INVALID_REQUEST"));
    }

    @Test
    void anonymousCannotAccessDetailEndpoint() throws Exception {
        UUID requestId = UUID.randomUUID();
        mockMvc.perform(get("/api/v1/admin/category-mappings/{mappingRequestId}", requestId))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void sellerCannotAccessDetailEndpoint() throws Exception {
        UUID sellerId = UUID.randomUUID();
        authenticate("seller-token", sellerId, CatalogActorRole.SELLER);
        UUID requestId = UUID.randomUUID();

        mockMvc.perform(get("/api/v1/admin/category-mappings/{mappingRequestId}", requestId)
                        .header("Authorization", "Bearer seller-token"))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.error.code").value("CAT_CATEGORY_UNAUTHORIZED"));
    }

    @Test
    void buyerCannotAccessDetailEndpoint() throws Exception {
        UUID buyerId = UUID.randomUUID();
        authenticate("buyer-token", buyerId, CatalogActorRole.BUYER);
        UUID requestId = UUID.randomUUID();

        mockMvc.perform(get("/api/v1/admin/category-mappings/{mappingRequestId}", requestId)
                        .header("Authorization", "Bearer buyer-token"))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.error.code").value("CAT_CATEGORY_UNAUTHORIZED"));
    }

    @Test
    void adminCanGetCategoryMappingDetail() throws Exception {
        UUID adminId = UUID.randomUUID();
        authenticate("admin-token", adminId, CatalogActorRole.ADMIN);
        UUID requestId = UUID.randomUUID();
        UUID storeCatId = UUID.randomUUID();
        UUID globalCatId = UUID.randomUUID();

        AdminCategoryMappingResponse sample = new AdminCategoryMappingResponse(
                requestId,
                storeCatId,
                globalCatId,
                "Custom Keyboards",
                null,
                "Electronics > Keyboards",
                2,
                "Bespoke keyboard store",
                null,
                UUID.randomUUID(),
                null,
                StoreCategoryGlobalMappingStatus.APPROVED,
                Instant.now().minusSeconds(100),
                "Store opening",
                adminId,
                Instant.now(),
                "Approved"
        );

        when(categoryManagementService.getAdminCategoryMappingDetail(any(), eq(requestId)))
                .thenReturn(sample);

        mockMvc.perform(get("/api/v1/admin/category-mappings/{mappingRequestId}", requestId)
                        .header("Authorization", "Bearer admin-token"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.mappingRequestId").value(requestId.toString()))
                .andExpect(jsonPath("$.data.storeCategoryId").value(storeCatId.toString()))
                .andExpect(jsonPath("$.data.globalCategoryId").value(globalCatId.toString()))
                .andExpect(jsonPath("$.data.name").value("Custom Keyboards"))
                .andExpect(jsonPath("$.data.description").value("Bespoke keyboard store"))
                .andExpect(jsonPath("$.data.globalCategoryName").value("Electronics > Keyboards"))
                .andExpect(jsonPath("$.data.globalCategoryLevel").value(2))
                .andExpect(jsonPath("$.data.status").value("APPROVED"))
                .andExpect(jsonPath("$.data.requestReason").value("Store opening"))
                .andExpect(jsonPath("$.data.reviewReason").value("Approved"));

        verify(categoryManagementService).getAdminCategoryMappingDetail(any(), eq(requestId));
    }

    @Test
    void adminGetCategoryMappingDetail_notFoundThrows404() throws Exception {
        UUID adminId = UUID.randomUUID();
        authenticate("admin-token", adminId, CatalogActorRole.ADMIN);
        UUID requestId = UUID.randomUUID();

        when(categoryManagementService.getAdminCategoryMappingDetail(any(), eq(requestId)))
                .thenThrow(new com.nexus.common.exception.BusinessException(
                        com.nexus.catalog.infrastructure.exception.CatalogErrorCode.CATEGORY_MAPPING_NOT_FOUND,
                        "Category mapping request not found"));

        mockMvc.perform(get("/api/v1/admin/category-mappings/{mappingRequestId}", requestId)
                        .header("Authorization", "Bearer admin-token"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.error.code").value("CAT_CATEGORY_MAPPING_NOT_FOUND"));
    }

    @Test
    void adminGetCategoryMappingDetail_invalidUuidThrows400() throws Exception {
        UUID adminId = UUID.randomUUID();
        authenticate("admin-token", adminId, CatalogActorRole.ADMIN);

        mockMvc.perform(get("/api/v1/admin/category-mappings/{mappingRequestId}", "not-a-uuid")
                        .header("Authorization", "Bearer admin-token"))
                .andExpect(status().isBadRequest());
    }

    // =========================================================================
    // F35 Admin Approve Endpoint Security & Contract Tests
    // =========================================================================

    @Test
    void anonymousCannotAccessApproveEndpoint() throws Exception {
        UUID requestId = UUID.randomUUID();
        mockMvc.perform(post("/api/v1/admin/category-mappings/{mappingRequestId}/approve", requestId)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"reason\":\"Approve\"}"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void sellerCannotAccessApproveEndpoint() throws Exception {
        UUID sellerId = UUID.randomUUID();
        authenticate("seller-token", sellerId, CatalogActorRole.SELLER);
        UUID requestId = UUID.randomUUID();

        mockMvc.perform(post("/api/v1/admin/category-mappings/{mappingRequestId}/approve", requestId)
                        .header("Authorization", "Bearer seller-token")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"reason\":\"Approve\"}"))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.error.code").value("CAT_CATEGORY_UNAUTHORIZED"));
    }

    @Test
    void buyerCannotAccessApproveEndpoint() throws Exception {
        UUID buyerId = UUID.randomUUID();
        authenticate("buyer-token", buyerId, CatalogActorRole.BUYER);
        UUID requestId = UUID.randomUUID();

        mockMvc.perform(post("/api/v1/admin/category-mappings/{mappingRequestId}/approve", requestId)
                        .header("Authorization", "Bearer buyer-token")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"reason\":\"Approve\"}"))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.error.code").value("CAT_CATEGORY_UNAUTHORIZED"));
    }

    @Test
    void adminCanApproveCategoryMappingWithReason() throws Exception {
        UUID adminId = UUID.randomUUID();
        authenticate("admin-token", adminId, CatalogActorRole.ADMIN);
        UUID requestId = UUID.randomUUID();
        UUID storeCatId = UUID.randomUUID();
        UUID globalCatId = UUID.randomUUID();
        Instant now = Instant.now();

        AdminCategoryMappingReviewResponse reviewResponse = new AdminCategoryMappingReviewResponse(
                requestId,
                storeCatId,
                globalCatId,
                StoreCategoryGlobalMappingStatus.APPROVED,
                adminId,
                now,
                "Approved mapping"
        );

        when(categoryManagementService.approveAdminCategoryMapping(any(), eq(requestId), eq("Approved mapping")))
                .thenReturn(reviewResponse);

        mockMvc.perform(post("/api/v1/admin/category-mappings/{mappingRequestId}/approve", requestId)
                        .header("Authorization", "Bearer admin-token")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"reason\":\"Approved mapping\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.mappingRequestId").value(requestId.toString()))
                .andExpect(jsonPath("$.data.id").value(requestId.toString()))
                .andExpect(jsonPath("$.data.currentRequestId").value(requestId.toString()))
                .andExpect(jsonPath("$.data.storeCategoryId").value(storeCatId.toString()))
                .andExpect(jsonPath("$.data.globalCategoryId").value(globalCatId.toString()))
                .andExpect(jsonPath("$.data.status").value("APPROVED"))
                .andExpect(jsonPath("$.data.reviewedBy").value(adminId.toString()))
                .andExpect(jsonPath("$.data.reviewedAt").isNotEmpty())
                .andExpect(jsonPath("$.data.reviewReason").value("Approved mapping"));

        verify(categoryManagementService).approveAdminCategoryMapping(any(), eq(requestId), eq("Approved mapping"));
    }

    @Test
    void adminCanApproveCategoryMappingWithoutReason() throws Exception {
        UUID adminId = UUID.randomUUID();
        authenticate("admin-token", adminId, CatalogActorRole.ADMIN);
        UUID requestId = UUID.randomUUID();
        UUID storeCatId = UUID.randomUUID();
        UUID globalCatId = UUID.randomUUID();

        AdminCategoryMappingReviewResponse reviewResponse = new AdminCategoryMappingReviewResponse(
                requestId,
                storeCatId,
                globalCatId,
                StoreCategoryGlobalMappingStatus.APPROVED,
                adminId,
                Instant.now(),
                null
        );

        when(categoryManagementService.approveAdminCategoryMapping(any(), eq(requestId), eq(null)))
                .thenReturn(reviewResponse);

        mockMvc.perform(post("/api/v1/admin/category-mappings/{mappingRequestId}/approve", requestId)
                        .header("Authorization", "Bearer admin-token"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.status").value("APPROVED"))
                .andExpect(jsonPath("$.data.reviewReason").doesNotExist());
    }

    @Test
    void adminApproveCategoryMapping_invalidUuidThrows400() throws Exception {
        UUID adminId = UUID.randomUUID();
        authenticate("admin-token", adminId, CatalogActorRole.ADMIN);

        mockMvc.perform(post("/api/v1/admin/category-mappings/{mappingRequestId}/approve", "invalid-uuid")
                        .header("Authorization", "Bearer admin-token"))
                .andExpect(status().isBadRequest());
    }

    @Test
    void adminApproveCategoryMapping_notFoundThrows404() throws Exception {
        UUID adminId = UUID.randomUUID();
        authenticate("admin-token", adminId, CatalogActorRole.ADMIN);
        UUID requestId = UUID.randomUUID();

        when(categoryManagementService.approveAdminCategoryMapping(any(), eq(requestId), any()))
                .thenThrow(new com.nexus.common.exception.BusinessException(
                        com.nexus.catalog.infrastructure.exception.CatalogErrorCode.CATEGORY_MAPPING_NOT_FOUND,
                        "Category mapping request not found"));

        mockMvc.perform(post("/api/v1/admin/category-mappings/{mappingRequestId}/approve", requestId)
                        .header("Authorization", "Bearer admin-token"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.error.code").value("CAT_CATEGORY_MAPPING_NOT_FOUND"));
    }

    // =========================================================================
    // F36 Admin Reject Endpoint Security & Contract Tests
    // =========================================================================

    @Test
    void anonymousCannotAccessRejectEndpoint() throws Exception {
        UUID requestId = UUID.randomUUID();
        mockMvc.perform(post("/api/v1/admin/category-mappings/{mappingRequestId}/reject", requestId)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"reason\":\"Reject\"}"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void sellerCannotAccessRejectEndpoint() throws Exception {
        UUID sellerId = UUID.randomUUID();
        authenticate("seller-token", sellerId, CatalogActorRole.SELLER);
        UUID requestId = UUID.randomUUID();

        mockMvc.perform(post("/api/v1/admin/category-mappings/{mappingRequestId}/reject", requestId)
                        .header("Authorization", "Bearer seller-token")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"reason\":\"Reject\"}"))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.error.code").value("CAT_CATEGORY_UNAUTHORIZED"));
    }

    @Test
    void buyerCannotAccessRejectEndpoint() throws Exception {
        UUID buyerId = UUID.randomUUID();
        authenticate("buyer-token", buyerId, CatalogActorRole.BUYER);
        UUID requestId = UUID.randomUUID();

        mockMvc.perform(post("/api/v1/admin/category-mappings/{mappingRequestId}/reject", requestId)
                        .header("Authorization", "Bearer buyer-token")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"reason\":\"Reject\"}"))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.error.code").value("CAT_CATEGORY_UNAUTHORIZED"));
    }

    @Test
    void adminCanRejectCategoryMappingWithReason() throws Exception {
        UUID adminId = UUID.randomUUID();
        authenticate("admin-token", adminId, CatalogActorRole.ADMIN);
        UUID requestId = UUID.randomUUID();
        UUID storeCatId = UUID.randomUUID();
        UUID globalCatId = UUID.randomUUID();
        Instant now = Instant.now();

        AdminCategoryMappingReviewResponse reviewResponse = new AdminCategoryMappingReviewResponse(
                requestId,
                storeCatId,
                globalCatId,
                StoreCategoryGlobalMappingStatus.REJECTED,
                adminId,
                now,
                "Incompatible taxonomy branch"
        );

        when(categoryManagementService.rejectAdminCategoryMapping(any(), eq(requestId), eq("Incompatible taxonomy branch")))
                .thenReturn(reviewResponse);

        mockMvc.perform(post("/api/v1/admin/category-mappings/{mappingRequestId}/reject", requestId)
                        .header("Authorization", "Bearer admin-token")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"reason\":\"Incompatible taxonomy branch\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.mappingRequestId").value(requestId.toString()))
                .andExpect(jsonPath("$.data.id").value(requestId.toString()))
                .andExpect(jsonPath("$.data.currentRequestId").value(requestId.toString()))
                .andExpect(jsonPath("$.data.storeCategoryId").value(storeCatId.toString()))
                .andExpect(jsonPath("$.data.globalCategoryId").value(globalCatId.toString()))
                .andExpect(jsonPath("$.data.status").value("REJECTED"))
                .andExpect(jsonPath("$.data.reviewedBy").value(adminId.toString()))
                .andExpect(jsonPath("$.data.reviewedAt").isNotEmpty())
                .andExpect(jsonPath("$.data.reviewReason").value("Incompatible taxonomy branch"));

        verify(categoryManagementService).rejectAdminCategoryMapping(any(), eq(requestId), eq("Incompatible taxonomy branch"));
    }

    @Test
    void adminRejectCategoryMapping_nullReasonThrows400() throws Exception {
        UUID adminId = UUID.randomUUID();
        authenticate("admin-token", adminId, CatalogActorRole.ADMIN);
        UUID requestId = UUID.randomUUID();

        mockMvc.perform(post("/api/v1/admin/category-mappings/{mappingRequestId}/reject", requestId)
                        .header("Authorization", "Bearer admin-token")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"reason\":null}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.error.code").value("COMMON_VALIDATION"));
    }

    @Test
    void adminRejectCategoryMapping_blankReasonThrows400() throws Exception {
        UUID adminId = UUID.randomUUID();
        authenticate("admin-token", adminId, CatalogActorRole.ADMIN);
        UUID requestId = UUID.randomUUID();

        mockMvc.perform(post("/api/v1/admin/category-mappings/{mappingRequestId}/reject", requestId)
                        .header("Authorization", "Bearer admin-token")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"reason\":\"   \"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.error.code").value("COMMON_VALIDATION"));
    }

    @Test
    void adminRejectCategoryMapping_missingBodyThrows400() throws Exception {
        UUID adminId = UUID.randomUUID();
        authenticate("admin-token", adminId, CatalogActorRole.ADMIN);
        UUID requestId = UUID.randomUUID();

        mockMvc.perform(post("/api/v1/admin/category-mappings/{mappingRequestId}/reject", requestId)
                        .header("Authorization", "Bearer admin-token"))
                .andExpect(status().isBadRequest());
    }

    @Test
    void adminRejectCategoryMapping_invalidUuidThrows400() throws Exception {
        UUID adminId = UUID.randomUUID();
        authenticate("admin-token", adminId, CatalogActorRole.ADMIN);

        mockMvc.perform(post("/api/v1/admin/category-mappings/{mappingRequestId}/reject", "invalid-uuid")
                        .header("Authorization", "Bearer admin-token")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"reason\":\"Reason\"}"))
                .andExpect(status().isBadRequest());
    }

    @Test
    void adminRejectCategoryMapping_notFoundThrows404() throws Exception {
        UUID adminId = UUID.randomUUID();
        authenticate("admin-token", adminId, CatalogActorRole.ADMIN);
        UUID requestId = UUID.randomUUID();

        when(categoryManagementService.rejectAdminCategoryMapping(any(), eq(requestId), any()))
                .thenThrow(new com.nexus.common.exception.BusinessException(
                        com.nexus.catalog.infrastructure.exception.CatalogErrorCode.CATEGORY_MAPPING_NOT_FOUND,
                        "Category mapping request not found"));

        mockMvc.perform(post("/api/v1/admin/category-mappings/{mappingRequestId}/reject", requestId)
                        .header("Authorization", "Bearer admin-token")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"reason\":\"Reason\"}"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.error.code").value("CAT_CATEGORY_MAPPING_NOT_FOUND"));
    }

    private void authenticate(String tokenValue, UUID userId, CatalogActorRole role) {
        Jwt jwt = jwt(userId, role);
        when(jwtDecoder.decode(tokenValue)).thenReturn(jwt);
        when(actorResolver.resolve(any(Jwt.class)))
                .thenReturn(new CategoryManagementActor(userId, role, jwt.getTokenValue()));
    }

    private Jwt jwt(UUID userId, CatalogActorRole role) {
        Instant now = Instant.now();
        return Jwt.withTokenValue("test-token")
                .header("alg", "RS256")
                .subject(userId.toString())
                .issuedAt(now)
                .expiresAt(now.plusSeconds(60))
                .claim("role", role.name())
                .build();
    }
}
