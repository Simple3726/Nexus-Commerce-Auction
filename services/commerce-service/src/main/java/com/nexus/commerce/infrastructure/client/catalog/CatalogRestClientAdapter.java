package com.nexus.commerce.infrastructure.client.catalog;

import com.nexus.commerce.application.port.out.CatalogCategorySnapshot;
import com.nexus.commerce.application.port.out.CatalogClientPort;
import com.nexus.commerce.application.port.out.CatalogPropertyDetails;
import com.nexus.commerce.application.port.out.CatalogVariantDetails;
import com.nexus.commerce.domain.exception.CommerceErrorCode;
import com.nexus.commerce.infrastructure.client.catalog.dto.CatalogProductDto;
import com.nexus.commerce.infrastructure.client.catalog.dto.CatalogVariantDto;
import com.nexus.common.api.ApiResponse;
import com.nexus.common.exception.BusinessException;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import org.springframework.web.client.RestClientResponseException;

import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;

@Component
@RequiredArgsConstructor
@Slf4j
public class CatalogRestClientAdapter implements CatalogClientPort {

    private static final long DEFAULT_CACHE_TTL_MS = 30_000L;
    private static final int MAX_CACHE_ENTRIES = 1_000;
    private static final int CATEGORY_BATCH_CHUNK_SIZE = 50;

    private final RestClient catalogRestClient;

    @Value("${nexus.catalog-service.cache-ttl-ms:30000}")
    private long cacheTtlMs = DEFAULT_CACHE_TTL_MS;

    @Value("${nexus.internal.token:nexus-internal-secret-token}")
    private String internalToken = "nexus-internal-secret-token";

    private final Map<UUID, CacheEntry<CatalogProductDto>> productCache = new ConcurrentHashMap<>();
    private final Map<UUID, CacheEntry<List<CatalogVariantDto>>> variantsCache = new ConcurrentHashMap<>();
    private final Map<UUID, CacheEntry<CatalogCategoryDto>> categoryCache = new ConcurrentHashMap<>();
    private final Map<UUID, CacheEntry<CatalogCategorySnapshot>> productCategorySnapshotCache = new ConcurrentHashMap<>();

    private record CacheEntry<T>(T value, long expiresAtMillis) {
        boolean isExpired(long nowMillis) {
            return nowMillis >= expiresAtMillis;
        }
    }

    public void clearCache() {
        productCache.clear();
        variantsCache.clear();
        categoryCache.clear();
        productCategorySnapshotCache.clear();
    }

    private <K, V> V getCached(Map<K, CacheEntry<V>> cache, K key) {
        if (key == null ||effectiveCacheTtlMs() <= 0) {
            return null;
        }
        CacheEntry<V> entry = cache.get(key);
        if (entry == null) {
            return null;
        }
        if (entry.isExpired(System.currentTimeMillis())) {
            cache.remove(key, entry);
            return null;
        }
        return entry.value();
    }

    private <K, V> void putCached(Map<K, CacheEntry<V>> cache, K key, V value) {
        long ttl = effectiveCacheTtlMs();
        if (key == null || value == null || ttl <= 0) {
            return;
        }
        if (cache.size() >= MAX_CACHE_ENTRIES) {
            long now = System.currentTimeMillis();
            cache.entrySet().removeIf(e -> e.getValue().isExpired(now));
            if (cache.size() >= MAX_CACHE_ENTRIES) {
                cache.clear();
            }
        }
        cache.put(key, new CacheEntry<>(value, System.currentTimeMillis() + ttl));
    }

    private long effectiveCacheTtlMs() {
        return cacheTtlMs;
    }

