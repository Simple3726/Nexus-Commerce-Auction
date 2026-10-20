package com.nexus.catalog.domain.model;

/**
 * Canonical currency policy for Catalog product prices.
 *
 * <p>NEXUS Catalog uses VND only. Currency conversion and multi-currency
 * pricing are deliberately outside this bounded context.</p>
 */
public final class ProductCurrencyPolicy {

    public static final String VND = "VND";

    private ProductCurrencyPolicy() {
    }

    public static String defaultCurrency() {
        return VND;
    }

    public static boolean isSupported(String currency) {
        return VND.equals(currency);
    }
}
