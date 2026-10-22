package com.nexus.catalog.interfaces.rest;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.argThat;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.nexus.catalog.application.dto.response.ManagedCategoryResponse;
import com.nexus.catalog.application.security.CategoryManagementActor;
import com.nexus.catalog.application.service.CategoryManagementService;
import com.nexus.catalog.domain.model.CatalogActorRole;
import com.nexus.catalog.domain.model.CategoryScope;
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

@WebMvcTest(controllers = AdminCategoryController.class)
@Import({SecurityConfig.class, GlobalExceptionHandler.class})
class AdminCategoryControllerSecurityTest {

    @Autowired
    private MockMvc mockMvc;

    @MockBean
    private CategoryManagementService categoryManagementService;

    @MockBean
    private CategoryManagementActorResolver actorResolver;

    @MockBean
    private JwtDecoder jwtDecoder;

    @Test
    void adminCanCreateGlobalCategoryWithoutExplicitScope() throws Exception {
        UUID adminId = UUID.randomUUID();
        UUID categoryId = UUID.randomUUID();
        authenticate("admin-token", adminId, CatalogActorRole.ADMIN);
        when(categoryManagementService.createGlobalCategory(any(), any()))
                .thenReturn(globalCategory(categoryId, "Electronics", null, 1));

        mockMvc.perform(post("/api/v1/admin/categories")
                        .header("Authorization", "Bearer admin-token")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"name":"Electronics"}
                                """))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.id").value(categoryId.toString()))
                .andExpect(jsonPath("$.data.name").value("Electronics"))
                .andExpect(jsonPath("$.data.scope").value("GLOBAL"))
                .andExpect(jsonPath("$.data.level").value(1))
                .andExpect(jsonPath("$.data.parentId").doesNotExist());

        verify(categoryManagementService).createGlobalCategory(
                argThat(actor -> actor.userId().equals(adminId) && actor.role() == CatalogActorRole.ADMIN),
                argThat(command -> "Electronics".equals(command.name()) && command.parentId() == null));
    }

    @Test
    void adminCanCreateGlobalCategoryWithExplicitGlobalScope() throws Exception {
        UUID adminId = UUID.randomUUID();
        UUID categoryId = UUID.randomUUID();
        authenticate("admin-token", adminId, CatalogActorRole.ADMIN);
        when(categoryManagementService.createGlobalCategory(any(), any()))
                .thenReturn(globalCategory(categoryId, "Fashion", null, 1));

        mockMvc.perform(post("/api/v1/admin/categories")
                        .header("Authorization", "Bearer admin-token")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"name":"Fashion","scope":"GLOBAL"}
                                """))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.id").value(categoryId.toString()))
                .andExpect(jsonPath("$.data.scope").value("GLOBAL"));

        verify(categoryManagementService).createGlobalCategory(
                argThat(actor -> actor.userId().equals(adminId) && actor.role() == CatalogActorRole.ADMIN),
                argThat(command -> "Fashion".equals(command.name()) && command.parentId() == null));
    }

    @Test
    void adminCanCreateSubcategoryUnderValidParent() throws Exception {
        UUID adminId = UUID.randomUUID();
        UUID parentId = UUID.randomUUID();
        UUID childId = UUID.randomUUID();
        authenticate("admin-token", adminId, CatalogActorRole.ADMIN);
        when(categoryManagementService.createGlobalCategory(any(), any()))
                .thenReturn(globalCategory(childId, "Smartphones", parentId, 2));

        mockMvc.perform(post("/api/v1/admin/categories")
                        .header("Authorization", "Bearer admin-token")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"name":"Smartphones","parentId":"%s"}
                                """.formatted(parentId)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.id").value(childId.toString()))
                .andExpect(jsonPath("$.data.parentId").value(parentId.toString()))
                .andExpect(jsonPath("$.data.level").value(2));

        verify(categoryManagementService).createGlobalCategory(
                argThat(actor -> actor.userId().equals(adminId) && actor.role() == CatalogActorRole.ADMIN),
                argThat(command -> "Smartphones".equals(command.name()) && parentId.equals(command.parentId())));
    }

    @Test
    void sellerCannotCreateCategoryOnAdminEndpoint() throws Exception {
        UUID sellerId = UUID.randomUUID();
        authenticate("seller-token", sellerId, CatalogActorRole.SELLER);

        mockMvc.perform(post("/api/v1/admin/categories")
                        .header("Authorization", "Bearer seller-token")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"name":"Seller Attempt"}
                                """))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.error.code").value("CAT_CATEGORY_UNAUTHORIZED"));

        verify(categoryManagementService, never()).createGlobalCategory(any(), any());
    }

    @Test
    void buyerCannotCreateCategoryOnAdminEndpoint() throws Exception {
        UUID buyerId = UUID.randomUUID();
        authenticate("buyer-token", buyerId, CatalogActorRole.BUYER);

        mockMvc.perform(post("/api/v1/admin/categories")
                        .header("Authorization", "Bearer buyer-token")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"name":"Buyer Attempt"}
                                """))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.error.code").value("CAT_CATEGORY_UNAUTHORIZED"));

        verify(categoryManagementService, never()).createGlobalCategory(any(), any());
    }

    @Test
    void unauthenticatedRequestRejected() throws Exception {
        mockMvc.perform(post("/api/v1/admin/categories")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"name":"No Auth"}
                                """))
                .andExpect(status().isUnauthorized());

        verify(categoryManagementService, never()).createGlobalCategory(any(), any());
    }

    @Test
    void blankNameRejectedWithValidationException() throws Exception {
        UUID adminId = UUID.randomUUID();
        authenticate("admin-token", adminId, CatalogActorRole.ADMIN);

        mockMvc.perform(post("/api/v1/admin/categories")
                        .header("Authorization", "Bearer admin-token")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"name":"   "}
                                """))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.error.code").value("COMMON_VALIDATION"));

        verify(categoryManagementService, never()).createGlobalCategory(any(), any());
    }

    @Test
    void storeScopeRejectedOnAdminEndpoint() throws Exception {
        UUID adminId = UUID.randomUUID();
        authenticate("admin-token", adminId, CatalogActorRole.ADMIN);

        mockMvc.perform(post("/api/v1/admin/categories")
                        .header("Authorization", "Bearer admin-token")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"name":"Store In Admin","scope":"STORE"}
                                """))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.error.code").value("INVALID_REQUEST"));

        verify(categoryManagementService, never()).createGlobalCategory(any(), any());
    }

    @Test
    void invalidScopeStringRejected() throws Exception {
        UUID adminId = UUID.randomUUID();
        authenticate("admin-token", adminId, CatalogActorRole.ADMIN);

        mockMvc.perform(post("/api/v1/admin/categories")
                        .header("Authorization", "Bearer admin-token")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"name":"Invalid Scope","scope":"NOT_VALID"}
                                """))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.error.code").value("INVALID_REQUEST"));

        verify(categoryManagementService, never()).createGlobalCategory(any(), any());
    }

    @Test
    void serviceHierarchyDepthExceededReturnsBadRequest() throws Exception {
        UUID adminId = UUID.randomUUID();
        UUID parentId = UUID.randomUUID();
        authenticate("admin-token", adminId, CatalogActorRole.ADMIN);
        doThrow(new BusinessException(CatalogErrorCode.CATEGORY_HIERARCHY_INVALID,
                "Category hierarchy exceeds the supported depth"))
                .when(categoryManagementService).createGlobalCategory(any(), any());

        mockMvc.perform(post("/api/v1/admin/categories")
                        .header("Authorization", "Bearer admin-token")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"name":"Level 4","parentId":"%s"}
                                """.formatted(parentId)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.error.code").value("CAT_CATEGORY_HIERARCHY_INVALID"));
    }

    @Test
    void parentNotFoundReturns404() throws Exception {
        UUID adminId = UUID.randomUUID();
        UUID missingParentId = UUID.randomUUID();
        authenticate("admin-token", adminId, CatalogActorRole.ADMIN);
        doThrow(new BusinessException(CatalogErrorCode.CATEGORY_NOT_FOUND, "Category not found"))
                .when(categoryManagementService).createGlobalCategory(any(), any());

        mockMvc.perform(post("/api/v1/admin/categories")
                        .header("Authorization", "Bearer admin-token")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"name":"Orphan","parentId":"%s"}
                                """.formatted(missingParentId)))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.error.code").value("CAT_CATEGORY_NOT_FOUND"));
    }

    // =========================================================================
    // F29 — PATCH /api/v1/admin/categories/{id} TESTS
    // =========================================================================

    @Test
    void adminCanUpdateCategoryNameWithoutChangingParent() throws Exception {
        UUID adminId = UUID.randomUUID();
        UUID categoryId = UUID.randomUUID();
        authenticate("admin-token", adminId, CatalogActorRole.ADMIN);
        when(categoryManagementService.updateCategory(any(), any()))
                .thenReturn(globalCategory(categoryId, "Updated Name", null, 1));

        mockMvc.perform(patch("/api/v1/admin/categories/{id}", categoryId)
                        .header("Authorization", "Bearer admin-token")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"name":"Updated Name"}
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.id").value(categoryId.toString()))
                .andExpect(jsonPath("$.data.name").value("Updated Name"));

        verify(categoryManagementService).updateCategory(
                argThat(actor -> actor.userId().equals(adminId) && actor.role() == CatalogActorRole.ADMIN),
                argThat(command -> command.categoryId().equals(categoryId)
                        && "Updated Name".equals(command.name())
                        && command.nameSpecified()
                        && !command.parentIdSpecified()));
    }

    @Test
    void adminCanMoveCategoryToAnotherParent() throws Exception {
        UUID adminId = UUID.randomUUID();
        UUID categoryId = UUID.randomUUID();
        UUID targetParentId = UUID.randomUUID();
        authenticate("admin-token", adminId, CatalogActorRole.ADMIN);
        when(categoryManagementService.updateCategory(any(), any()))
                .thenReturn(globalCategory(categoryId, "Category", targetParentId, 2));

        mockMvc.perform(patch("/api/v1/admin/categories/{id}", categoryId)
                        .header("Authorization", "Bearer admin-token")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"parentId":"%s"}
                                """.formatted(targetParentId)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.id").value(categoryId.toString()))
                .andExpect(jsonPath("$.data.parentId").value(targetParentId.toString()))
                .andExpect(jsonPath("$.data.level").value(2));

        verify(categoryManagementService).updateCategory(
                argThat(actor -> actor.userId().equals(adminId) && actor.role() == CatalogActorRole.ADMIN),
                argThat(command -> command.categoryId().equals(categoryId)
                        && !command.nameSpecified()
                        && command.parentIdSpecified()
                        && targetParentId.equals(command.parentId())));
    }

    @Test
    void adminCanMoveCategoryToRootWithExplicitNullParentId() throws Exception {
        UUID adminId = UUID.randomUUID();
        UUID categoryId = UUID.randomUUID();
        authenticate("admin-token", adminId, CatalogActorRole.ADMIN);
        when(categoryManagementService.updateCategory(any(), any()))
                .thenReturn(globalCategory(categoryId, "Category", null, 1));

        mockMvc.perform(patch("/api/v1/admin/categories/{id}", categoryId)
                        .header("Authorization", "Bearer admin-token")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"parentId":null}
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.id").value(categoryId.toString()))
                .andExpect(jsonPath("$.data.parentId").doesNotExist())
                .andExpect(jsonPath("$.data.level").value(1));

        verify(categoryManagementService).updateCategory(
                argThat(actor -> actor.userId().equals(adminId) && actor.role() == CatalogActorRole.ADMIN),
                argThat(command -> command.categoryId().equals(categoryId)
                        && !command.nameSpecified()
                        && command.parentIdSpecified()
                        && command.parentId() == null));
    }

    @Test
    void adminCanUpdateBothNameAndParent() throws Exception {
        UUID adminId = UUID.randomUUID();
        UUID categoryId = UUID.randomUUID();
        UUID targetParentId = UUID.randomUUID();
        authenticate("admin-token", adminId, CatalogActorRole.ADMIN);
        when(categoryManagementService.updateCategory(any(), any()))
                .thenReturn(globalCategory(categoryId, "Brand New Name", targetParentId, 2));

        mockMvc.perform(patch("/api/v1/admin/categories/{id}", categoryId)
                        .header("Authorization", "Bearer admin-token")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"name":"Brand New Name","parentId":"%s"}
                                """.formatted(targetParentId)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.id").value(categoryId.toString()))
                .andExpect(jsonPath("$.data.name").value("Brand New Name"))
                .andExpect(jsonPath("$.data.parentId").value(targetParentId.toString()));

        verify(categoryManagementService).updateCategory(
                argThat(actor -> actor.userId().equals(adminId) && actor.role() == CatalogActorRole.ADMIN),
                argThat(command -> command.categoryId().equals(categoryId)
                        && "Brand New Name".equals(command.name())
                        && command.nameSpecified()
                        && command.parentIdSpecified()
                        && targetParentId.equals(command.parentId())));
    }

    @Test
    void emptyBodySucceedsWithNoOp() throws Exception {
        UUID adminId = UUID.randomUUID();
        UUID categoryId = UUID.randomUUID();
        authenticate("admin-token", adminId, CatalogActorRole.ADMIN);
        when(categoryManagementService.updateCategory(any(), any()))
                .thenReturn(globalCategory(categoryId, "Unchanged", null, 1));

        mockMvc.perform(patch("/api/v1/admin/categories/{id}", categoryId)
                        .header("Authorization", "Bearer admin-token")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true));

        verify(categoryManagementService).updateCategory(
                argThat(actor -> actor.userId().equals(adminId) && actor.role() == CatalogActorRole.ADMIN),
                argThat(command -> command.categoryId().equals(categoryId)
                        && !command.nameSpecified()
                        && !command.parentIdSpecified()));
    }

    @Test
    void blankNameReturnsBadRequest() throws Exception {
        UUID adminId = UUID.randomUUID();
        UUID categoryId = UUID.randomUUID();
        authenticate("admin-token", adminId, CatalogActorRole.ADMIN);

        mockMvc.perform(patch("/api/v1/admin/categories/{id}", categoryId)
                        .header("Authorization", "Bearer admin-token")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"name":"   "}
                                """))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.error.code").value("INVALID_REQUEST"));

        verify(categoryManagementService, never()).updateCategory(any(), any());
    }

    @Test
    void nullNameReturnsBadRequest() throws Exception {
        UUID adminId = UUID.randomUUID();
        UUID categoryId = UUID.randomUUID();
        authenticate("admin-token", adminId, CatalogActorRole.ADMIN);

        mockMvc.perform(patch("/api/v1/admin/categories/{id}", categoryId)
                        .header("Authorization", "Bearer admin-token")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"name":null}
                                """))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.error.code").value("INVALID_REQUEST"));

        verify(categoryManagementService, never()).updateCategory(any(), any());
    }

    @Test
    void nameExceedingMaxCharsReturnsBadRequest() throws Exception {
        UUID adminId = UUID.randomUUID();
        UUID categoryId = UUID.randomUUID();
        authenticate("admin-token", adminId, CatalogActorRole.ADMIN);

        mockMvc.perform(patch("/api/v1/admin/categories/{id}", categoryId)
                        .header("Authorization", "Bearer admin-token")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"name":"%s"}
                                """.formatted("A".repeat(151))))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.error.code").value("INVALID_REQUEST"));

        verify(categoryManagementService, never()).updateCategory(any(), any());
    }

    @Test
    void invalidParentIdFormatReturnsBadRequest() throws Exception {
        UUID adminId = UUID.randomUUID();
        UUID categoryId = UUID.randomUUID();
        authenticate("admin-token", adminId, CatalogActorRole.ADMIN);

        mockMvc.perform(patch("/api/v1/admin/categories/{id}", categoryId)
                        .header("Authorization", "Bearer admin-token")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"parentId":"not-a-uuid"}
                                """))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.error.code").value("INVALID_REQUEST"));

        verify(categoryManagementService, never()).updateCategory(any(), any());
    }

    @Test
    void sellerCannotPatchCategory() throws Exception {
        UUID sellerId = UUID.randomUUID();
        UUID categoryId = UUID.randomUUID();
        authenticate("seller-token", sellerId, CatalogActorRole.SELLER);

        mockMvc.perform(patch("/api/v1/admin/categories/{id}", categoryId)
                        .header("Authorization", "Bearer seller-token")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"name":"Hacked Name"}
                                """))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.error.code").value("CAT_CATEGORY_UNAUTHORIZED"));

        verify(categoryManagementService, never()).updateCategory(any(), any());
    }

    @Test
    void buyerCannotPatchCategory() throws Exception {
        UUID buyerId = UUID.randomUUID();
        UUID categoryId = UUID.randomUUID();
        authenticate("buyer-token", buyerId, CatalogActorRole.BUYER);

        mockMvc.perform(patch("/api/v1/admin/categories/{id}", categoryId)
                        .header("Authorization", "Bearer buyer-token")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"name":"Hacked Name"}
                                """))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.error.code").value("CAT_CATEGORY_UNAUTHORIZED"));

        verify(categoryManagementService, never()).updateCategory(any(), any());
    }

    @Test
    void unauthenticatedPatchRejected() throws Exception {
        UUID categoryId = UUID.randomUUID();

        mockMvc.perform(patch("/api/v1/admin/categories/{id}", categoryId)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"name":"No Auth"}
                                """))
                .andExpect(status().isUnauthorized());

        verify(categoryManagementService, never()).updateCategory(any(), any());
    }

    @Test
    void categoryNotFoundReturns404OnPatch() throws Exception {
        UUID adminId = UUID.randomUUID();
        UUID missingId = UUID.randomUUID();
        authenticate("admin-token", adminId, CatalogActorRole.ADMIN);
        doThrow(new BusinessException(CatalogErrorCode.CATEGORY_NOT_FOUND, "Category not found"))
                .when(categoryManagementService).updateCategory(any(), any());

        mockMvc.perform(patch("/api/v1/admin/categories/{id}", missingId)
                        .header("Authorization", "Bearer admin-token")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"name":"Missing"}
                                """))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.error.code").value("CAT_CATEGORY_NOT_FOUND"));
    }

    @Test
    void selfParentReturnsBadRequestOnPatch() throws Exception {
        UUID adminId = UUID.randomUUID();
        UUID categoryId = UUID.randomUUID();
        authenticate("admin-token", adminId, CatalogActorRole.ADMIN);
        doThrow(new BusinessException(CatalogErrorCode.CATEGORY_HIERARCHY_INVALID, "Category cannot be its own parent"))
                .when(categoryManagementService).updateCategory(any(), any());

        mockMvc.perform(patch("/api/v1/admin/categories/{id}", categoryId)
                        .header("Authorization", "Bearer admin-token")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"parentId":"%s"}
                                """.formatted(categoryId)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.error.code").value("CAT_CATEGORY_HIERARCHY_INVALID"));
    }

    @Test
    void circularHierarchyReturnsBadRequestOnPatch() throws Exception {
        UUID adminId = UUID.randomUUID();
        UUID categoryId = UUID.randomUUID();
        UUID childId = UUID.randomUUID();
        authenticate("admin-token", adminId, CatalogActorRole.ADMIN);
        doThrow(new BusinessException(CatalogErrorCode.CATEGORY_HIERARCHY_INVALID,
                "Category cannot be moved into its own descendant"))
                .when(categoryManagementService).updateCategory(any(), any());

        mockMvc.perform(patch("/api/v1/admin/categories/{id}", categoryId)
                        .header("Authorization", "Bearer admin-token")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"parentId":"%s"}
                                """.formatted(childId)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.error.code").value("CAT_CATEGORY_HIERARCHY_INVALID"));
    }

    @Test
    void depthExceededReturnsBadRequestOnPatch() throws Exception {
        UUID adminId = UUID.randomUUID();
        UUID categoryId = UUID.randomUUID();
        UUID deepParentId = UUID.randomUUID();
        authenticate("admin-token", adminId, CatalogActorRole.ADMIN);
        doThrow(new BusinessException(CatalogErrorCode.CATEGORY_HIERARCHY_INVALID,
                "Category hierarchy exceeds the supported depth"))
                .when(categoryManagementService).updateCategory(any(), any());

        mockMvc.perform(patch("/api/v1/admin/categories/{id}", categoryId)
                        .header("Authorization", "Bearer admin-token")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"parentId":"%s"}
                                """.formatted(deepParentId)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.error.code").value("CAT_CATEGORY_HIERARCHY_INVALID"));
    }

    @Test
    void crossScopeMoveReturnsBadRequestOnPatch() throws Exception {
        UUID adminId = UUID.randomUUID();
        UUID categoryId = UUID.randomUUID();
        UUID storeParentId = UUID.randomUUID();
        authenticate("admin-token", adminId, CatalogActorRole.ADMIN);
        doThrow(new BusinessException(CatalogErrorCode.UNAUTHORIZED_CATEGORY_ACCESS,
                "Target parent category must have GLOBAL scope"))
                .when(categoryManagementService).updateCategory(any(), any());

        mockMvc.perform(patch("/api/v1/admin/categories/{id}", categoryId)
                        .header("Authorization", "Bearer admin-token")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"parentId":"%s"}
                                """.formatted(storeParentId)))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.error.code").value("CAT_CATEGORY_UNAUTHORIZED"));
    }

    @Test
    void adminPatchRejectsUpdatingStoreCategory() throws Exception {
        UUID adminId = UUID.randomUUID();
        UUID storeCategoryId = UUID.randomUUID();
        authenticate("admin-token", adminId, CatalogActorRole.ADMIN);
        doThrow(new BusinessException(CatalogErrorCode.UNAUTHORIZED_CATEGORY_ACCESS,
                "Admin category management only applies to GLOBAL categories"))
                .when(categoryManagementService).updateCategory(any(), any());

        mockMvc.perform(patch("/api/v1/admin/categories/{id}", storeCategoryId)
                        .header("Authorization", "Bearer admin-token")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"name":"Attempt to update Store Cat"}
                                """))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.error.code").value("CAT_CATEGORY_UNAUTHORIZED"));
    }

    @Test
    void adminCanDeleteCategorySuccessfully() throws Exception {
        UUID adminId = UUID.randomUUID();
        UUID categoryId = UUID.randomUUID();
        authenticate("admin-token", adminId, CatalogActorRole.ADMIN);

        mockMvc.perform(delete("/api/v1/admin/categories/{id}", categoryId)
                        .header("Authorization", "Bearer admin-token"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true));

        verify(categoryManagementService).deleteCategory(
                argThat(actor -> actor.userId().equals(adminId) && actor.role() == CatalogActorRole.ADMIN),
                org.mockito.ArgumentMatchers.eq(categoryId));
    }

    @Test
    void sellerCannotDeleteCategory() throws Exception {
        UUID sellerId = UUID.randomUUID();
        UUID categoryId = UUID.randomUUID();
        authenticate("seller-token", sellerId, CatalogActorRole.SELLER);

        mockMvc.perform(delete("/api/v1/admin/categories/{id}", categoryId)
                        .header("Authorization", "Bearer seller-token"))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.error.code").value("CAT_CATEGORY_UNAUTHORIZED"));

        verify(categoryManagementService, never()).deleteCategory(any(), any());
    }

    @Test
    void buyerCannotDeleteCategory() throws Exception {
        UUID buyerId = UUID.randomUUID();
        UUID categoryId = UUID.randomUUID();
        authenticate("buyer-token", buyerId, CatalogActorRole.BUYER);

        mockMvc.perform(delete("/api/v1/admin/categories/{id}", categoryId)
                        .header("Authorization", "Bearer buyer-token"))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.error.code").value("CAT_CATEGORY_UNAUTHORIZED"));

        verify(categoryManagementService, never()).deleteCategory(any(), any());
    }

    @Test
    void unauthenticatedCannotDeleteCategory() throws Exception {
        UUID categoryId = UUID.randomUUID();

        mockMvc.perform(delete("/api/v1/admin/categories/{id}", categoryId))
                .andExpect(status().isUnauthorized());

        verify(categoryManagementService, never()).deleteCategory(any(), any());
    }

    @Test
    void deleteCategoryWithInvalidUuidReturnsBadRequest() throws Exception {
        UUID adminId = UUID.randomUUID();
        authenticate("admin-token", adminId, CatalogActorRole.ADMIN);

        mockMvc.perform(delete("/api/v1/admin/categories/{id}", "not-a-valid-uuid")
                        .header("Authorization", "Bearer admin-token"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.success").value(false));

        verify(categoryManagementService, never()).deleteCategory(any(), any());
    }

    @Test
    void deleteCategoryReturnsNotFoundWhenCategoryDoesNotExist() throws Exception {
        UUID adminId = UUID.randomUUID();
        UUID categoryId = UUID.randomUUID();
        authenticate("admin-token", adminId, CatalogActorRole.ADMIN);
        doThrow(new BusinessException(CatalogErrorCode.CATEGORY_NOT_FOUND, "Category not found"))
                .when(categoryManagementService).deleteCategory(any(), any());

        mockMvc.perform(delete("/api/v1/admin/categories/{id}", categoryId)
                        .header("Authorization", "Bearer admin-token"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.error.code").value("CAT_CATEGORY_NOT_FOUND"));
    }

    @Test
    void deleteCategoryReturnsForbiddenWhenCategoryIsStoreScope() throws Exception {
        UUID adminId = UUID.randomUUID();
        UUID categoryId = UUID.randomUUID();
        authenticate("admin-token", adminId, CatalogActorRole.ADMIN);
        doThrow(new BusinessException(CatalogErrorCode.UNAUTHORIZED_CATEGORY_ACCESS,
                "Admin category management only applies to GLOBAL categories"))
                .when(categoryManagementService).deleteCategory(any(), any());

        mockMvc.perform(delete("/api/v1/admin/categories/{id}", categoryId)
                        .header("Authorization", "Bearer admin-token"))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.error.code").value("CAT_CATEGORY_UNAUTHORIZED"));
    }

    @Test
    void deleteCategoryReturnsConflictWhenCategoryHasActiveChildren() throws Exception {
        UUID adminId = UUID.randomUUID();
        UUID categoryId = UUID.randomUUID();
        authenticate("admin-token", adminId, CatalogActorRole.ADMIN);
        doThrow(new BusinessException(CatalogErrorCode.CATEGORY_DELETE_CONFLICT,
                "Category cannot be deleted because it still has active child categories"))
                .when(categoryManagementService).deleteCategory(any(), any());

        mockMvc.perform(delete("/api/v1/admin/categories/{id}", categoryId)
                        .header("Authorization", "Bearer admin-token"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.error.code").value("CAT_CATEGORY_DELETE_CONFLICT"));
    }

    @Test
    void deleteCategoryReturnsConflictWhenCategoryHasLegacyProducts() throws Exception {
        UUID adminId = UUID.randomUUID();
        UUID categoryId = UUID.randomUUID();
        authenticate("admin-token", adminId, CatalogActorRole.ADMIN);
        doThrow(new BusinessException(CatalogErrorCode.CATEGORY_DELETE_CONFLICT,
                "Category cannot be deleted because products are still assigned to it"))
                .when(categoryManagementService).deleteCategory(any(), any());

        mockMvc.perform(delete("/api/v1/admin/categories/{id}", categoryId)
                        .header("Authorization", "Bearer admin-token"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.error.code").value("CAT_CATEGORY_DELETE_CONFLICT"));
    }

    @Test
    void deleteCategoryReturnsConflictWhenCategoryHasStoreMappings() throws Exception {
        UUID adminId = UUID.randomUUID();
        UUID categoryId = UUID.randomUUID();
        authenticate("admin-token", adminId, CatalogActorRole.ADMIN);
        doThrow(new BusinessException(CatalogErrorCode.CATEGORY_DELETE_CONFLICT,
                "Category cannot be deleted because it is mapped to a store category"))
                .when(categoryManagementService).deleteCategory(any(), any());

        mockMvc.perform(delete("/api/v1/admin/categories/{id}", categoryId)
                        .header("Authorization", "Bearer admin-token"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.error.code").value("CAT_CATEGORY_DELETE_CONFLICT"));
    }

    @Test
    void deleteCategoryReturnsConflictWhenCategoryHasAttributes() throws Exception {
        UUID adminId = UUID.randomUUID();
        UUID categoryId = UUID.randomUUID();
        authenticate("admin-token", adminId, CatalogActorRole.ADMIN);
        doThrow(new BusinessException(CatalogErrorCode.CATEGORY_DELETE_CONFLICT,
                "Category cannot be deleted because category attributes are still defined for it"))
                .when(categoryManagementService).deleteCategory(any(), any());

        mockMvc.perform(delete("/api/v1/admin/categories/{id}", categoryId)
                        .header("Authorization", "Bearer admin-token"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.error.code").value("CAT_CATEGORY_DELETE_CONFLICT"));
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

    private ManagedCategoryResponse globalCategory(UUID id, String name, UUID parentId, int level) {
        return new ManagedCategoryResponse(id, name, parentId, level, CategoryScope.GLOBAL, null, "ACTIVE", null);
    }
}
