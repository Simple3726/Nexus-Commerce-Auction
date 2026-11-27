package com.nexus.catalog.interfaces.rest;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.argThat;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.nexus.catalog.application.dto.response.ManagedCategoryResponse;
import com.nexus.catalog.application.dto.response.StoreCategoryMappingResponse;
import com.nexus.catalog.application.security.CategoryManagementActor;
import com.nexus.catalog.application.service.CategoryManagementService;
import com.nexus.catalog.application.service.CategoryNavigationService;
import com.nexus.catalog.domain.model.CatalogActorRole;
import com.nexus.catalog.domain.model.CategoryScope;
import com.nexus.catalog.domain.model.StoreCategoryGlobalMappingStatus;
import com.nexus.catalog.infrastructure.config.SecurityConfig;
import com.nexus.catalog.infrastructure.exception.CatalogErrorCode;
import com.nexus.common.api.GlobalExceptionHandler;
import com.nexus.common.exception.BusinessException;
import java.time.Instant;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.test.web.servlet.MockMvc;

@WebMvcTest(controllers = {CategoryController.class, CategoryMappingReviewController.class})
@Import({SecurityConfig.class, GlobalExceptionHandler.class})
class CategoryManagementControllerSecurityTest {

    @Autowired
    private MockMvc mockMvc;

    @MockBean
    private CategoryNavigationService categoryNavigationService;

    @MockBean
    private CategoryManagementService categoryManagementService;

    @MockBean
    private CategoryManagementActorResolver actorResolver;

    @MockBean
    private JwtDecoder jwtDecoder;

