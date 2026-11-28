package com.nexus.commerce.application.port.out;

import java.util.Collection;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

public interface CatalogClientPort {
    CatalogVariantDetails getVariantDetails(UUID productId, String sku);
    Optional<CatalogVariantDetails> getVariantDetailsById(UUID productId, UUID skuId);

    default CatalogPropertyDetails getPropertyDetails(String propertyId) {
        throw new UnsupportedOperationException("getPropertyDetails is not implemented");
    }

    default Optional<CatalogCategorySnapshot> getProductCategory(UUID productId) {
        return Optional.empty();
    }

    default Optional<String> getProductPrimaryImageUrl(UUID productId) {
        return Optional.empty();
    }

    default Map<UUID, CatalogCategorySnapshot> getProductCategories(Collection<UUID> productIds) {
        if (productIds == null || productIds.isEmpty()) {
            return Map.of();
        }
        Map<UUID, CatalogCategorySnapshot> resolved = new LinkedHashMap<>();
        for (UUID productId : productIds) {
            if (productId == null || resolved.containsKey(productId)) {
                continue;
            }
            getProductCategory(productId).ifPresent(snapshot -> resolved.put(productId, snapshot));
        }
        return resolved;
    }
}
