package com.nexus.catalog.interfaces.rest;

import com.nexus.catalog.application.dto.request.CreateProductRequest;
import com.nexus.catalog.application.dto.request.SearchProductQuery;
import com.nexus.catalog.application.dto.request.UpdateProductRequest;
import com.nexus.catalog.application.dto.response.ProductListEnvelope;
import com.nexus.catalog.application.dto.response.ProductResponse;
import com.nexus.catalog.application.dto.response.ProductSellerResponse;
import com.nexus.catalog.application.dto.response.PublicProductDetailResponse;
import com.nexus.catalog.application.port.SellerVerificationService;
import com.nexus.catalog.application.service.ProductService;
import com.nexus.catalog.domain.model.ProductCondition;
import com.nexus.catalog.domain.model.ProductDomainType;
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

import java.math.BigDecimal;
import java.util.Locale;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/products")
@RequiredArgsConstructor
@Tag(name = "Product", description = "Product Catalog Management APIs")
public class ProductController {

    private final ProductService productService;
    private final SellerVerificationService sellerVerificationService;
    private final com.nexus.catalog.application.service.SearchService searchService;

    @GetMapping
    @Operation(
            summary = "List products",
            description = "Public or Seller-scoped endpoint to list and filter products by keyword, category, price range, condition, auction mode, and brand"
    )
    public ProductListEnvelope listProducts(
            @Parameter(description = "Page number (1-based)", example = "1")
            @RequestParam(defaultValue = "1") Integer page,
            @Parameter(description = "Items per page (1 to 100)", example = "20")
            @RequestParam(defaultValue = "20") Integer limit,
            @Parameter(description = "Sort criteria (newest, popular, price_asc, price_desc, relevance)", example = "newest")
            @RequestParam(defaultValue = "newest") String sort,
            @Parameter(description = "Optional filter by sellerId (requires SELLER or ADMIN)")
            @RequestParam(required = false) UUID sellerId,
            @Parameter(description = "Optional filter by status (ALL, DRAFT, ACTIVE, INACTIVE)")
            @RequestParam(required = false) String status,
            @Parameter(description = "Keyword to search across product name, description, and SKU", example = "seiko")
            @RequestParam(required = false) String q,
            @Parameter(description = "Global category ID to filter by (includes active descendants)")
            @RequestParam(required = false) UUID categoryId,
            @Parameter(description = "Minimum display price filter (inclusive)", example = "100000")
            @RequestParam(required = false) BigDecimal minPrice,
            @Parameter(description = "Maximum display price filter (inclusive)", example = "5000000")
            @RequestParam(required = false) BigDecimal maxPrice,
            @Parameter(description = "Product condition filter (NEW, LIKE_NEW, USED)")
            @RequestParam(required = false) ProductCondition condition,
            @Parameter(description = "Auction mode filter: true = auction only, false = buy now only")
            @RequestParam(required = false) Boolean isAuction,
            @Parameter(description = "Brand filter", example = "Sony")
            @RequestParam(required = false) String brand,
            @Parameter(description = "Optional domain type filter (STANDARD, JOBS, REAL_ESTATE, PRIVATE_SALES)", example = "PRIVATE_SALES")
            @RequestParam(required = false) ProductDomainType domainType,
            Authentication auth) {
        if (page != null && page < 1) {
            throw new BusinessException(CatalogErrorCode.INVALID_REQUEST, "page must be greater than or equal to 1");
        }
        if (limit != null && (limit < 1 || limit > 100)) {
            throw new BusinessException(CatalogErrorCode.INVALID_REQUEST, "limit must be between 1 and 100");
        }
        if (minPrice != null && minPrice.compareTo(BigDecimal.ZERO) < 0) {
            throw new BusinessException(CatalogErrorCode.INVALID_REQUEST, "minPrice must be non-negative");
        }
        if (maxPrice != null && maxPrice.compareTo(BigDecimal.ZERO) < 0) {
            throw new BusinessException(CatalogErrorCode.INVALID_REQUEST, "maxPrice must be non-negative");
        }
        if (minPrice != null && maxPrice != null && minPrice.compareTo(maxPrice) > 0) {
            throw new BusinessException(CatalogErrorCode.INVALID_REQUEST, "minPrice cannot be greater than maxPrice");
        }
        if (q != null && q.trim().length() > 200) {
            throw new BusinessException(CatalogErrorCode.INVALID_REQUEST, "q must not exceed 200 characters");
        }
        if (brand != null && brand.trim().length() > 100) {
            throw new BusinessException(CatalogErrorCode.INVALID_REQUEST, "brand must not exceed 100 characters");
        }

        if (sellerId != null || (status != null && !status.isBlank() && !"ACTIVE".equalsIgnoreCase(status.trim()))) {
            Jwt jwt = requireJwt(auth);
            requireSellerOrAdmin(jwt);
            UUID actorId = extractUserId(jwt);
            UUID targetSellerId = resolveTargetSeller(jwt, actorId, sellerId != null ? sellerId : actorId);
            return productService.getSellerProductCards(targetSellerId, status, page, limit, sort);
        }

        boolean hasFilters = (q != null && !q.isBlank())
                || categoryId != null
                || minPrice != null
                || maxPrice != null
                || condition != null
                || isAuction != null
                || (brand != null && !brand.isBlank())
                || domainType != null;
        String normalizedSort = (sort == null || sort.isBlank()) ? "newest" : sort.trim().toLowerCase(Locale.ROOT);
        boolean requiresSearchSort = "price_asc".equals(normalizedSort)
                || "price_desc".equals(normalizedSort)
                || "relevance".equals(normalizedSort);

        if (hasFilters || requiresSearchSort) {
            SearchProductQuery searchQuery = new SearchProductQuery(
                    q,
                    categoryId,
                    minPrice,
                    maxPrice,
                    condition,
                    isAuction,
                    brand,
                    null,
                    normalizedSort,
                    page,
                    limit,
                    domainType
            );
            return searchService.searchProducts(searchQuery);
        }

        return productService.getProductCards(page, limit, sort);
    }

