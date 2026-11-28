package com.nexus.catalog.infrastructure.persistence;

import java.util.UUID;

/**
 * A category selected from a product's public-eligible memberships. It is
 * deliberately not derived from the legacy products.category_id anchor.
 */
public record ProductPublicCategoryRow(
        UUID productId,
        UUID categoryId,
        String categoryName,
        String categorySlug
) {
    public ProductPublicCategoryRow(UUID productId, UUID categoryId, String categoryName) {
        this(productId, categoryId, categoryName, null);
    }
}
