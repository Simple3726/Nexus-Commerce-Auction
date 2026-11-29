package com.nexus.auction.domain.model;

import java.text.Normalizer;
import java.util.Locale;
import java.util.UUID;
import java.util.function.Predicate;
import java.util.regex.Pattern;

/**
 * Generates clean ASCII kebab-case SEO slugs from auction product names
 * (including Vietnamese diacritics) and validates incoming slug path segments.
 */
public final class AuctionSlugGenerator {

    public static final int MAX_BASE_LENGTH = 165;
    public static final int MAX_SLUG_LENGTH = 180;
    public static final int MAX_VALID_SLUG_LENGTH = 200;
    private static final Pattern VALID_SLUG_PATTERN = Pattern.compile("^[a-z0-9]+(?:-[a-z0-9]+)*$");

    private AuctionSlugGenerator() {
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
            base = "auction-" + shortId(fallbackId);
        }
        if (existsChecker == null || !existsChecker.test(base)) {
            return base;
        }
        int suffix = 2;
        while (true) {
            String suffixStr = "-" + suffix;
            int maxPrefix = Math.max(1, MAX_SLUG_LENGTH - suffixStr.length());
            String prefix = base.substring(0, Math.min(base.length(), maxPrefix)).replaceAll("-+$", "");
            if (prefix.isEmpty()) {
                prefix = "a";
            }
            String candidate = prefix + suffixStr;
            if (!existsChecker.test(candidate)) {
                return candidate;
            }
            suffix++;
        }
    }

    public static String toFallbackSlug(String name, UUID id) {
        String base = toBaseSlug(name);
        String shortId = shortId(id);
        if (base.isEmpty()) {
            return "auction-" + shortId;
        }
        int maxPrefix = Math.max(1, MAX_SLUG_LENGTH - shortId.length() - 1);
        String prefix = base.substring(0, Math.min(base.length(), maxPrefix)).replaceAll("-+$", "");
        if (prefix.isEmpty()) {
            return "auction-" + shortId;
        }
        return prefix + "-" + shortId;
    }

    public static boolean isValidSlug(String raw) {
        if (raw == null || raw.isEmpty() || raw.length() > MAX_VALID_SLUG_LENGTH) {
            return false;
        }
        return VALID_SLUG_PATTERN.matcher(raw).matches();
    }

    private static String shortId(UUID id) {
        if (id == null) {
            return UUID.randomUUID().toString().replace("-", "").substring(0, 8);
        }
        return id.toString().replace("-", "").substring(0, 8);
    }
}