    @GetMapping("/seller")
    @Operation(summary = "List seller products", description = "Seller management endpoint to list own products including DRAFT and INACTIVE")
    public ProductListEnvelope listSellerProducts(
            @Parameter(description = "Page number (1-based)", example = "1")
            @RequestParam(defaultValue = "1") Integer page,
            @Parameter(description = "Items per page (1 to 100)", example = "20")
            @RequestParam(defaultValue = "20") Integer limit,
            @Parameter(description = "Sort criteria (newest, popular)", example = "newest")
            @RequestParam(defaultValue = "newest") String sort,
            @Parameter(description = "Filter by status (ALL, DRAFT, ACTIVE, INACTIVE)")
            @RequestParam(required = false) String status,
            Authentication auth) {
        Jwt jwt = requireJwt(auth);
        requireSellerOrAdmin(jwt);
        UUID currentUserId = extractUserId(jwt);
        return productService.getSellerProductCards(currentUserId, status, page, limit, sort);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "Create product", description = "Create a new product in DRAFT status")
    public ApiResponse<ProductResponse> createProduct(@Valid @RequestBody CreateProductRequest request,
                                                      Authentication auth) {
        Jwt jwt = requireJwt(auth);
        requireSellerOrAdmin(jwt);
        UUID actorId = extractUserId(jwt);
        UUID targetSellerId = resolveTargetSeller(jwt, actorId, request.sellerId());
        ProductResponse response = productService.createProduct(actorId, targetSellerId, request);
        return ApiResponse.ok(response, MDC.get(TraceIdFilter.MDC_KEY));
    }

    @GetMapping("/{id}")
    @Operation(summary = "Get product by ID", description = "Retrieve product details by product ID")
    public ApiResponse<PublicProductDetailResponse> getProductById(@PathVariable UUID id, Authentication auth) {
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
        PublicProductDetailResponse response = (currentUserId == null && !isAdmin)
                ? productService.getProductById(id)
                : productService.getProductById(id, currentUserId, isAdmin);
        return ApiResponse.ok(response, MDC.get(TraceIdFilter.MDC_KEY));
    }

