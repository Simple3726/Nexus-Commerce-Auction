package com.nexus.auction.infrastructure.external.catalog;

import com.nexus.auction.application.port.out.CatalogOwnershipPort;
import com.nexus.auction.domain.exception.AuctionErrorCode;
import com.nexus.common.exception.BusinessException;
import java.time.Duration;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collection;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.stream.Collectors;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.core.env.Environment;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.web.client.RestClient;

@Component
public class RestCatalogOwnershipAdapter implements CatalogOwnershipPort {

    private static final Logger log = LoggerFactory.getLogger(RestCatalogOwnershipAdapter.class);
    private static final String INTERNAL_TOKEN_HEADER = "X-Internal-Token";
    public static final String DEFAULT_TOKEN = "nexus-internal-secret-token";
    private static final long CACHE_TTL_MILLIS = 60_000L;
    private static final int MAX_BATCH_SIZE = 100;

    private static final Set<String> ALLOWED_FALLBACK_PROFILES = Set.of("local", "dev", "test");
    private static final Set<String> FORBIDDEN_FALLBACK_PROFILES = Set.of("prod", "production", "staging", "default");

    private record CachedSnapshot(SkuProductSnapshot snapshot, long expiresAtMillis) {
        boolean isExpired(long nowMillis) {
            return nowMillis >= expiresAtMillis;
        }
    }

    private final RestClient restClient;
    private final String internalToken;
    private final boolean devFallbackEnabled;
    private final ConcurrentHashMap<UUID, CachedSnapshot> snapshotCache = new ConcurrentHashMap<>();