    @Test
    void adminCanCreateGlobalCategoryWithoutLeakingInternalMappingAudit() throws Exception {
        UUID adminId = UUID.randomUUID();
        UUID categoryId = UUID.randomUUID();
        authenticate("admin-token", adminId, CatalogActorRole.ADMIN);
        when(categoryManagementService.createGlobalCategory(any(), any()))
                .thenReturn(globalCategory(categoryId, "Global"));

        mockMvc.perform(post("/api/v1/categories")
                        .header("Authorization", "Bearer admin-token")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"name":"Global","scope":"GLOBAL"}
                                """))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.id").value(categoryId.toString()))
                .andExpect(jsonPath("$.data.scope").value("GLOBAL"))
                .andExpect(jsonPath("$.data.mapping").doesNotExist());

        verify(categoryManagementService).createGlobalCategory(
                argThat(actor -> actor.userId().equals(adminId) && actor.role() == CatalogActorRole.ADMIN),
                argThat(command -> "Global".equals(command.name()) && command.parentId() == null));
    }

    @Test
    void sellerCannotCreateGlobalCategory() throws Exception {
        UUID sellerId = UUID.randomUUID();
        authenticate("seller-token", sellerId, CatalogActorRole.SELLER);
        doThrow(new BusinessException(CatalogErrorCode.UNAUTHORIZED_CATEGORY_ACCESS))
                .when(categoryManagementService).createGlobalCategory(any(), any());

        mockMvc.perform(post("/api/v1/categories")
                        .header("Authorization", "Bearer seller-token")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"name":"Global","scope":"GLOBAL"}
                                """))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.error.code").value("CAT_CATEGORY_UNAUTHORIZED"));
    }

    @Test
    void sellerCanCreateOwnStoreCategoryWithPendingMapping() throws Exception {
        UUID sellerId = UUID.randomUUID();
        UUID storeCategoryId = UUID.randomUUID();
        UUID globalCategoryId = UUID.randomUUID();
        authenticate("seller-token", sellerId, CatalogActorRole.SELLER);
        when(categoryManagementService.createStoreCategory(any(), any()))
                .thenReturn(storeCategory(storeCategoryId, sellerId, globalCategoryId, "Store"));

        mockMvc.perform(post("/api/v1/categories")
                        .header("Authorization", "Bearer seller-token")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(storeRequest("Store", globalCategoryId, null)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.data.scope").value("STORE"))
                .andExpect(jsonPath("$.data.sellerId").value(sellerId.toString()))
                .andExpect(jsonPath("$.data.mapping.globalCategoryId").value(globalCategoryId.toString()))
                .andExpect(jsonPath("$.data.mapping.status").value("PENDING"))
                .andExpect(jsonPath("$.data.mapping.requestedBy").doesNotExist())
                .andExpect(jsonPath("$.data.mapping.reviewReason").doesNotExist());

        verify(categoryManagementService).createStoreCategory(
                argThat(actor -> actor.userId().equals(sellerId) && actor.role() == CatalogActorRole.SELLER),
                argThat(command -> command.targetSellerId() == null
                        && command.globalCategoryId().equals(globalCategoryId)));
    }

    @Test
    void sellerStoreRequestRequiresGlobalCategoryId() throws Exception {
        UUID sellerId = UUID.randomUUID();
        authenticate("seller-token", sellerId, CatalogActorRole.SELLER);

        mockMvc.perform(post("/api/v1/categories")
                        .header("Authorization", "Bearer seller-token")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"name":"Store","scope":"STORE"}
                                """))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.code").value("INVALID_REQUEST"));

        verify(categoryManagementService, never()).createStoreCategory(any(), any());
    }

    @Test
    void sellerCannotSupplyTargetSellerIdEvenWhenItMatchesTheJwtSubject() throws Exception {
        UUID sellerId = UUID.randomUUID();
        authenticate("seller-token", sellerId, CatalogActorRole.SELLER);

        mockMvc.perform(post("/api/v1/categories")
                        .header("Authorization", "Bearer seller-token")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(storeRequest("Store", UUID.randomUUID(), sellerId)))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.error.code").value("CAT_CATEGORY_UNAUTHORIZED"));

        verify(categoryManagementService, never()).createStoreCategory(any(), any());
    }

    @Test
    void adminCanCreateStoreCategoryForVerifiedTargetSeller() throws Exception {
        UUID adminId = UUID.randomUUID();
        UUID targetSellerId = UUID.randomUUID();
        UUID storeCategoryId = UUID.randomUUID();
        UUID globalCategoryId = UUID.randomUUID();
        authenticate("admin-token", adminId, CatalogActorRole.ADMIN);
        when(categoryManagementService.createStoreCategory(any(), any()))
                .thenReturn(storeCategory(storeCategoryId, targetSellerId, globalCategoryId, "Store"));

        mockMvc.perform(post("/api/v1/categories")
                        .header("Authorization", "Bearer admin-token")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(storeRequest("Store", globalCategoryId, targetSellerId)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.data.sellerId").value(targetSellerId.toString()));

        verify(categoryManagementService).createStoreCategory(
                argThat(actor -> actor.userId().equals(adminId) && actor.role() == CatalogActorRole.ADMIN),
                argThat(command -> targetSellerId.equals(command.targetSellerId())));
    }

    @Test
    void invalidAdminTargetSellerIsRejectedBeforeAnyCategoryIsReturned() throws Exception {
        UUID adminId = UUID.randomUUID();
        UUID targetSellerId = UUID.randomUUID();
        authenticate("admin-token", adminId, CatalogActorRole.ADMIN);
        doThrow(new BusinessException(CatalogErrorCode.TARGET_SELLER_INVALID))
                .when(categoryManagementService).createStoreCategory(any(), any());

        mockMvc.perform(post("/api/v1/categories")
                        .header("Authorization", "Bearer admin-token")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(storeRequest("Store", UUID.randomUUID(), targetSellerId)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.code").value("CAT_TARGET_SELLER_INVALID"));
    }

    @Test
    void adminCanApprovePendingMappingWithoutReturningAuditFields() throws Exception {
        UUID adminId = UUID.randomUUID();
        UUID storeCategoryId = UUID.randomUUID();
        UUID globalCategoryId = UUID.randomUUID();
        UUID currentRequestId = UUID.randomUUID();
        authenticate("admin-token", adminId, CatalogActorRole.ADMIN);
        when(categoryManagementService.reviewStoreCategoryMapping(any(), any()))
                .thenReturn(mapping(storeCategoryId, globalCategoryId, StoreCategoryGlobalMappingStatus.APPROVED, currentRequestId, "Taxonomy approved"));

        mockMvc.perform(post("/api/v1/category-mappings/{storeCategoryId}/reviews", storeCategoryId)
                        .header("Authorization", "Bearer admin-token")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"decision":"APPROVE","reason":"Taxonomy approved"}
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("APPROVED"))
                .andExpect(jsonPath("$.data.storeCategoryId").value(storeCategoryId.toString()))
                .andExpect(jsonPath("$.data.globalCategoryId").value(globalCategoryId.toString()))
                .andExpect(jsonPath("$.data.currentRequestId").value(currentRequestId.toString()))
                .andExpect(jsonPath("$.data.reviewedBy").exists())
                .andExpect(jsonPath("$.data.reviewedAt").exists())
                .andExpect(jsonPath("$.data.reviewReason").value("Taxonomy approved"));

        verify(categoryManagementService).reviewStoreCategoryMapping(
                argThat(actor -> actor.userId().equals(adminId) && actor.role() == CatalogActorRole.ADMIN),
                argThat(command -> command.storeCategoryId().equals(storeCategoryId)
                        && command.decision().name().equals("APPROVE")
                        && command.reason().equals("Taxonomy approved")));
    }

    @Test
    void adminCanApprovePendingMappingWithoutReason_returnsNullReviewReason() throws Exception {
        UUID adminId = UUID.randomUUID();
        UUID storeCategoryId = UUID.randomUUID();
        UUID globalCategoryId = UUID.randomUUID();
        UUID currentRequestId = UUID.randomUUID();
        authenticate("admin-token", adminId, CatalogActorRole.ADMIN);
        when(categoryManagementService.reviewStoreCategoryMapping(any(), any()))
                .thenReturn(mapping(storeCategoryId, globalCategoryId, StoreCategoryGlobalMappingStatus.APPROVED, currentRequestId, null));

        mockMvc.perform(post("/api/v1/category-mappings/{storeCategoryId}/reviews", storeCategoryId)
                        .header("Authorization", "Bearer admin-token")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"decision":"APPROVE"}
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("APPROVED"))
                .andExpect(jsonPath("$.data.currentRequestId").value(currentRequestId.toString()))
                .andExpect(jsonPath("$.data.reviewReason").isEmpty());
    }

    @Test
    void adminCanRejectPendingMapping() throws Exception {
        UUID adminId = UUID.randomUUID();
        UUID storeCategoryId = UUID.randomUUID();
        UUID globalCategoryId = UUID.randomUUID();
        UUID currentRequestId = UUID.randomUUID();
        authenticate("admin-token", adminId, CatalogActorRole.ADMIN);
        when(categoryManagementService.reviewStoreCategoryMapping(any(), any()))
                .thenReturn(mapping(storeCategoryId, globalCategoryId, StoreCategoryGlobalMappingStatus.REJECTED, currentRequestId, "Duplicate taxonomy"));

        mockMvc.perform(post("/api/v1/category-mappings/{storeCategoryId}/reviews", storeCategoryId)
                        .header("Authorization", "Bearer admin-token")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"decision":"REJECT","reason":"Duplicate taxonomy"}
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("REJECTED"))
                .andExpect(jsonPath("$.data.currentRequestId").value(currentRequestId.toString()))
                .andExpect(jsonPath("$.data.reviewedBy").exists())
                .andExpect(jsonPath("$.data.reviewedAt").exists())
                .andExpect(jsonPath("$.data.reviewReason").value("Duplicate taxonomy"));

        verify(categoryManagementService).reviewStoreCategoryMapping(any(),
                argThat(command -> command.decision().name().equals("REJECT")
                        && command.reason().equals("Duplicate taxonomy")));
    }

    @Test
    void sellerCannotReviewMapping() throws Exception {
        UUID sellerId = UUID.randomUUID();
        authenticate("seller-token", sellerId, CatalogActorRole.SELLER);
        doThrow(new BusinessException(CatalogErrorCode.UNAUTHORIZED_CATEGORY_ACCESS))
                .when(categoryManagementService).reviewStoreCategoryMapping(any(), any());

        mockMvc.perform(post("/api/v1/category-mappings/{storeCategoryId}/reviews", UUID.randomUUID())
                        .header("Authorization", "Bearer seller-token")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"decision":"REJECT","reason":"Not aligned"}
                                """))
                .andExpect(status().isForbidden());
    }

    @Test
    void guestCannotCreateOrReviewMappings() throws Exception {
        mockMvc.perform(post("/api/v1/categories")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(post("/api/v1/category-mappings/{storeCategoryId}/reviews", UUID.randomUUID())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void repeatedReviewReturnsConflict() throws Exception {
        UUID adminId = UUID.randomUUID();
        authenticate("admin-token", adminId, CatalogActorRole.ADMIN);
        doThrow(new BusinessException(CatalogErrorCode.CATEGORY_MAPPING_REVIEW_CONFLICT))
                .when(categoryManagementService).reviewStoreCategoryMapping(any(), any());

        mockMvc.perform(post("/api/v1/category-mappings/{storeCategoryId}/reviews", UUID.randomUUID())
                        .header("Authorization", "Bearer admin-token")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"decision":"REJECT","reason":"Already reviewed"}
                                """))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.error.code").value("CAT_CATEGORY_MAPPING_REVIEW_CONFLICT"));
    }

    @Test
    void adminCanApprovePendingMapping_withoutReason() throws Exception {
        UUID adminId = UUID.randomUUID();
        UUID storeCategoryId = UUID.randomUUID();
        UUID globalCategoryId = UUID.randomUUID();
        authenticate("admin-token", adminId, CatalogActorRole.ADMIN);
        when(categoryManagementService.reviewStoreCategoryMapping(any(), any()))
                .thenReturn(mapping(storeCategoryId, globalCategoryId, StoreCategoryGlobalMappingStatus.APPROVED));

        mockMvc.perform(post("/api/v1/category-mappings/{storeCategoryId}/reviews", storeCategoryId)
                        .header("Authorization", "Bearer admin-token")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"decision":"APPROVE"}
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("APPROVED"));

        verify(categoryManagementService).reviewStoreCategoryMapping(
                argThat(actor -> actor.userId().equals(adminId) && actor.role() == CatalogActorRole.ADMIN),
                argThat(command -> command.storeCategoryId().equals(storeCategoryId)
                        && command.decision().name().equals("APPROVE")
                        && command.reason() == null));
    }

    @Test
    void adminCanApprovePendingMapping_withNullReason() throws Exception {
        UUID adminId = UUID.randomUUID();
        UUID storeCategoryId = UUID.randomUUID();
        UUID globalCategoryId = UUID.randomUUID();
        authenticate("admin-token", adminId, CatalogActorRole.ADMIN);
        when(categoryManagementService.reviewStoreCategoryMapping(any(), any()))
                .thenReturn(mapping(storeCategoryId, globalCategoryId, StoreCategoryGlobalMappingStatus.APPROVED));

        mockMvc.perform(post("/api/v1/category-mappings/{storeCategoryId}/reviews", storeCategoryId)
                        .header("Authorization", "Bearer admin-token")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"decision":"APPROVE","reason":null}
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("APPROVED"));

        verify(categoryManagementService).reviewStoreCategoryMapping(
                argThat(actor -> actor.userId().equals(adminId) && actor.role() == CatalogActorRole.ADMIN),
                argThat(command -> command.storeCategoryId().equals(storeCategoryId)
                        && command.decision().name().equals("APPROVE")
                        && command.reason() == null));
    }

    @Test
    void adminReject_withoutReason_isRejectedBeforeTheService() throws Exception {
        UUID adminId = UUID.randomUUID();
        authenticate("admin-token", adminId, CatalogActorRole.ADMIN);

        mockMvc.perform(post("/api/v1/category-mappings/{storeCategoryId}/reviews", UUID.randomUUID())
                        .header("Authorization", "Bearer admin-token")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"decision":"REJECT"}
                                """))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.code").value("COMMON_VALIDATION"));

        verify(categoryManagementService, never()).reviewStoreCategoryMapping(any(), any());
    }

    @Test
    void adminReject_withNullReason_isRejectedBeforeTheService() throws Exception {
        UUID adminId = UUID.randomUUID();
        authenticate("admin-token", adminId, CatalogActorRole.ADMIN);

        mockMvc.perform(post("/api/v1/category-mappings/{storeCategoryId}/reviews", UUID.randomUUID())
                        .header("Authorization", "Bearer admin-token")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"decision":"REJECT","reason":null}
                                """))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.code").value("COMMON_VALIDATION"));

        verify(categoryManagementService, never()).reviewStoreCategoryMapping(any(), any());
    }

    @Test
    void adminReject_withEmptyReason_isRejectedBeforeTheService() throws Exception {
        UUID adminId = UUID.randomUUID();
        authenticate("admin-token", adminId, CatalogActorRole.ADMIN);

        mockMvc.perform(post("/api/v1/category-mappings/{storeCategoryId}/reviews", UUID.randomUUID())
                        .header("Authorization", "Bearer admin-token")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"decision":"REJECT","reason":""}
                                """))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.code").value("COMMON_VALIDATION"));

        verify(categoryManagementService, never()).reviewStoreCategoryMapping(any(), any());
    }

    @Test
    void adminReject_withBlankReason_isRejectedBeforeTheService() throws Exception {
        UUID adminId = UUID.randomUUID();
        authenticate("admin-token", adminId, CatalogActorRole.ADMIN);

        mockMvc.perform(post("/api/v1/category-mappings/{storeCategoryId}/reviews", UUID.randomUUID())
                        .header("Authorization", "Bearer admin-token")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"decision":"REJECT","reason":"   "}
                                """))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.code").value("COMMON_VALIDATION"));

        verify(categoryManagementService, never()).reviewStoreCategoryMapping(any(), any());
    }

    @Test
    void otherUsesTheStandardStoreCategoryFlow() throws Exception {
        UUID sellerId = UUID.randomUUID();
        UUID storeCategoryId = UUID.randomUUID();
        UUID globalCategoryId = UUID.randomUUID();
        authenticate("seller-token", sellerId, CatalogActorRole.SELLER);
        when(categoryManagementService.createStoreCategory(any(), any()))
                .thenReturn(storeCategory(storeCategoryId, sellerId, globalCategoryId, "Other"));

        mockMvc.perform(post("/api/v1/categories")
                        .header("Authorization", "Bearer seller-token")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(storeRequest("Other", globalCategoryId, null)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.data.name").value("Other"))
                .andExpect(jsonPath("$.data.mapping.status").value("PENDING"));

        verify(categoryManagementService).createStoreCategory(any(),
                argThat(command -> "Other".equals(command.name())));
    }

    @Test
    void sellerCanResubmitOwnRejectedMappingWithoutSupplyingAnOwner() throws Exception {
        UUID sellerId = UUID.randomUUID();
        UUID storeCategoryId = UUID.randomUUID();
        UUID globalCategoryId = UUID.randomUUID();
        authenticate("seller-token", sellerId, CatalogActorRole.SELLER);
        when(categoryManagementService.resubmitStoreCategoryMapping(any(), any()))
                .thenReturn(mapping(storeCategoryId, globalCategoryId, StoreCategoryGlobalMappingStatus.PENDING));

        mockMvc.perform(patch("/api/v1/category-mappings/{storeCategoryId}", storeCategoryId)
                        .header("Authorization", "Bearer seller-token")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"globalCategoryId":"%s","reason":"Corrected taxonomy"}
                                """.formatted(globalCategoryId)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.storeCategoryId").value(storeCategoryId.toString()))
                .andExpect(jsonPath("$.data.globalCategoryId").value(globalCategoryId.toString()))
                .andExpect(jsonPath("$.data.status").value("PENDING"))
                .andExpect(jsonPath("$.data.requestedBy").doesNotExist())
                .andExpect(jsonPath("$.data.reviewReason").doesNotExist());

        verify(categoryManagementService).resubmitStoreCategoryMapping(
                argThat(actor -> actor.userId().equals(sellerId) && actor.role() == CatalogActorRole.SELLER),
                argThat(command -> command.storeCategoryId().equals(storeCategoryId)
                        && command.globalCategoryId().equals(globalCategoryId)
                        && command.reason().equals("Corrected taxonomy")));
    }

    @Test
    void nonOwnerOrNonRejectedResubmissionIsRejectedByTheServiceContract() throws Exception {
        UUID sellerId = UUID.randomUUID();
        UUID storeCategoryId = UUID.randomUUID();
        authenticate("seller-token", sellerId, CatalogActorRole.SELLER);
        doThrow(new BusinessException(CatalogErrorCode.UNAUTHORIZED_CATEGORY_ACCESS))
                .when(categoryManagementService).resubmitStoreCategoryMapping(any(), any());

        mockMvc.perform(patch("/api/v1/category-mappings/{storeCategoryId}", storeCategoryId)
                        .header("Authorization", "Bearer seller-token")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"globalCategoryId":"%s","reason":"Retry"}
                                """.formatted(UUID.randomUUID())))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.error.code").value("CAT_CATEGORY_UNAUTHORIZED"));

        doThrow(new BusinessException(CatalogErrorCode.CATEGORY_MAPPING_REVIEW_CONFLICT))
                .when(categoryManagementService).resubmitStoreCategoryMapping(any(), any());
        mockMvc.perform(patch("/api/v1/category-mappings/{storeCategoryId}", storeCategoryId)
                        .header("Authorization", "Bearer seller-token")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"globalCategoryId":"%s","reason":"Retry"}
                                """.formatted(UUID.randomUUID())))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.error.code").value("CAT_CATEGORY_MAPPING_REVIEW_CONFLICT"));
    }

    @Test
    void incompatibleChildHierarchyUsesTheBusinessValidationResponseRatherThanCommonInternal() throws Exception {
        UUID sellerId = UUID.randomUUID();
        UUID storeCategoryId = UUID.randomUUID();
        authenticate("seller-token", sellerId, CatalogActorRole.SELLER);
        doThrow(new BusinessException(CatalogErrorCode.CATEGORY_HIERARCHY_INVALID))
                .when(categoryManagementService).resubmitStoreCategoryMapping(any(), any());

        mockMvc.perform(patch("/api/v1/category-mappings/{storeCategoryId}", storeCategoryId)
                        .header("Authorization", "Bearer seller-token")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"globalCategoryId":"%s","reason":"Invalid parent move"}
                                """.formatted(UUID.randomUUID())))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.code").value("CAT_CATEGORY_HIERARCHY_INVALID"));
    }

    @Test
    void guestCannotResubmitAndBlankReasonIsRejectedBeforeTheService() throws Exception {
        UUID storeCategoryId = UUID.randomUUID();
        mockMvc.perform(patch("/api/v1/category-mappings/{storeCategoryId}", storeCategoryId)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isUnauthorized());

        UUID sellerId = UUID.randomUUID();
        authenticate("seller-token", sellerId, CatalogActorRole.SELLER);
        mockMvc.perform(patch("/api/v1/category-mappings/{storeCategoryId}", storeCategoryId)
                        .header("Authorization", "Bearer seller-token")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"globalCategoryId":"%s","reason":"   "}
                                """.formatted(UUID.randomUUID())))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.code").value("COMMON_VALIDATION"));

        verify(categoryManagementService, never()).resubmitStoreCategoryMapping(any(), any());
    }

    @Test
    void sellerCanDeleteOwnStoreCategoryViaCategoriesEndpoint() throws Exception {
        UUID sellerId = UUID.randomUUID();
        UUID categoryId = UUID.randomUUID();
        authenticate("seller-token", sellerId, CatalogActorRole.SELLER);

        mockMvc.perform(delete("/api/v1/categories/{id}", categoryId)
                        .header("Authorization", "Bearer seller-token"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true));

        verify(categoryManagementService).deleteSellerCategory(
                argThat(actor -> actor.userId().equals(sellerId) && actor.role() == CatalogActorRole.SELLER),
                eq(categoryId));
        verify(categoryManagementService, never()).deleteCategory(any(), any());
    }

    @Test
    void sellerDeleteCategoryReturnsConflictWhenCategoryHasProducts() throws Exception {
        UUID sellerId = UUID.randomUUID();
        UUID categoryId = UUID.randomUUID();
        authenticate("seller-token", sellerId, CatalogActorRole.SELLER);
        doThrow(new BusinessException(CatalogErrorCode.CATEGORY_DELETE_CONFLICT,
                "Category has associated products and cannot be deleted"))
                .when(categoryManagementService).deleteSellerCategory(any(), eq(categoryId));

        mockMvc.perform(delete("/api/v1/categories/{id}", categoryId)
                        .header("Authorization", "Bearer seller-token"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.error.code").value("CAT_CATEGORY_DELETE_CONFLICT"));
    }

    @Test
    void sellerDeleteCategoryReturnsForbiddenWhenNotOwnerOrGlobalScope() throws Exception {
        UUID sellerId = UUID.randomUUID();
        UUID categoryId = UUID.randomUUID();
        authenticate("seller-token", sellerId, CatalogActorRole.SELLER);
        doThrow(new BusinessException(CatalogErrorCode.UNAUTHORIZED_CATEGORY_ACCESS,
                "SELLER can only delete their own STORE categories"))
                .when(categoryManagementService).deleteSellerCategory(any(), eq(categoryId));

        mockMvc.perform(delete("/api/v1/categories/{id}", categoryId)
                        .header("Authorization", "Bearer seller-token"))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.error.code").value("CAT_CATEGORY_UNAUTHORIZED"));
    }

    @Test
    void sellerDeleteCategoryReturnsNotFoundWhenCategoryMissing() throws Exception {
        UUID sellerId = UUID.randomUUID();
        UUID categoryId = UUID.randomUUID();
        authenticate("seller-token", sellerId, CatalogActorRole.SELLER);
        doThrow(new BusinessException(CatalogErrorCode.CATEGORY_NOT_FOUND, "Category not found"))
                .when(categoryManagementService).deleteSellerCategory(any(), eq(categoryId));

        mockMvc.perform(delete("/api/v1/categories/{id}", categoryId)
                        .header("Authorization", "Bearer seller-token"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.error.code").value("CAT_CATEGORY_NOT_FOUND"));
    }

    @Test
    void adminCanDeleteGlobalCategoryViaCategoriesEndpoint() throws Exception {
        UUID adminId = UUID.randomUUID();
        UUID categoryId = UUID.randomUUID();
        authenticate("admin-token", adminId, CatalogActorRole.ADMIN);

        mockMvc.perform(delete("/api/v1/categories/{id}", categoryId)
                        .header("Authorization", "Bearer admin-token"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true));

        verify(categoryManagementService).deleteCategory(
                argThat(actor -> actor.userId().equals(adminId) && actor.role() == CatalogActorRole.ADMIN),
                eq(categoryId));
        verify(categoryManagementService, never()).deleteSellerCategory(any(), any());
    }

    @Test
    void buyerCannotDeleteCategoryViaCategoriesEndpoint() throws Exception {
        UUID buyerId = UUID.randomUUID();
        UUID categoryId = UUID.randomUUID();
        authenticate("buyer-token", buyerId, CatalogActorRole.BUYER);

        mockMvc.perform(delete("/api/v1/categories/{id}", categoryId)
                        .header("Authorization", "Bearer buyer-token"))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.error.code").value("CAT_CATEGORY_UNAUTHORIZED"));

        verify(categoryManagementService, never()).deleteSellerCategory(any(), any());
        verify(categoryManagementService, never()).deleteCategory(any(), any());
    }

    @Test
    void guestCannotDeleteCategoryViaCategoriesEndpoint() throws Exception {
        UUID categoryId = UUID.randomUUID();

        mockMvc.perform(delete("/api/v1/categories/{id}", categoryId))
                .andExpect(status().isUnauthorized());

        verify(categoryManagementService, never()).deleteSellerCategory(any(), any());
        verify(categoryManagementService, never()).deleteCategory(any(), any());
    }

    @Test
    void deleteCategoryWithInvalidUuidReturnsBadRequest() throws Exception {
        UUID sellerId = UUID.randomUUID();
        authenticate("seller-token", sellerId, CatalogActorRole.SELLER);

        mockMvc.perform(delete("/api/v1/categories/{id}", "not-a-uuid")
                        .header("Authorization", "Bearer seller-token"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.success").value(false));

        verify(categoryManagementService, never()).deleteSellerCategory(any(), any());
        verify(categoryManagementService, never()).deleteCategory(any(), any());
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

    private String storeRequest(String name, UUID globalCategoryId, UUID targetSellerId) {
        String target = targetSellerId == null ? "" : ",\"targetSellerId\":\"" + targetSellerId + "\"";
        return "{\"name\":\"%s\",\"scope\":\"STORE\",\"globalCategoryId\":\"%s\"%s}"
                .formatted(name, globalCategoryId, target);
    }

    private ManagedCategoryResponse globalCategory(UUID id, String name) {
        return new ManagedCategoryResponse(id, name, null, 1, CategoryScope.GLOBAL, null, "ACTIVE", null);
    }

    private ManagedCategoryResponse storeCategory(UUID id, UUID sellerId, UUID globalCategoryId, String name) {
        return new ManagedCategoryResponse(id, name, null, 1, CategoryScope.STORE, sellerId, "ACTIVE",
                mapping(id, globalCategoryId, StoreCategoryGlobalMappingStatus.PENDING));
    }

    private StoreCategoryMappingResponse mapping(
            UUID storeCategoryId,
            UUID globalCategoryId,
            StoreCategoryGlobalMappingStatus status
    ) {
        return mapping(storeCategoryId, globalCategoryId, status, UUID.randomUUID(), null);
    }

    private StoreCategoryMappingResponse mapping(
            UUID storeCategoryId,
            UUID globalCategoryId,
            StoreCategoryGlobalMappingStatus status,
            UUID requestId,
            String reason
    ) {
        return new StoreCategoryMappingResponse(
                storeCategoryId,
                globalCategoryId,
                status,
                UUID.randomUUID(),
                Instant.now(),
                status == StoreCategoryGlobalMappingStatus.PENDING ? null : UUID.randomUUID(),
                status == StoreCategoryGlobalMappingStatus.PENDING ? null : Instant.now(),
                reason,
                1L,
                requestId
        );
    }
}
