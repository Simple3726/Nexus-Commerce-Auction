package com.nexus.user.domain.model.address;

import java.text.Normalizer;
import java.util.Locale;
import java.util.Objects;
import java.util.Set;
import java.util.regex.Pattern;

/**
 * Semantic classification and structural integrity policy for sub-premise address details.
 *
 * <p>Canonical categories:</p>
 * <ul>
 *   <li>{@link SemanticCategory#LOCATION_CRITICAL}: Sub-destination units (apartment, room, floor,
 *       building/tower, block, lot, zone, gate, warehouse) bound into {@link CanonicalAddressFingerprint}.
 *       Changing any token here creates a distinct destination identity.</li>
 *   <li>{@link SemanticCategory#SAFE_FORMATTING}: Purely lexical/whitespace/diacritic/punctuation
 *       formatting variations of the exact same normalized address detail (e.g., {@code "12 / 4"} vs
 *       {@code "12/4"}, {@code "Apartment  201"} vs {@code "apartment 201"}).</li>
 *   <li>{@link SemanticCategory#DELIVERY_INSTRUCTIONS}: Courier notes ({@code deliveryNotes}), excluded
 *       from canonical destination fingerprinting and never invalidating address verification.</li>
 * </ul>
 */
public final class AddressDetailPolicy {

    public static final int MAX_DETAIL_LENGTH = 150;
    public static final int MAX_COMMA_SEGMENTS = 2;

    private static final Pattern SEGMENT_SPLIT = Pattern.compile("[,;]+");

    // Explicit street/alley/administrative/relative destination override indicators disallowed in addressDetail
    private static final Set<String> LOCATION_OVERRIDE_PHRASES = Set.of(
            "duong", "pho", "ngo", "hem", "ngach", "kiet", "quoc lo", "tinh lo",
            "dai lo", "cao toc", "khu cong nghiep", "kcn", "cum cn", "khu che xuat", "kcx",
            "khu do thi", "kdt", "thon", "ap", "xom", "to dan pho", "tdp",
            "phuong", "xa", "thi tran", "dac khu", "quan", "huyen", "thi xa", "tinh",
            "thanh pho", "tp", "viet nam", "vietnam", "so nha",
            "ke ben", "doi dien", "sau lung", "truoc cong", "nga tu", "nga ba", "vong xoay"
    );

    private static final Pattern LEADING_OVERRIDE_PREFIX = Pattern.compile(
            "^(?:gan|sau|doi dien|ke ben|truoc|ql|tl|dt)\\s+.*"
    );

    // Reject standalone bare street number + name ("45 Nguyen Hue") or "p ben thanh" ward shorthand ("p 5" or "p502" room OK, "p da kao" blocked)
    private static final Pattern LEADING_BARE_HOUSE_STREET = Pattern.compile(
            "^\\d+[a-z0-9/\\-]*\\s+[a-z]{2,}.*"
    );
    private static final Pattern WARD_SHORTHAND_PATTERN = Pattern.compile(
            "^p\\s+[a-z]{2,}.*"
    );

    private AddressDetailPolicy() {
    }

    public enum SemanticCategory {
        LOCATION_CRITICAL,
        SAFE_FORMATTING,
        DELIVERY_INSTRUCTIONS
    }

    public enum Classification {
        EMPTY,
        SAFE_INTERNAL_UNIT,
        LOCATION_CRITICAL_OR_SMUGGLING
    }

    public record Assessment(
            Classification classification,
            String normalizedValue,
            String rejectionReason
    ) {
        public boolean isSafeOrEmpty() {
            return classification != Classification.LOCATION_CRITICAL_OR_SMUGGLING;
        }
    }