    @GetMapping("/{productId}/seller")
    @Operation(
            summary = "Get seller and store information by product ID",
            description = "Public endpoint to retrieve seller identity and store metadata (including product count and rating) for a product."
    )
    public ApiResponse<ProductSellerResponse> getProductSellerInfo(
            @Parameter(description = "UUID of the product", example = "123e4567-e89b-12d3-a456-426614174000")
            @PathVariable("productId") UUID productId,
            Authentication auth) {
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
        ProductSellerResponse response = (currentUserId == null && !isAdmin)
                ? productService.getProductSellerInfo(productId)
                : productService.getProductSellerInfo(productId, currentUserId, isAdmin);
        return ApiResponse.ok("Get seller information successfully", response, MDC.get(TraceIdFilter.MDC_KEY));
    }

    @GetMapping("/{id}/similar")
    @Operation(summary = "Get similar products", description = "Retrieve alternative products in same category with price +/- 30%")
    public ApiResponse<java.util.List<com.nexus.catalog.application.dto.response.ProductCardResponse>> getSimilarProducts(
            @PathVariable UUID id,
            @RequestParam(defaultValue = "6") int limit) {
        return ApiResponse.ok(searchService.getSimilarProducts(id, limit), MDC.get(TraceIdFilter.MDC_KEY));
    }

    @GetMapping("/{id}/compatible")
    @Operation(summary = "Get compatible / cross-sell products", description = "Retrieve complementary products or accessories")
    public ApiResponse<java.util.List<com.nexus.catalog.application.dto.response.ProductCardResponse>> getCompatibleProducts(
            @PathVariable UUID id,
            @RequestParam(defaultValue = "6") int limit) {
        return ApiResponse.ok(searchService.getCompatibleProducts(id, limit), MDC.get(TraceIdFilter.MDC_KEY));
    }

    @PatchMapping("/{id}")
    @Operation(summary = "Partially update product", description = "Update product details and/or status")
    public ApiResponse<ProductResponse> updateProduct(
            @PathVariable UUID id,
            @Valid @RequestBody UpdateProductRequest request,
            Authentication auth) {
        Jwt jwt = requireJwt(auth);
        requireSellerOrAdmin(jwt);
        UUID currentUserId = extractUserId(jwt);
        boolean isAdmin = isAdmin(jwt);
        ProductResponse response = productService.updateProduct(id, currentUserId, isAdmin, request);
        return ApiResponse.ok(response, MDC.get(TraceIdFilter.MDC_KEY));
    }

    @DeleteMapping("/{id}")
    @Operation(summary = "Delete product", description = "Soft delete product by ID")
    public ApiResponse<Void> deleteProduct(@PathVariable UUID id, Authentication auth) {
        Jwt jwt = requireJwt(auth);
        requireSellerOrAdmin(jwt);
        UUID currentUserId = extractUserId(jwt);
        boolean isAdmin = isAdmin(jwt);
        productService.deleteProduct(id, currentUserId, isAdmin);
        return ApiResponse.ok(null, MDC.get(TraceIdFilter.MDC_KEY));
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

    private UUID resolveTargetSeller(Jwt jwt, UUID actorId, UUID requestedSellerId) {
        if (!isAdmin(jwt)) {
            if (requestedSellerId != null && !actorId.equals(requestedSellerId)) {
                throw new BusinessException(CatalogErrorCode.UNAUTHORIZED_PRODUCT_ACCESS,
                        "SELLER can create Products only for the JWT subject");
            }
            return actorId;
        }
        if (requestedSellerId == null) {
            throw new BusinessException(CatalogErrorCode.INVALID_REQUEST,
                    "sellerId is required when an administrator creates a product");
        }
        sellerVerificationService.requireActiveSeller(requestedSellerId, jwt.getTokenValue());
        return requestedSellerId;
    }
}
