package com.nexus.auction.infrastructure.external.catalog;

import com.nexus.auction.application.port.out.CatalogOwnershipPort;
import com.nexus.auction.domain.exception.AuctionErrorCode;
import com.nexus.common.exception.BusinessException;
import java.util.Arrays;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.core.env.Environment;
import org.springframework.stereotype.Component;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.web.client.RestClient;

@Component
public class RestCatalogOwnershipAdapter implements CatalogOwnershipPort {

    private static final Logger log = LoggerFactory.getLogger(RestCatalogOwnershipAdapter.class);
    private static final String INTERNAL_TOKEN_HEADER = "X-Internal-Token";
    public static final String DEFAULT_TOKEN = "nexus-internal-secret-token";

    private static final Set<String> ALLOWED_FALLBACK_PROFILES = Set.of("local", "dev", "test");
    private static final Set<String> FORBIDDEN_FALLBACK_PROFILES = Set.of("prod", "production", "staging", "default");

    private final RestClient restClient;
    private final String internalToken;
    private final boolean devFallbackEnabled;

    @Autowired
    public RestCatalogOwnershipAdapter(
            @Value("${nexus.services.catalog.url:${nexus.catalog.base-url:${CATALOG_SERVICE_URL:http://localhost:8082}}}") String catalogBaseUrl,
            @Value("${nexus.internal.token:nexus-internal-secret-token}") String internalToken,
            @Value("${nexus.auction.dev-fallback-enabled:${AUCTION_DEV_FALLBACK_ENABLED:false}}") boolean devFallbackEnabled,
            @Autowired(required = false) Environment environment
    ) {
        this.restClient = RestClient.builder().baseUrl(catalogBaseUrl).build();
        this.internalToken = internalToken;

        // 1. Fail-closed startup check: Production/Staging MUST NOT use default or blank token
        if (environment != null && environment.getActiveProfiles() != null) {
            boolean isRestrictedEnv = Arrays.stream(environment.getActiveProfiles())
                    .anyMatch(p -> "prod".equalsIgnoreCase(p) || "production".equalsIgnoreCase(p) || "staging".equalsIgnoreCase(p));
            if (isRestrictedEnv && (internalToken == null || internalToken.isBlank() || DEFAULT_TOKEN.equals(internalToken))) {
                throw new IllegalStateException(
                        "Production/Staging environment requires a custom, securely configured 'nexus.internal.token' (NEXUS_INTERNAL_TOKEN). Using default or empty token is strictly forbidden (fail-closed startup)."
                );
            }
        }

        // 2. Allowlist-based Dev Fallback: Only local/dev/test can enable fallback. Staging, prod, production and default must fail-closed.
        this.devFallbackEnabled = resolveDevFallback(devFallbackEnabled, environment);
    }

    public RestCatalogOwnershipAdapter(
            String catalogBaseUrl,
            String internalToken,
            boolean devFallbackEnabled
    ) {
        this(catalogBaseUrl, internalToken, devFallbackEnabled, null);
    }

    public RestCatalogOwnershipAdapter(String catalogBaseUrl, boolean devFallbackEnabled) {
        this(catalogBaseUrl, DEFAULT_TOKEN, devFallbackEnabled, null);
    }

    private static boolean resolveDevFallback(boolean requestedFallback, Environment environment) {
        if (!requestedFallback) {
            return false;
        }
        if (environment == null || environment.getActiveProfiles() == null || environment.getActiveProfiles().length == 0) {
            log.warn("Dev fallback requested but no active profile set. Dev fallback is disallowed on default environment (fail-closed).");
            return false;
        }
        List<String> activeProfiles = Arrays.stream(environment.getActiveProfiles())
                .map(String::toLowerCase)
                .toList();

        boolean hasForbidden = activeProfiles.stream().anyMatch(FORBIDDEN_FALLBACK_PROFILES::contains);
        if (hasForbidden) {
            log.warn("Dev fallback is strictly disallowed on profile(s): {}. Forcing devFallbackEnabled=false (fail-closed).", activeProfiles);
            return false;
        }

        boolean isAllowed = activeProfiles.stream().anyMatch(ALLOWED_FALLBACK_PROFILES::contains);
        if (!isAllowed) {
            log.warn("Profile(s) {} not in allowlist for dev fallback {}. Forcing devFallbackEnabled=false.", activeProfiles, ALLOWED_FALLBACK_PROFILES);
            return false;
        }

        return true;
    }

    public boolean isDevFallbackEnabled() {
        return devFallbackEnabled;
    }