    public static Assessment assess(String rawDetail) {
        if (rawDetail == null || rawDetail.isBlank()) {
            return new Assessment(Classification.EMPTY, "", null);
        }

        String trimmed = rawDetail.trim();
        if (trimmed.length() > MAX_DETAIL_LENGTH) {
            return new Assessment(
                    Classification.LOCATION_CRITICAL_OR_SMUGGLING,
                    normalizeForFingerprint(trimmed),
                    "addressDetail exceeds maximum allowed length of " + MAX_DETAIL_LENGTH + " characters"
            );
        }

        for (int i = 0; i < trimmed.length(); i++) {
            char c = trimmed.charAt(i);
            if (c < 0x20 || c == 0x7F) {
                return new Assessment(
                        Classification.LOCATION_CRITICAL_OR_SMUGGLING,
                        normalizeForFingerprint(trimmed),
                        "addressDetail contains invalid control characters"
                );
            }
        }

        String[] commaSegments = SEGMENT_SPLIT.split(trimmed);
        if (commaSegments.length > MAX_COMMA_SEGMENTS) {
            return new Assessment(
                    Classification.LOCATION_CRITICAL_OR_SMUGGLING,
                    normalizeForFingerprint(trimmed),
                    "addressDetail contains too many comma-separated segments and may attempt destination override"
            );
        }

        String wholeNormalized = normalizeAscii(trimmed);
        if (wholeNormalized.isEmpty()) {
            return new Assessment(Classification.EMPTY, "", null);
        }

        if (containsLocationOverridePhrase(wholeNormalized) || LEADING_OVERRIDE_PREFIX.matcher(wholeNormalized).matches()) {
            return new Assessment(
                    Classification.LOCATION_CRITICAL_OR_SMUGGLING,
                    normalizeForFingerprint(trimmed),
                    "addressDetail must contain sub-premise unit/floor/tower/gate/warehouse metadata only and cannot include street, alley, landmark, or administrative overrides"
            );
        }

        for (String segment : commaSegments) {
            String normSeg = normalizeAscii(segment);
            if (normSeg.isEmpty()) {
                return new Assessment(
                        Classification.LOCATION_CRITICAL_OR_SMUGGLING,
                        normalizeForFingerprint(trimmed),
                        "addressDetail contains empty unit segment"
                );
            }
            if (containsLocationOverridePhrase(normSeg)
                    || LEADING_OVERRIDE_PREFIX.matcher(normSeg).matches()
                    || LEADING_BARE_HOUSE_STREET.matcher(normSeg).matches()
                    || WARD_SHORTHAND_PATTERN.matcher(normSeg).matches()) {
                return new Assessment(
                        Classification.LOCATION_CRITICAL_OR_SMUGGLING,
                        normalizeForFingerprint(trimmed),
                        "addressDetail cannot contain street house-number lines or administrative qualifiers"
                );
            }
        }

        return new Assessment(Classification.SAFE_INTERNAL_UNIT, normalizeForFingerprint(trimmed), null);
    }

    public static boolean isSafeOrEmpty(String rawDetail) {
        return assess(rawDetail).isSafeOrEmpty();
    }

    /**
     * Canonical normalized representation of sub-premise detail bound directly into
     * {@link CanonicalAddressFingerprint}. Preserves equivalent formatting ({@code 12 / 4} == {@code 12/4},
     * whitespace/diacritics/case) while distinguishing distinct destinations such as
     * {@code Apartment 201} vs {@code Apartment 902}, {@code Tower A} vs {@code Tower B},
     * {@code Gate 1} vs {@code Gate 3}, and {@code Warehouse A} vs {@code Warehouse B}.
     */
    public static String normalizeForFingerprint(String rawDetail) {
        return AddressNormalizationUtils.normalizeStreetText(rawDetail);
    }

    public static SemanticCategory classifyDetailChange(String previousRaw, String nextRaw) {
        String prevNorm = normalizeForFingerprint(previousRaw);
        String nextNorm = normalizeForFingerprint(nextRaw);
        return Objects.equals(prevNorm, nextNorm)
                ? SemanticCategory.SAFE_FORMATTING
                : SemanticCategory.LOCATION_CRITICAL;
    }

    /**
     * Returns canonical normalized detail text bound into {@link CanonicalAddressFingerprint}.
     */
    public static String locationCriticalSegment(String rawDetail) {
        String norm = normalizeForFingerprint(rawDetail);
        return norm.isEmpty() ? null : norm;
    }

    private static boolean containsLocationOverridePhrase(String normalizedAscii) {
        String padded = " " + normalizedAscii + " ";
        for (String phrase : LOCATION_OVERRIDE_PHRASES) {
            if (padded.contains(" " + phrase + " ")) {
                return true;
            }
        }
        return false;
    }

    static String normalizeAscii(String value) {
        if (value == null || value.isBlank()) {
            return "";
        }
        return Normalizer.normalize(value, Normalizer.Form.NFD)
                .replaceAll("\\p{M}", "")
                .toLowerCase(Locale.ROOT)
                .replace('đ', 'd')
                .replaceAll("[^a-z0-9]+", " ")
                .trim();
    }
}