    @Autowired
    public RestCatalogOwnershipAdapter(
            @Value("${nexus.services.catalog.url:${nexus.catalog.base-url:${CATALOG_SERVICE_URL:http://localhost:8082}}}") String catalogBaseUrl,
            @Value("${nexus.internal.token:nexus-internal-secret-token}") String internalToken,
            @Value("${nexus.auction.dev-fallback-enabled:${AUCTION_DEV_FALLBACK_ENABLED:false}}") boolean devFallbackEnabled,
            @Autowired(required = false) Environment environment
    ) {
        SimpleClientHttpRequestFactory requestFactory = new SimpleClientHttpRequestFactory();
        requestFactory.setConnectTimeout(Duration.ofSeconds(2));
        requestFactory.setReadTimeout(Duration.ofSeconds(2));

        this.restClient = RestClient.builder()
                .baseUrl(catalogBaseUrl)
                .requestFactory(requestFactory)
                .build();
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
            List<String> fallbackImages = image != null && !image.isBlank() ? List.of(image) : List.of();
            return new SkuProductSnapshot(
                    productId, skuId, name, image, true, null,
                    null, null, null, null, fallbackImages, null, null, null
            );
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

            // 2. Bắt buộc Catalog Service trả về productId hợp lệ (chống lưu productId mồ côi) và đối chiếu nếu caller truyền vào
            UUID catalogProductId = parseUuid(data.get("productId") != null ? data.get("productId") : data.get("product_id"));
            if (catalogProductId == null) {
                throw new BusinessException(AuctionErrorCode.PRODUCT_NOT_ELIGIBLE_FOR_AUCTION,
                        "Catalog Service không trả về productId hợp lệ cho SKU");
            }
            if (productId != null && !productId.equals(catalogProductId)) {
                log.warn("ProductId mismatch: requested={}, catalog={}", productId, catalogProductId);
                throw new BusinessException(AuctionErrorCode.FORBIDDEN_SELLER_OWNERSHIP,
                        "Sản phẩm yêu cầu (" + productId + ") không khớp với sản phẩm chứa SKU (" + catalogProductId + ")");
            }
            UUID resolvedProductId = catalogProductId;
            UUID resolvedSkuId = parseUuid(data.get("variantId") != null ? data.get("variantId") : data.get("variant_id"));
            if (resolvedSkuId == null) {
                resolvedSkuId = skuId;
            }

            // 3. Trích xuất tên sản phẩm & thông tin mô tả/danh mục
            String catalogProductName = trimToNull(data.get("productName") != null ? data.get("productName") : data.get("product_name"));
            String name = catalogProductName != null
                    ? catalogProductName
                    : ((fallbackProductName != null && !fallbackProductName.isBlank()) ? fallbackProductName.trim() : "Lot #" + resolvedSkuId);
            String productDescription = trimToNull(data.get("productDescription") != null ? data.get("productDescription") : data.get("product_description"));
            String productCondition = trimToNull(data.get("productCondition") != null ? data.get("productCondition") : data.get("product_condition"));
            String categoryName = trimToNull(data.get("categoryName") != null ? data.get("categoryName") : data.get("category_name"));
            String variantName = trimToNull(data.get("variantName") != null ? data.get("variantName") : data.get("variant_name"));

            // 4. Trích xuất ảnh đại diện và danh sách ảnh
            String catalogImageUrl = trimToNull(data.get("imageUrl") != null ? data.get("imageUrl") : data.get("image_url"));
            String image = catalogImageUrl != null ? catalogImageUrl : trimToNull(fallbackImageUrl);
            List<String> imageUrls = extractStringList(data.get("imageUrls") != null ? data.get("imageUrls") : data.get("image_urls"));
            if (imageUrls.isEmpty() && image != null) {
                imageUrls = List.of(image);
            }

            // 5. Trích xuất mã SKU & Seller snapshot
            String skuCode = extractSkuCode(data);
            String sellerName = trimToNull(data.get("sellerName") != null ? data.get("sellerName") : data.get("seller_name"));
            String sellerAvatarUrl = trimToNull(data.get("sellerAvatarUrl") != null ? data.get("sellerAvatarUrl") : data.get("seller_avatar_url"));
            UUID sellerStoreId = parseUuid(data.get("sellerStoreId") != null ? data.get("sellerStoreId") : data.get("seller_store_id"));

            SkuProductSnapshot snapshot = new SkuProductSnapshot(
                    resolvedProductId,
                    resolvedSkuId,
                    name,
                    image,
                    true,
                    skuCode,
                    productDescription,
                    productCondition,
                    categoryName,
                    variantName,
                    imageUrls,
                    sellerName,
                    sellerAvatarUrl,
                    sellerStoreId
            );
            if (resolvedSkuId != null) {
                snapshotCache.put(resolvedSkuId, new CachedSnapshot(snapshot, System.currentTimeMillis() + CACHE_TTL_MILLIS));
            }
            return snapshot;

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

    @Override
    public Map<UUID, SkuProductSnapshot> getSnapshotsBySkuIds(Collection<UUID> skuIds) {
        if (skuIds == null || skuIds.isEmpty()) {
            return Map.of();
        }

        List<UUID> distinctIds = skuIds.stream()
                .filter(Objects::nonNull)
                .distinct()
                .toList();
        if (distinctIds.isEmpty()) {
            return Map.of();
        }

        long now = System.currentTimeMillis();
        Map<UUID, SkuProductSnapshot> result = new LinkedHashMap<>();
        List<UUID> missingIds = new ArrayList<>();

        for (UUID id : distinctIds) {
            CachedSnapshot cached = snapshotCache.get(id);
            if (cached != null && !cached.isExpired(now)) {
                result.put(id, cached.snapshot());
            } else {
                if (cached != null) {
                    snapshotCache.remove(id, cached);
                }
                missingIds.add(id);
            }
        }

        if (missingIds.isEmpty()) {
            return result;
        }

        for (int start = 0; start < missingIds.size(); start += MAX_BATCH_SIZE) {
            List<UUID> chunk = missingIds.subList(start, Math.min(start + MAX_BATCH_SIZE, missingIds.size()));
            fetchBatchChunk(chunk, result);
        }

        return result;
    }

    private void fetchBatchChunk(List<UUID> chunk, Map<UUID, SkuProductSnapshot> result) {
        String joinedIds = chunk.stream().map(UUID::toString).collect(Collectors.joining(","));
        try {
            Map<String, Object> body = restClient.get()
                    .uri("/api/v1/internal/catalog/skus/batch?skuIds={skuIds}", joinedIds)
                    .header(INTERNAL_TOKEN_HEADER, internalToken)
                    .retrieve()
                    .body(new ParameterizedTypeReference<Map<String, Object>>() {});

            if (body == null) {
                return;
            }

            Object dataObj = body.get("data");
            if (!(dataObj instanceof List<?> items)) {
                return;
            }

            long expiresAt = System.currentTimeMillis() + CACHE_TTL_MILLIS;
            Set<UUID> requestedSet = Set.copyOf(chunk);

            for (Object rawItem : items) {
                if (!(rawItem instanceof Map<?, ?> item)) {
                    continue;
                }
                UUID productId = parseUuid(item.get("productId") != null ? item.get("productId") : item.get("product_id"));
                UUID variantId = parseUuid(item.get("variantId") != null ? item.get("variantId") : item.get("variant_id"));
                if (variantId == null && productId == null) {
                    continue;
                }
                String productName = trimToNull(item.get("productName") != null ? item.get("productName") : item.get("product_name"));
                String productDescription = trimToNull(item.get("productDescription") != null ? item.get("productDescription") : item.get("product_description"));
                String productCondition = trimToNull(item.get("productCondition") != null ? item.get("productCondition") : item.get("product_condition"));
                String categoryName = trimToNull(item.get("categoryName") != null ? item.get("categoryName") : item.get("category_name"));
                String variantName = trimToNull(item.get("variantName") != null ? item.get("variantName") : item.get("variant_name"));
                String imageUrl = trimToNull(item.get("imageUrl") != null ? item.get("imageUrl") : item.get("image_url"));
                List<String> imageUrls = extractStringList(item.get("imageUrls") != null ? item.get("imageUrls") : item.get("image_urls"));
                if (imageUrls.isEmpty() && imageUrl != null) {
                    imageUrls = List.of(imageUrl);
                }
                String skuCode = extractSkuCode(item);
                boolean eligible = Boolean.TRUE.equals(item.get("eligible"));

                UUID primaryKey = variantId != null ? variantId : productId;
                SkuProductSnapshot snapshot = new SkuProductSnapshot(
                        productId,
                        primaryKey,
                        productName,
                        imageUrl,
                        eligible,
                        skuCode,
                        productDescription,
                        productCondition,
                        categoryName,
                        variantName,
                        imageUrls,
                        null,
                        null,
                        null
                );

                if (variantId != null && requestedSet.contains(variantId)) {
                    snapshotCache.put(variantId, new CachedSnapshot(snapshot, expiresAt));
                    result.put(variantId, snapshot);
                }
                if (productId != null && requestedSet.contains(productId) && !result.containsKey(productId)) {
                    snapshotCache.put(productId, new CachedSnapshot(snapshot, expiresAt));
                    result.put(productId, snapshot);
                }
            }
        } catch (Exception ex) {
            log.warn("Catalog batch snapshot lookup failed for {} SKUs (returning cached/empty fallback): {}",
                    chunk.size(), ex.getMessage());
        }
    }

    private static String extractSkuCode(Map<?, ?> data) {
        if (data == null) {
            return null;
        }
        for (String key : List.of("sku", "skuCode", "sku_code")) {
            Object raw = data.get(key);
            String val = trimToNull(raw);
            if (val != null) {
                return val;
            }
        }
        return null;
    }

    private static UUID parseUuid(Object raw) {
        if (raw == null) {
            return null;
        }
        try {
            return UUID.fromString(raw.toString().trim());
        } catch (IllegalArgumentException ex) {
            return null;
        }
    }

    private static String trimToNull(Object raw) {
        if (raw == null) {
            return null;
        }
        String s = raw.toString().trim();
        return s.isBlank() ? null : s;
    }

    private static List<String> extractStringList(Object raw) {
        if (!(raw instanceof Collection<?> col)) {
            return List.of();
        }
        return col.stream()
                .map(RestCatalogOwnershipAdapter::trimToNull)
                .filter(Objects::nonNull)
                .distinct()
                .toList();
    }
}
