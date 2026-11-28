package com.nexus.catalog.interfaces.rest;

import com.nexus.catalog.application.dto.response.ProductCategorySnapshotResponse;
import com.nexus.catalog.application.dto.response.SkuOwnershipResponse;
import com.nexus.catalog.application.service.SkuOwnershipService;
import com.nexus.catalog.infrastructure.exception.CatalogErrorCode;
import com.nexus.common.api.ApiResponse;
import com.nexus.common.exception.BusinessException;
import com.nexus.common.logging.TraceIdFilter;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.Arrays;
import java.util.List;
import java.util.UUID;
import org.slf4j.MDC;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.env.Environment;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/internal/catalog")
@Tag(name = "Internal Catalog", description = "Internal Service-to-Service Catalog APIs")
public class InternalCatalogController {

    public static final String DEFAULT_TOKEN = "nexus-internal-secret-token";

    private final SkuOwnershipService skuOwnershipService;
    private final String expectedInternalToken;

    @Autowired
    public InternalCatalogController(
            SkuOwnershipService skuOwnershipService,
            @Value("${nexus.internal.token:nexus-internal-secret-token}") String expectedInternalToken,
            @Autowired(required = false) Environment environment
    ) {
        this.skuOwnershipService = skuOwnershipService;
        this.expectedInternalToken = expectedInternalToken;

        // Fail-closed startup check: Production and Staging MUST NOT use default or blank token
        if (environment != null && environment.getActiveProfiles() != null) {
            boolean isRestrictedEnv = Arrays.stream(environment.getActiveProfiles())
                    .anyMatch(p -> "prod".equalsIgnoreCase(p) || "production".equalsIgnoreCase(p) || "staging".equalsIgnoreCase(p));
            if (isRestrictedEnv) {
                if (expectedInternalToken == null || expectedInternalToken.isBlank() || DEFAULT_TOKEN.equals(expectedInternalToken)) {
                    throw new IllegalStateException(
                            "Production/Staging environment requires a custom, securely configured 'nexus.internal.token' (NEXUS_INTERNAL_TOKEN). Using default or empty token is strictly forbidden (fail-closed startup)."
                    );
                }
            }
        }
    }

    public InternalCatalogController(
            SkuOwnershipService skuOwnershipService,
            String expectedInternalToken
    ) {
        this(skuOwnershipService, expectedInternalToken, null);
    }

    @GetMapping("/skus/{identifier}/ownership")
    @Operation(summary = "Verify SKU ownership and retrieve product snapshot for auction and internal services")
    public ApiResponse<SkuOwnershipResponse> verifySkuOwnership(
            @RequestHeader(value = "X-Internal-Token", required = false) String internalToken,
            @PathVariable("identifier") String identifier,
            @RequestParam("sellerId") UUID sellerId
    ) {
        validateInternalToken(internalToken);
        SkuOwnershipResponse response = skuOwnershipService.verifyOwnership(identifier, sellerId);
        return ApiResponse.ok("SKU ownership verified successfully", response, MDC.get(TraceIdFilter.MDC_KEY));
    }

    @GetMapping("/skus/batch")
    @Operation(summary = "Batch retrieve SKU snapshots for internal services")
    public ApiResponse<List<SkuOwnershipResponse>> getSkuSnapshotsBatch(
            @RequestHeader(value = "X-Internal-Token", required = false) String internalToken,
            @RequestParam("skuIds") List<UUID> skuIds
    ) {
        validateInternalToken(internalToken);
        List<SkuOwnershipResponse> response = skuOwnershipService.getSkuSnapshotsBatch(skuIds);
        return ApiResponse.ok("SKU snapshots retrieved successfully", response, MDC.get(TraceIdFilter.MDC_KEY));
    }

    @GetMapping("/products/categories")
    @Operation(summary = "Batch resolve canonical product category snapshots for internal services")
    public ApiResponse<List<ProductCategorySnapshotResponse>> getProductCategoriesBatch(
            @RequestHeader(value = "X-Internal-Token", required = false) String internalToken,
            @RequestParam("productIds") List<UUID> productIds
    ) {
        validateInternalToken(internalToken);
        List<ProductCategorySnapshotResponse> response = skuOwnershipService.getProductCategoriesBatch(productIds);
        return ApiResponse.ok("Product categories retrieved successfully", response, MDC.get(TraceIdFilter.MDC_KEY));
    }

    @PatchMapping("/skus/{skuId}/stock")
    @Operation(summary = "Update SKU stock quantity from fulfillment service")
    public ApiResponse<Void> updateSkuStock(
            @RequestHeader(value = "X-Internal-Token", required = false) String internalToken,
            @PathVariable("skuId") UUID skuId,
            @RequestParam("stockQuantity") int stockQuantity
    ) {
        validateInternalToken(internalToken);
        skuOwnershipService.updateSkuStock(skuId, stockQuantity);
        return ApiResponse.ok("Stock updated successfully", null, MDC.get(TraceIdFilter.MDC_KEY));
    }

    @PatchMapping("/skus/{skuId}/stock-delta")
    @Operation(summary = "Adjust SKU stock quantity by delta from fulfillment service")
    public ApiResponse<Void> adjustSkuStock(
            @RequestHeader(value = "X-Internal-Token", required = false) String internalToken,
            @PathVariable("skuId") UUID skuId,
            @RequestParam("delta") int delta
    ) {
        validateInternalToken(internalToken);
        skuOwnershipService.adjustSkuStock(skuId, delta);
        return ApiResponse.ok("Stock adjusted successfully", null, MDC.get(TraceIdFilter.MDC_KEY));
    }

    private void validateInternalToken(String internalToken) {
        if (internalToken == null || internalToken.isBlank()
                || expectedInternalToken == null || expectedInternalToken.isBlank()
                || !MessageDigest.isEqual(
                        internalToken.getBytes(StandardCharsets.UTF_8),
                        expectedInternalToken.getBytes(StandardCharsets.UTF_8))) {
            throw new BusinessException(CatalogErrorCode.INVALID_INTERNAL_TOKEN);
        }
    }
}
