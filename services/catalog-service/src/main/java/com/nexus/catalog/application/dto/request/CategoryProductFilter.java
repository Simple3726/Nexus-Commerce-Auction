package com.nexus.catalog.application.dto.request;

import com.nexus.catalog.domain.model.ProductCondition;
import java.math.BigDecimal;

/**
 * Typed, already-validated filter for Function 24. The REST layer owns parsing
 * user input; persistence receives only these fixed values and bound parameters.
 */
public record CategoryProductFilter(
        BigDecimal minPrice,
        BigDecimal maxPrice,
        ProductCondition condition,
        CategoryProductSort sort
) {
    public CategoryProductFilter {
        sort = sort == null ? CategoryProductSort.NEWEST : sort;
    }

    public static CategoryProductFilter defaults() {
        return new CategoryProductFilter(null, null, null, CategoryProductSort.NEWEST);
    }

    public boolean isDefault() {
        return minPrice == null && maxPrice == null && condition == null && sort == CategoryProductSort.NEWEST;
    }

    /**
     * Price filtering and price ordering are meaningful only inside Catalog's
     * canonical VND price set. A condition-only/newest request preserves the
     * established public visibility of legacy currencies.
     */
    public boolean requiresVndPrice() {
        return minPrice != null || maxPrice != null || sort != CategoryProductSort.NEWEST;
    }
}
