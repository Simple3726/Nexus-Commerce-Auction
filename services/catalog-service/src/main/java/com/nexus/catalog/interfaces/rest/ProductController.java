package com.nexus.catalog.interfaces.rest;

import com.nexus.catalog.application.dto.request.CreateProductRequest;
import com.nexus.catalog.application.dto.request.UpdateProductRequest;
import com.nexus.catalog.application.dto.response.ProductListEnvelope;
import com.nexus.catalog.application.dto.response.ProductResponse;
import com.nexus.catalog.application.service.ProductService;
import com.nexus.common.api.ApiResponse;
import com.nexus.common.logging.TraceIdFilter;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.slf4j.MDC;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.UUID;

@RestController
@RequestMapping("/api/v1/products")
@RequiredArgsConstructor
@Tag(name = "Product", description = "Product Catalog Management APIs")
public class ProductController {

    private final ProductService productService;

    @GetMapping
    @Operation(summary = "List all products", description = "Public endpoint to list active products with pagination and ProductCard format")
    public ProductListEnvelope listProducts(
            @Parameter(description = "Page number (1-based)", example = "1")
            @RequestParam(defaultValue = "1") Integer page,
            @Parameter(description = "Items per page (1 to 100)", example = "20")
            @RequestParam(defaultValue = "20") Integer limit,
            @Parameter(description = "Sort criteria (newest, popular)", example = "newest")
            @RequestParam(defaultValue = "newest") String sort) {
        return productService.getProductCards(page, limit, sort);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "Create product", description = "Create a new product in DRAFT status")
    public ApiResponse<ProductResponse> createProduct(@Valid @RequestBody CreateProductRequest request,
                                                      Authentication auth) {
        UUID currentUserId = extractUserId(auth);
        ProductResponse response = productService.createProduct(currentUserId, request);
        return ApiResponse.ok(response, MDC.get(TraceIdFilter.MDC_KEY));
    }

    @GetMapping("/{id}")
    @Operation(summary = "Get product by ID", description = "Retrieve product details by product ID")
    public ApiResponse<ProductResponse> getProductById(@PathVariable UUID id) {
        ProductResponse response = productService.getProductById(id);
        return ApiResponse.ok(response, MDC.get(TraceIdFilter.MDC_KEY));
    }

    @PatchMapping("/{id}")
    @Operation(summary = "Partially update product", description = "Update product details and/or status")
    public ApiResponse<ProductResponse> updateProduct(
            @PathVariable UUID id,
            @Valid @RequestBody UpdateProductRequest request,
            Authentication auth) {
        UUID currentUserId = extractUserId(auth);
        boolean isAdmin = checkIsAdmin(auth);
        ProductResponse response = productService.updateProduct(id, currentUserId, isAdmin, request);
        return ApiResponse.ok(response, MDC.get(TraceIdFilter.MDC_KEY));
    }

    @DeleteMapping("/{id}")
    @Operation(summary = "Delete product", description = "Soft delete product by ID")
    public ApiResponse<Void> deleteProduct(@PathVariable UUID id, Authentication auth) {
        UUID currentUserId = extractUserId(auth);
        boolean isAdmin = checkIsAdmin(auth);
        productService.deleteProduct(id, currentUserId, isAdmin);
        return ApiResponse.ok(null, MDC.get(TraceIdFilter.MDC_KEY));
    }

    private UUID extractUserId(Authentication auth) {
        if (auth != null && auth.getPrincipal() instanceof org.springframework.security.oauth2.jwt.Jwt) {
            return com.nexus.common.security.CurrentUser.id(auth);
        }
        return null;
    }

    private boolean checkIsAdmin(Authentication auth) {
        if (auth == null) {
            return false;
        }
        if (auth.getPrincipal() instanceof org.springframework.security.oauth2.jwt.Jwt jwt) {
            String role = jwt.getClaimAsString("role");
            if ("ADMIN".equalsIgnoreCase(role)) {
                return true;
            }
        }
        return auth.getAuthorities().stream()
                .anyMatch(a -> a.getAuthority().equalsIgnoreCase("ROLE_ADMIN")
                            || a.getAuthority().equalsIgnoreCase("ADMIN")
                            || a.getAuthority().equalsIgnoreCase("SCOPE_ADMIN"));
    }
}