    private CatalogProductDto fetchProductWithCache(UUID productId) {
        CatalogProductDto cached = getCached(productCache, productId);
        if (cached != null) {
            return cached;
        }
        ApiResponse<CatalogProductDto> productResponse = catalogRestClient.get()
                .uri("/api/v1/products/{productId}", productId)
                .retrieve()
                .body(new ParameterizedTypeReference<>() {});
        CatalogProductDto product = productResponse != null && productResponse.success()
                ? productResponse.data() : null;
        if (product != null && product.id() != null) {
            putCached(productCache, productId, product);
        }
        return product;
    }

    private List<CatalogVariantDto> fetchVariantsWithCache(UUID productId) {
        List<CatalogVariantDto> cached = getCached(variantsCache, productId);
        if (cached != null) {
            return cached;
        }
        ApiResponse<List<CatalogVariantDto>> variantsResponse = catalogRestClient.get()
                .uri("/api/v1/products/{productId}/variants", productId)
                .retrieve()
                .body(new ParameterizedTypeReference<>() {});
        List<CatalogVariantDto> variants = variantsResponse != null && variantsResponse.success() && variantsResponse.data() != null
                ? List.copyOf(variantsResponse.data()) : List.of();
        putCached(variantsCache, productId, variants);
        return variants;
    }

    private CatalogCategoryDto fetchCategoryWithCache(UUID categoryId) {
        CatalogCategoryDto cached = getCached(categoryCache, categoryId);
        if (cached != null) {
            return cached;
        }
        ApiResponse<CatalogCategoryDto> catResp = catalogRestClient.get()
                .uri("/api/v1/categories/{id}", categoryId)
                .retrieve()
                .body(new ParameterizedTypeReference<>() {});
        CatalogCategoryDto category = catResp != null && catResp.success() ? catResp.data() : null;
        if (category != null) {
            putCached(categoryCache, categoryId, category);
        }
        return category;
    }

    @Override
    public CatalogVariantDetails getVariantDetails(UUID productId, String sku) {
        if (productId == null || sku == null || sku.isBlank()) {
            throw new BusinessException(CommerceErrorCode.VARIANT_NOT_FOUND);
        }

        try {
            // 1. Fetch Product (cached)
            CatalogProductDto product = fetchProductWithCache(productId);

            if (product == null || product.id() == null) {
                throw new BusinessException(CommerceErrorCode.PRODUCT_NOT_AVAILABLE);
            }

            // 2. Fetch Variants (cached)
            List<CatalogVariantDto> variants = fetchVariantsWithCache(productId);

            CatalogVariantDto matchedVariant = variants.stream()
                    .filter(v -> v.sku() != null && sku.equalsIgnoreCase(v.sku()))
                    .findFirst()
                    .orElse(null);

            if (matchedVariant == null && !variants.isEmpty()) {
                matchedVariant = variants.stream()
                        .filter(v -> "ACTIVE".equalsIgnoreCase(v.status()))
                        .findFirst()
                        .orElse(variants.get(0));
            }

            if (matchedVariant == null) {
                java.math.BigDecimal fallbackPrice = product.displayPrice() != null ? product.displayPrice() : java.math.BigDecimal.ZERO;
                return new CatalogVariantDetails(
                        productId,
                        productId,
                        product.sellerId(),
                        sku != null && !sku.isBlank() ? sku : "SKU-" + productId.toString().substring(0, 8).toUpperCase(),
                        fallbackPrice,
                        "VND",
                        product.status() != null ? product.status() : "ACTIVE",
                        "ACTIVE",
                        product.name(),
                        "Standard"
                );
            }

            return new CatalogVariantDetails(
                    productId,
                    matchedVariant.id(),
                    product.sellerId(),
                    matchedVariant.sku(),
                    matchedVariant.price(),
                    "VND",
                    product.status(),
                    matchedVariant.status(),
                    product.name(),
                    matchedVariant.variantName()
            );

        } catch (BusinessException ex) {
            throw ex;
        } catch (RestClientResponseException ex) {
            if (HttpStatus.NOT_FOUND.value() == ex.getStatusCode().value()) {
                throw new BusinessException(CommerceErrorCode.PRODUCT_NOT_AVAILABLE);
            }
            log.warn("Catalog service returned error: status={}, body={}", ex.getStatusCode(), ex.getResponseBodyAsString());
            throw new BusinessException(CommerceErrorCode.CATALOG_SERVICE_UNAVAILABLE);
        } catch (RestClientException ex) {
            log.warn("Catalog service is unavailable: {}", ex.getMessage());
            throw new BusinessException(CommerceErrorCode.CATALOG_SERVICE_UNAVAILABLE);
        }
    }

