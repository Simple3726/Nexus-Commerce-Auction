package com.nexus.commerce.application.port.out;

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
}