    @Override
    public SkuProductSnapshot verifyOwnershipAndGetSnapshot(
            UUID sellerId,
            UUID productId,
            UUID skuId,
            String fallbackProductName,
            String fallbackImageUrl
    ) {
        if (devFallbackEnabled) {
            String name = (fallbackProductName != null && !fallbackProductName.isBlank())
                    ? fallbackProductName.trim()
                    : "Sản phẩm đấu giá Lot #" + (skuId != null ? skuId.toString().substring(0, 8) : "DEFAULT");
            String image = (fallbackImageUrl != null && !fallbackImageUrl.isBlank())
                    ? fallbackImageUrl.trim()
                    : "https://images.unsplash.com/photo-1523275335684-37898b6baf30?w=800";
            return new SkuProductSnapshot(productId, skuId, name, image, true);
        }

        try {
            Map<String, Object> body = restClient.get()
                    .uri("/api/v1/internal/catalog/skus/{skuId}/ownership?sellerId={sellerId}", skuId, sellerId)
                    .header(INTERNAL_TOKEN_HEADER, internalToken)
                    .retrieve()
                    .body(new ParameterizedTypeReference<Map<String, Object>>() {});

            if (body == null) {
                throw new BusinessException(AuctionErrorCode.PRODUCT_NOT_ELIGIBLE_FOR_AUCTION,
                        "Phản hồi rỗng từ Catalog Service khi xác thực quyền sở hữu SKU");
            }

            @SuppressWarnings("unchecked")
            Map<String, Object> data = body.containsKey("data") && body.get("data") instanceof Map<?, ?>
                    ? (Map<String, Object>) body.get("data")
                    : body;

            // 1. Kiểm tra eligible
            Object eligibleVal = data.get("eligible");
            boolean eligible = Boolean.TRUE.equals(eligibleVal);
            if (!eligible) {
                Object reason = data.get("ineligibleReason");
                String reasonMsg = reason != null ? reason.toString()
                        : "Sản phẩm hoặc SKU không đủ điều kiện tham gia đấu giá (chưa ACTIVE, bị ẩn hoặc hết hàng)";
                throw new BusinessException(AuctionErrorCode.PRODUCT_NOT_ELIGIBLE_FOR_AUCTION, reasonMsg);
            }

            // 2. Đối chiếu productId nếu caller truyền vào
            UUID resolvedProductId = productId;
            if (data.get("productId") != null) {
                try {
                    UUID catalogProductId = UUID.fromString(data.get("productId").toString());
                    if (productId != null && !productId.equals(catalogProductId)) {
                        log.warn("ProductId mismatch: requested={}, catalog={}", productId, catalogProductId);
                        throw new BusinessException(AuctionErrorCode.FORBIDDEN_SELLER_OWNERSHIP,
                                "Sản phẩm yêu cầu (" + productId + ") không khớp với sản phẩm chứa SKU (" + catalogProductId + ")");
                    }
                    resolvedProductId = catalogProductId;
                } catch (IllegalArgumentException ignored) {
                }
            }

            // 3. Trích xuất tên sản phẩm
            String catalogProductName = data.get("productName") != null ? data.get("productName").toString() : null;
            String name = (catalogProductName != null && !catalogProductName.isBlank())
                    ? catalogProductName.trim()
                    : ((fallbackProductName != null && !fallbackProductName.isBlank()) ? fallbackProductName.trim() : "Lot #" + skuId);

            // 4. Trích xuất ảnh đại diện
            String catalogImageUrl = data.get("imageUrl") != null ? data.get("imageUrl").toString() : null;
            String image = (catalogImageUrl != null && !catalogImageUrl.isBlank())
                    ? catalogImageUrl.trim()
                    : fallbackImageUrl;

            return new SkuProductSnapshot(resolvedProductId, skuId, name, image, true);

        } catch (BusinessException be) {
            throw be;
        } catch (HttpClientErrorException.Forbidden fe) {
            log.warn("Catalog service forbidden (403) for skuId={}, sellerId={}", skuId, sellerId);
            throw new BusinessException(AuctionErrorCode.FORBIDDEN_SELLER_OWNERSHIP,
                    "Bạn không phải chủ sở hữu của sản phẩm/SKU này");
        } catch (HttpClientErrorException.NotFound nfe) {
            log.warn("Catalog service not found (404) for skuId={}, sellerId={}", skuId, sellerId);
            throw new BusinessException(AuctionErrorCode.PRODUCT_NOT_ELIGIBLE_FOR_AUCTION,
                    "Không tìm thấy sản phẩm hoặc biến thể SKU trong Catalog");
        } catch (HttpClientErrorException.Unauthorized ue) {
            log.error("Internal service authentication failed (401) calling Catalog Service");
            throw new BusinessException(AuctionErrorCode.PRODUCT_NOT_ELIGIBLE_FOR_AUCTION,
                    "Lỗi xác thực hệ thống nội bộ giữa Auction và Catalog");
        } catch (Exception ex) {
            log.warn("Catalog service call failed for skuId={}, sellerId={}, devFallbackEnabled={}: {}",
                    skuId, sellerId, devFallbackEnabled, ex.getMessage());
            if (devFallbackEnabled) {
                return new SkuProductSnapshot(productId, skuId, fallbackProductName, fallbackImageUrl, true);
            }
            throw new BusinessException(AuctionErrorCode.PRODUCT_NOT_ELIGIBLE_FOR_AUCTION,
                    "Không thể xác thực quyền sở hữu sản phẩm từ Catalog Service: " + ex.getMessage());
        }
    }
}