    @Override
    public Optional<CatalogVariantDetails> getVariantDetailsById(UUID productId, UUID skuId) {
        if (productId == null || skuId == null) {
            return Optional.empty();
        }

        try {
            CatalogProductDto loadedProduct = null;
            try {
                loadedProduct = fetchProductWithCache(productId);
            } catch (Exception ex) {
                log.warn("Failed to fetch product {} in getVariantDetailsById: {}", productId, ex.getMessage());
            }
            final CatalogProductDto product = loadedProduct;

            List<CatalogVariantDto> variants = fetchVariantsWithCache(productId);

            Optional<CatalogVariantDetails> matched = variants.stream()
                    .filter(v -> skuId.equals(v.id()))
                    .findFirst()
                    .map(v -> new CatalogVariantDetails(
                            productId,
                            v.id(),
                            product != null ? product.sellerId() : null,
                            v.sku(),
                            v.price(),
                            "VND",
                            product != null && product.status() != null ? product.status() : "ACTIVE",
                            v.status(),
                            product != null ? product.name() : null,
                            v.variantName()
                    ));

            if (matched.isPresent()) {
                return matched;
            }

            // Fallback for simple products or when skuId equals productId or variant list is empty
            if (variants.isEmpty() || skuId.equals(productId)) {
                CatalogProductDto fallbackProduct = product;
                if (fallbackProduct == null) {
                    try {
                        fallbackProduct = fetchProductWithCache(productId);
                    } catch (Exception ex) {
                        log.warn("Failed to fetch product for variant fallback: {}", ex.getMessage());
                    }
                }
                if (fallbackProduct != null) {
                    return Optional.of(new CatalogVariantDetails(
                            productId,
                            productId,
                            fallbackProduct.sellerId(),
                            "SKU-" + productId.toString().substring(0, 8).toUpperCase(),
                            fallbackProduct.displayPrice() != null ? fallbackProduct.displayPrice() : java.math.BigDecimal.ZERO,
                            "VND",
                            fallbackProduct.status() != null ? fallbackProduct.status() : "ACTIVE",
                            "ACTIVE",
                            fallbackProduct.name(),
                            "Standard"
                    ));
                }
            }

            return Optional.empty();
        } catch (RestClientResponseException ex) {
            if (HttpStatus.NOT_FOUND.value() == ex.getStatusCode().value()) {
                log.info("Catalog product {} or variant {} not found (404), returning empty", productId, skuId);
                return Optional.empty();
            }
            log.warn("Catalog service returned error while fetching variant by id: status={}", ex.getStatusCode());
            throw new BusinessException(CommerceErrorCode.CATALOG_SERVICE_UNAVAILABLE);
        } catch (RestClientException ex) {
            log.warn("Catalog service is unavailable while fetching variant by id: {}", ex.getMessage());
            throw new BusinessException(CommerceErrorCode.CATALOG_SERVICE_UNAVAILABLE);
        }
    }

