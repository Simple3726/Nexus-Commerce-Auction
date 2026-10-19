package com.nexus.catalog.interfaces.rest;

import com.nexus.catalog.application.dto.command.ProductHideCommand;
import com.nexus.catalog.application.dto.response.ProductHideStateResponse;
import com.nexus.catalog.application.security.CategoryManagementActor;
import com.nexus.catalog.application.service.ProductModerationService;
import com.nexus.catalog.interfaces.rest.dto.ProductModerationRequest;
import com.nexus.common.api.ApiResponse;
import com.nexus.common.logging.TraceIdFilter;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.slf4j.MDC;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Administrator-only adapter for the transactional Product moderation service. */
@RestController
@RequestMapping("/api/v1/admin/products")
@RequiredArgsConstructor
@Tag(name = "Product moderation", description = "Administrator Product Hide and Unhide APIs")
public class ProductModerationController {

    private final ProductModerationService productModerationService;
    private final CategoryManagementActorResolver actorResolver;

    @PostMapping("/{productId}/hide")
    @Operation(summary = "Hide a Product from public read surfaces")
    public ApiResponse<ProductHideStateResponse> hideProduct(
            @PathVariable UUID productId,
            @Valid @RequestBody ProductModerationRequest request,
            @AuthenticationPrincipal Jwt jwt
    ) {
        CategoryManagementActor actor = actorResolver.resolve(jwt);
        ProductHideStateResponse response = productModerationService.hideProduct(
                actor, new ProductHideCommand(productId, request.reason()));
        return ApiResponse.ok(response, traceId());
    }

    @PostMapping("/{productId}/unhide")
    @Operation(summary = "Remove a Product's individual Hide state")
    public ApiResponse<ProductHideStateResponse> unhideProduct(
            @PathVariable UUID productId,
            @Valid @RequestBody ProductModerationRequest request,
            @AuthenticationPrincipal Jwt jwt
    ) {
        CategoryManagementActor actor = actorResolver.resolve(jwt);
        ProductHideStateResponse response = productModerationService.unhideProduct(
                actor, new ProductHideCommand(productId, request.reason()));
        return ApiResponse.ok(response, traceId());
    }

    private String traceId() {
        return MDC.get(TraceIdFilter.MDC_KEY);
    }
}
