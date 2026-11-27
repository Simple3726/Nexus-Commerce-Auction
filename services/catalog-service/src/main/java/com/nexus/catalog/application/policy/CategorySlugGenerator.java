package com.nexus.catalog.application.policy;

import java.text.Normalizer;
import java.util.Locale;
import java.util.UUID;
import java.util.function.Predicate;

/**
 * Generates clean ASCII kebab-case SEO slugs from category names (including Vietnamese diacritics).
 */
public final class CategorySlugGenerator {

    private static final int MAX_BASE_LENGTH = 165;

    private CategorySlugGenerator() {
    }

    public static String toBaseSlug(String name) {
        if (name == null || name.isBlank()) {
            return "";
        }
        String replaced = name
                .replace('\u0111', 'd')
                .replace('\u0110', 'd');
        String decomposed = Normalizer.normalize(replaced, Normalizer.Form.NFD)
                .replaceAll("\\p{InCombiningDiacriticalMarks}+", "");
        String slug = decomposed
                .toLowerCase(Locale.ROOT)
                .replaceAll("[^a-z0-9]+", "-")
                .replaceAll("^-+|-+$", "")
                .replaceAll("-{2,}", "-");
        if (slug.length() > MAX_BASE_LENGTH) {
            slug = slug.substring(0, MAX_BASE_LENGTH).replaceAll("-+$", "");
        }
        return slug;
    }

    public static String generateUniqueSlug(String name, UUID fallbackId, Predicate<String> existsChecker) {
        String base = toBaseSlug(name);
        if (base.isEmpty()) {
            base = fallbackId != null ? fallbackId.toString() : "category";
        }
        if (existsChecker == null || !existsChecker.test(base)) {
            return base;
        }
        int suffix = 2;
        while (true) {
            String candidate = base + "-" + suffix;
            if (candidate.length() > 180) {
                int maxPrefix = Math.max(1, 180 - String.valueOf(suffix).length() - 1);
                candidate = base.substring(0, Math.min(base.length(), maxPrefix)).replaceAll("-+$", "") + "-" + suffix;
            }
            if (!existsChecker.test(candidate)) {
                return candidate;
            }
            suffix++;
        }
    }
}