    @Override
    public CatalogPropertyDetails getPropertyDetails(String propertyId) {
        if (propertyId == null || propertyId.isBlank()) {
            throw new BusinessException(CommerceErrorCode.RE_PROPERTY_NOT_FOUND);
        }

        String trimmedId = propertyId.trim();
        try {
            ApiResponse<CatalogProductDto> response = catalogRestClient.get()
                    .uri("/api/v1/products/{productId}", trimmedId)
                    .retrieve()
                    .body(new ParameterizedTypeReference<>() {});

            CatalogProductDto product = response != null && response.success()
                    ? response.data() : null;

            if (product == null) {
                throw new BusinessException(CommerceErrorCode.RE_PROPERTY_NOT_FOUND);
            }

            String resolvedId = product.id() != null ? product.id().toString() : trimmedId;
            return new CatalogPropertyDetails(
                    resolvedId,
                    product.name(),
                    product.displayPrice(),
                    product.location(),
                    product.beds(),
                    product.baths(),
                    product.area(),
                    product.status(),
                    product.realEstateCategory(),
                    product.sellerId(),
                    product.agentName(),
                    product.agentPhone(),
                    product.configuredTimeSlots()
            );
        } catch (BusinessException ex) {
            throw ex;
        } catch (RestClientResponseException ex) {
            if (HttpStatus.NOT_FOUND.value() == ex.getStatusCode().value()
                    || HttpStatus.BAD_REQUEST.value() == ex.getStatusCode().value()) {
                throw new BusinessException(CommerceErrorCode.RE_PROPERTY_NOT_FOUND);
            }
            log.warn("Catalog service returned error while fetching property {}: status={}", trimmedId, ex.getStatusCode());
            throw new BusinessException(CommerceErrorCode.CATALOG_SERVICE_UNAVAILABLE);
        } catch (RestClientException ex) {
            log.warn("Catalog service is unavailable while fetching property {}: {}", trimmedId, ex.getMessage());
            throw new BusinessException(CommerceErrorCode.CATALOG_SERVICE_UNAVAILABLE);
        }
    }

    @Override
    public Optional<CatalogCategorySnapshot> getProductCategory(UUID productId) {
        if (productId == null) {
            return Optional.empty();
        }
        CatalogCategorySnapshot cachedSnapshot = getCached(productCategorySnapshotCache, productId);
        if (cachedSnapshot != null && cachedSnapshot.categoryId() != null) {
            return Optional.of(cachedSnapshot);
        }
        try {
            CatalogProductDto product = fetchProductWithCache(productId);
            if (product != null) {
                UUID categoryId = product.resolvedCategoryId();
                String categoryName = product.resolvedCategoryName();
                if (categoryId != null) {
                    if (categoryName == null || categoryName.isBlank()) {
                        try {
                            CatalogCategoryDto category = fetchCategoryWithCache(categoryId);
                            if (category != null && category.name() != null && !category.name().isBlank()) {
                                categoryName = category.name().trim();
                            }
                        } catch (Exception ex) {
                            log.debug("Could not resolve category name for {}: {}", categoryId, ex.getMessage());
                        }
                    }
                    CatalogCategorySnapshot snapshot = new CatalogCategorySnapshot(categoryId, categoryName);
                    putCached(productCategorySnapshotCache, productId, snapshot);
                    return Optional.of(snapshot);
                }
            }
        } catch (Exception ex) {
            log.debug("Could not resolve public product category for {}: {}", productId, ex.getMessage());
        }

        Map<UUID, CatalogCategorySnapshot> batch = fetchInternalProductCategoriesBatch(List.of(productId));
        CatalogCategorySnapshot fromInternal = batch.get(productId);
        if (fromInternal != null && fromInternal.categoryId() != null) {
            putCached(productCategorySnapshotCache, productId, fromInternal);
            return Optional.of(fromInternal);
        }
        return Optional.empty();
    }

    @Override
    public Optional<String> getProductPrimaryImageUrl(UUID productId) {
        if (productId == null) {
            return Optional.empty();
        }
        try {
            CatalogProductDto product = fetchProductWithCache(productId);
            if (product != null) {
                String primaryUrl = product.resolvedPrimaryImageUrl();
                if (primaryUrl != null && !primaryUrl.isBlank()) {
                    return Optional.of(primaryUrl);
                }
            }
        } catch (Exception ex) {
            log.debug("Could not resolve primary image URL for product {}: {}", productId, ex.getMessage());
        }
        return Optional.empty();
    }

