package com.nexus.catalog.domain.model;

/**
 * Public ownership context of a Category.
 *
 * <p>A {@code null} database value is reserved exclusively for legacy rows
 * awaiting an explicit classification; it is never a public context.</p>
 */
public enum CategoryScope {
    GLOBAL,
    STORE;

    public static CategoryScope fromRequest(String value) {
        if (value == null || value.isBlank()) {
            return null;
        }
        try {
            return CategoryScope.valueOf(value.trim().toUpperCase(java.util.Locale.ROOT));
        } catch (IllegalArgumentException ex) {
            return null;
        }
    }
}
