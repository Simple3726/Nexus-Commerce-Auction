package com.nexus.catalog.interfaces.rest;

import com.nexus.catalog.application.dto.command.CreateGlobalCategoryCommand;
import com.nexus.catalog.application.dto.command.UpdateCategoryCommand;
import com.nexus.catalog.application.dto.response.ManagedCategoryResponse;
import com.nexus.catalog.application.security.CategoryManagementActor;
import com.nexus.catalog.application.service.CategoryManagementService;
import com.nexus.catalog.domain.model.CatalogActorRole;
import com.nexus.catalog.domain.model.CategoryScope;
import com.nexus.catalog.infrastructure.exception.CatalogErrorCode;
import com.nexus.catalog.interfaces.rest.dto.AdminCreateCategoryRequest;
import com.nexus.catalog.interfaces.rest.dto.AdminUpdateCategoryRequest;
import com.nexus.catalog.interfaces.rest.dto.ManagedCategoryRestResponse;
import com.nexus.common.api.ApiResponse;
import com.nexus.common.exception.BusinessException;
import com.nexus.common.logging.TraceIdFilter;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.slf4j.MDC;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.util.UUID;

/**
 * Dedicated administrator adapter for category management (F28, F29, F30).
 * Kept separate from public category navigation APIs to ensure strict isolation.
 */
@RestController
@RequestMapping("/api/v1/admin/categories")
@RequiredArgsConstructor
@Tag(name = "Admin Category", description = "Administrator Category Management APIs")
public class AdminCategoryController {

    private final CategoryManagementService categoryManagementService;
    private final CategoryManagementActorResolver actorResolver;

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "Create Category (Admin)")
    public ApiResponse<ManagedCategoryRestResponse> createCategory(
            @Valid @RequestBody AdminCreateCategoryRequest request,
            @AuthenticationPrincipal Jwt jwt
    ) {
        CategoryManagementActor actor = actorResolver.resolve(jwt);
        requireAdmin(actor);
        validateScope(request.scope());

        ManagedCategoryResponse response = categoryManagementService.createGlobalCategory(
                actor,
                new CreateGlobalCategoryCommand(request.name(), request.parentId())
        );

        return ApiResponse.ok(toManagementResponse(response), traceId());
    }

    @PatchMapping("/{id}")
    @Operation(summary = "Update / Move Category (Admin)")
    public ApiResponse<ManagedCategoryRestResponse> updateCategory(
            @PathVariable UUID id,
            @RequestBody AdminUpdateCategoryRequest request,
            @AuthenticationPrincipal Jwt jwt
    ) {
        CategoryManagementActor actor = actorResolver.resolve(jwt);
        requireAdmin(actor);

        if (request.isNameSpecified()) {
            if (request.getName() == null || request.getName().isBlank()) {
                throw new BusinessException(CatalogErrorCode.INVALID_REQUEST, "Category name is required");
            }
            if (request.getName().trim().length() > 150) {
                throw new BusinessException(CatalogErrorCode.INVALID_REQUEST, "Category name must not exceed 150 characters");
            }
        }

        ManagedCategoryResponse response = categoryManagementService.updateCategory(
                actor,
                new UpdateCategoryCommand(
                        id,
                        request.getName(),
                        request.isNameSpecified(),
                        request.getParentId(),
                        request.isParentIdSpecified()
                )
        );

        return ApiResponse.ok(toManagementResponse(response), traceId());
    }

    @DeleteMapping("/{id}")
    @Operation(summary = "Delete Category (Admin No-Cascade)")
    public ApiResponse<Void> deleteCategory(
            @PathVariable UUID id,
            @AuthenticationPrincipal Jwt jwt
    ) {
        CategoryManagementActor actor = actorResolver.resolve(jwt);
        requireAdmin(actor);

        categoryManagementService.deleteCategory(actor, id);

        return ApiResponse.ok(null, traceId());
    }

    private void requireAdmin(CategoryManagementActor actor) {
        if (actor == null || actor.role() != CatalogActorRole.ADMIN) {
            throw new BusinessException(CatalogErrorCode.UNAUTHORIZED_CATEGORY_ACCESS);
        }
    }

    private void validateScope(String scope) {
        if (scope == null || scope.isBlank()) {
            return;
        }
        CategoryScope categoryScope = CategoryScope.fromRequest(scope);
        if (categoryScope == null) {
            throw new BusinessException(CatalogErrorCode.INVALID_REQUEST, "scope must be GLOBAL or STORE");
        }
        if (categoryScope != CategoryScope.GLOBAL) {
            throw new BusinessException(CatalogErrorCode.INVALID_REQUEST,
                    "Admin category creation only supports GLOBAL scope");
        }
    }

    private ManagedCategoryRestResponse toManagementResponse(ManagedCategoryResponse response) {
        ManagedCategoryRestResponse.CategoryMappingStatusResponse mapping = response.mapping() == null ? null
                : new ManagedCategoryRestResponse.CategoryMappingStatusResponse(
                        response.mapping().storeCategoryId(),
                        response.mapping().globalCategoryId(),
                        response.mapping().status());
        return new ManagedCategoryRestResponse(
                response.id(),
                response.name(),
                response.parentId(),
                response.level(),
                response.scope(),
                response.sellerId(),
                response.status(),
                mapping
        );
    }

    private String traceId() {
        return MDC.get(TraceIdFilter.MDC_KEY);
    }
}