    @Override
    public Map<UUID, CatalogCategorySnapshot> getProductCategories(java.util.Collection<UUID> productIds) {
        if (productIds == null || productIds.isEmpty()) {
            return Map.of();
        }
        Map<UUID, CatalogCategorySnapshot> resolved = new java.util.LinkedHashMap<>();
        List<UUID> uncached = new java.util.ArrayList<>();
        for (UUID productId : productIds) {
            if (productId == null || resolved.containsKey(productId) || uncached.contains(productId)) {
                continue;
            }
            CatalogCategorySnapshot cached = getCached(productCategorySnapshotCache, productId);
            if (cached != null && cached.categoryId() != null) {
                resolved.put(productId, cached);
            } else {
                uncached.add(productId);
            }
        }

        if (!uncached.isEmpty()) {
            for (int i = 0; i < uncached.size(); i += CATEGORY_BATCH_CHUNK_SIZE) {
                List<UUID> chunk = uncached.subList(i, Math.min(i + CATEGORY_BATCH_CHUNK_SIZE, uncached.size()));
                Map<UUID, CatalogCategorySnapshot> batchResolved = fetchInternalProductCategoriesBatch(chunk);
                for (Map.Entry<UUID, CatalogCategorySnapshot> entry : batchResolved.entrySet()) {
                    if (entry.getKey() != null && entry.getValue() != null && entry.getValue().categoryId() != null) {
                        resolved.put(entry.getKey(), entry.getValue());
                        putCached(productCategorySnapshotCache, entry.getKey(), entry.getValue());
                    }
                }
            }
            for (UUID productId : uncached) {
                if (!resolved.containsKey(productId)) {
                    getProductCategory(productId).ifPresent(snapshot -> resolved.put(productId, snapshot));
                }
            }
        }
        return resolved;
    }

    private Map<UUID, CatalogCategorySnapshot> fetchInternalProductCategoriesBatch(List<UUID> productIds) {
        if (productIds == null || productIds.isEmpty()) {
            return Map.of();
        }
        try {
            String idsParam = productIds.stream()
                    .filter(java.util.Objects::nonNull)
                    .map(UUID::toString)
                    .distinct()
                    .reduce((a, b) -> a + "," + b)
                    .orElse("");
            if (idsParam.isEmpty()) {
                return Map.of();
            }
            String tokenToUse = (internalToken != null && !internalToken.isBlank())
                    ? internalToken
                    : "nexus-internal-secret-token";
            ApiResponse<List<InternalProductCategoryItemDto>> resp = catalogRestClient.get()
                    .uri("/api/v1/internal/catalog/products/categories?productIds={ids}", idsParam)
                    .header("X-Internal-Token", tokenToUse)
                    .retrieve()
                    .body(new ParameterizedTypeReference<>() {});
            if (resp == null || !resp.success() || resp.data() == null) {
                return Map.of();
            }
            Map<UUID, CatalogCategorySnapshot> result = new java.util.LinkedHashMap<>();
            for (InternalProductCategoryItemDto item : resp.data()) {
                if (item != null && item.productId() != null && item.categoryId() != null) {
                    result.put(item.productId(), new CatalogCategorySnapshot(item.categoryId(), item.categoryName()));
                }
            }
            return result;
        } catch (Exception ex) {
            log.debug("Batch category lookup failed ({}): {}", productIds.size(), ex.getMessage());
            return Map.of();
        }
    }

    @com.fasterxml.jackson.annotation.JsonIgnoreProperties(ignoreUnknown = true)
    private record CatalogCategoryDto(UUID id, String name) {
    }

    @com.fasterxml.jackson.annotation.JsonIgnoreProperties(ignoreUnknown = true)
    record InternalProductCategoryItemDto(UUID productId, UUID categoryId, String categoryName) {
    }
}
