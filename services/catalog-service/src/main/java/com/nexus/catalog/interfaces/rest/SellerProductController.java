package com.nexus.catalog.interfaces.rest;

import com.nexus.catalog.application.dto.response.ProductListEnvelope;
import com.nexus.catalog.application.service.ProductService;
import com.nexus.catalog.infrastructure.exception.CatalogErrorCode;
import com.nexus.common.exception.BusinessException;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.springframework.security.core.Authentication;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.UUID;

@RestController
@RequestMapping("/api/v1/seller/products")
@RequiredArgsConstructor
@Tag(name = "Seller Products", description = "Seller Hub Product Management APIs")
public class SellerProductController {

    private final ProductService productService;

    @GetMapping
    @Operation(summary = "List seller's own products", description = "Retrieve products belonging to the authenticated seller including DRAFT, ACTIVE, and INACTIVE")
    public ProductListEnvelope listSellerProducts(
            @Parameter(description = "Page number (1-based)", example = "1")
            @RequestParam(defaultValue = "1") Integer page,
            @Parameter(description = "Items per page (1 to 100)", example = "20")
            @RequestParam(defaultValue = "20") Integer limit,
            @Parameter(description = "Sort criteria (newest, popular)", example = "newest")
            @RequestParam(defaultValue = "newest") String sort,
            @Parameter(description = "Filter by status (ALL, DRAFT, ACTIVE, INACTIVE)", example = "ALL")
            @RequestParam(required = false) String status,
            Authentication auth
    ) {
        Jwt jwt = requireJwt(auth);
        requireSellerOrAdmin(jwt);
        UUID sellerId = extractUserId(jwt);
        return productService.getSellerProductCards(sellerId, status, page, limit, sort);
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
}
