package com.nexus.catalog.interfaces.rest;

import com.nexus.catalog.application.dto.request.CreateProductVariantRequest;
import com.nexus.catalog.application.dto.request.UpdateProductVariantRequest;
import com.nexus.catalog.application.dto.response.ProductVariantResponse;
import com.nexus.catalog.application.service.ProductVariantService;
import com.nexus.catalog.infrastructure.exception.CatalogErrorCode;
import com.nexus.common.api.ApiResponse;
import com.nexus.common.exception.BusinessException;
import com.nexus.common.logging.TraceIdFilter;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.slf4j.MDC;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/products/{productId}/variants")
@RequiredArgsConstructor
@Tag(name = "Product Variants", description = "Product Variant Management APIs")
public class ProductVariantController {

    private final ProductVariantService productVariantService;

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "Add product variant", description = "Create a new variant for an existing product")
    public ApiResponse<ProductVariantResponse> addVariant(
            @PathVariable UUID productId,
            @Valid @RequestBody CreateProductVariantRequest request,
            Authentication auth
    ) {
        Jwt jwt = requireJwt(auth);
        requireSellerOrAdmin(jwt);
        UUID actorId = extractUserId(jwt);
        boolean isAdmin = isAdmin(jwt);
        ProductVariantResponse response = productVariantService.addVariant(productId, actorId, isAdmin, request);
        return ApiResponse.ok("Variant created successfully", response, MDC.get(TraceIdFilter.MDC_KEY));
    }

    @GetMapping
    @Operation(summary = "List product variants", description = "List variants of a product")
    public ApiResponse<List<ProductVariantResponse>> getVariantsByProductId(
            @PathVariable UUID productId,
            @Parameter(description = "Optional filter by status (ALL, ACTIVE, INACTIVE)")
            @RequestParam(required = false) String status,
            Authentication auth
    ) {
        UUID currentUserId = null;
        boolean isAdmin = false;
        if (auth instanceof JwtAuthenticationToken jwtAuthentication && auth.isAuthenticated()) {
            Jwt jwt = jwtAuthentication.getToken();
            try {
                currentUserId = UUID.fromString(jwt.getSubject());
                isAdmin = isAdmin(jwt);
            } catch (Exception ignored) {
            }
        }
        List<ProductVariantResponse> responses = productVariantService.getVariantsByProductId(
                productId, status, currentUserId, isAdmin);
        return ApiResponse.ok(responses, MDC.get(TraceIdFilter.MDC_KEY));
    }

    @PatchMapping("/{variantId}")
    @Operation(summary = "Update product variant", description = "Partially update an existing product variant")
    public ApiResponse<ProductVariantResponse> updateVariant(
            @PathVariable UUID productId,
            @PathVariable UUID variantId,
            @Valid @RequestBody UpdateProductVariantRequest request,
            Authentication auth
    ) {
        Jwt jwt = requireJwt(auth);
        requireSellerOrAdmin(jwt);
        UUID actorId = extractUserId(jwt);
        boolean isAdmin = isAdmin(jwt);
        ProductVariantResponse response = productVariantService.updateVariant(
                productId, variantId, actorId, isAdmin, request);
        return ApiResponse.ok("Variant updated successfully", response, MDC.get(TraceIdFilter.MDC_KEY));
    }

    @DeleteMapping("/{variantId}")
    @Operation(summary = "Delete product variant", description = "Soft delete a product variant")
    public ApiResponse<Void> deleteVariant(
            @PathVariable UUID productId,
            @PathVariable UUID variantId,
            Authentication auth
    ) {
        Jwt jwt = requireJwt(auth);
        requireSellerOrAdmin(jwt);
        UUID actorId = extractUserId(jwt);
        boolean isAdmin = isAdmin(jwt);
        productVariantService.deleteVariant(productId, variantId, actorId, isAdmin);
        return ApiResponse.okMsg("Variant deleted successfully", MDC.get(TraceIdFilter.MDC_KEY));
    }

    private Jwt requireJwt(Authentication auth) {
        if (auth instanceof JwtAuthenticationToken jwtAuthentication && auth.isAuthenticated()) {
            return jwtAuthentication.getToken();
        }
        throw new BusinessException(CatalogErrorCode.UNAUTHENTICATED_PRODUCT_ACCESS);
    }

    private UUID extractUserId(Jwt jwt) {
        try {
            return UUID.fromString(jwt.getSubject());
        } catch (IllegalArgumentException ex) {
            throw new BusinessException(
                    CatalogErrorCode.UNAUTHENTICATED_PRODUCT_ACCESS,
                    "JWT subject must be a UUID"
            );
        }
    }

    private void requireSellerOrAdmin(Jwt jwt) {
        String role = jwt.getClaimAsString("role");
        if (!"SELLER".equalsIgnoreCase(role) && !"ADMIN".equalsIgnoreCase(role)) {
            throw new BusinessException(CatalogErrorCode.UNAUTHORIZED_PRODUCT_ACCESS);
        }
    }

    private boolean isAdmin(Jwt jwt) {
        return "ADMIN".equalsIgnoreCase(jwt.getClaimAsString("role"));
    }
}

