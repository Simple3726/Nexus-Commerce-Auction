package com.nexus.catalog.domain.model;

import java.util.Locale;

/**
 * Domain classification of a product or category vertical.
 * Used for deterministic category eligibility without relying on product names or display titles.
 */
public enum ProductDomainType {
    STANDARD,
    JOBS,
    REAL_ESTATE,
    PRIVATE_SALES;

    public static ProductDomainType fromString(String value) {
        if (value == null || value.isBlank()) {
            return STANDARD;
        }
        try {
            return ProductDomainType.valueOf(value.trim().toUpperCase(Locale.ROOT));
        } catch (IllegalArgumentException ex) {
            return STANDARD;
        }
    }
}

