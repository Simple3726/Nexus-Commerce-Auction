package com.nexus.user.domain.model.address;

import java.math.BigDecimal;
import java.text.Normalizer;
import java.util.Arrays;
import java.util.HashSet;
import java.util.Locale;
import java.util.Set;
import java.util.regex.Pattern;

public final class AddressNormalizationUtils {

    private static final double EARTH_RADIUS_METERS = 6_371_000.0;
    private static final Pattern REPEATED_CHAR_SPAM = Pattern.compile("([a-z])\\1{3,}");
    private static final Pattern CONSECUTIVE_CONSONANTS = Pattern.compile("[bcdfghjklmnpqrstvwxz]{5,}");
    private static final Pattern LEADING_HOUSE_ALLEY_NO = Pattern.compile("^\\d+(/[a-z0-9-]+)*\\s*");
    private static final Set<String> ROAD_STOPWORDS = Set.of(
            "duong", "hem", "ngo", "ngach", "pho", "ap", "thon", "to", "khu",
            "tinh", "quoc", "lo", "dai", "so", "nha", "kp", "ql", "tl", "street", "road"
    );

    private AddressNormalizationUtils() {
    }

    public static String normalizeAdminName(String value) {
        if (value == null || value.isBlank()) {
            return "";
        }
        String ascii = Normalizer.normalize(value, Normalizer.Form.NFD)
                .replaceAll("\\p{M}", "")
                .toLowerCase(Locale.ROOT)
                .replace('đ', 'd')
                .replace("tp.", "tp ")
                .replace("tp ", "thanh pho ")
                .replaceAll("[^a-z0-9]+", " ")
                .trim();

        return ascii
                .replaceFirst("^(thanh pho|tinh|phuong|xa|thi tran|dac khu)\\s+", "")
                .replaceAll("\\b0+(\\d+)", "$1")
                .trim();
    }

    public static String normalizeStreetText(String value) {
        if (value == null || value.isBlank()) {
            return "";
        }
        String ascii = Normalizer.normalize(value, Normalizer.Form.NFD)
                .replaceAll("\\p{M}", "")
                .toLowerCase(Locale.ROOT)
                .replace('đ', 'd')
                .replaceAll("\\s*/\\s*", "/")
                .replaceAll("\\s*-\\s*", "-")
                .replaceAll("[^a-z0-9/\\-]+", " ")
                .replaceAll("\\s*/\\s*", "/")
                .replaceAll("\\s*-\\s*", "-")
                .trim();
        return ascii;
    }

    public static String normalizeCountry(String value) {
        if (value == null || value.isBlank()) {
            return "vietnam";
        }
        String ascii = Normalizer.normalize(value, Normalizer.Form.NFD)
                .replaceAll("\\p{M}", "")
                .toLowerCase(Locale.ROOT)
                .replace('đ', 'd')
                .replaceAll("[^a-z0-9]+", " ")
                .trim();
        if (ascii.isEmpty() || "viet nam".equals(ascii) || "vietnam".equals(ascii) || "vn".equals(ascii)) {
            return "vietnam";
        }
        return ascii;
    }

    /**
     * Rejects blank inputs, repeated character spam ("aaaaaa"), pure numbers, and consonant-mash gibberish
     * before dispatching billable external Google Geocoding calls.
     */
    public static boolean hasMeaningfulStreetTokens(String streetAddress) {
        String norm = normalizeStreetText(streetAddress);
        if (norm.length() < 4 || REPEATED_CHAR_SPAM.matcher(norm.replace(" ", "")).find()) {
            return false;
        }
        boolean hasAlphaWord = false;
        for (String token : norm.split("\\s+")) {
            if (token.matches(".*[a-z]{2,}.*")) {
                String lettersOnly = token.replaceAll("[^a-z]", "");
                if (lettersOnly.length() >= 2) {
                    if (!lettersOnly.matches(".*[aeiouy].*") || CONSECUTIVE_CONSONANTS.matcher(lettersOnly).find()) {
                        return false;
                    }
                    hasAlphaWord = true;
                }
            }
        }
        return hasAlphaWord;
    }

    /**
     * Normalizes common Vietnamese road abbreviations (hem/ngo/duong/ql/tl) and strips leading house numbers
     * to check whether the provider route/street agrees with user-submitted street text.
     */
    public static boolean streetRoadAgrees(String inputStreet, String providerRoute, String providerFormatted) {
        String inputRoad = stripLeadingHouseAndExpandRoadTerms(inputStreet);
        if (inputRoad.isBlank()) {
            return false;
        }
        String candidate = (providerRoute != null && !providerRoute.isBlank())
                ? providerRoute
                : providerFormatted;
        if (candidate == null || candidate.isBlank()) {
            return false;
        }
        String targetRoad = stripLeadingHouseAndExpandRoadTerms(candidate);
        if (targetRoad.isBlank()) {
            return false;
        }
        if (targetRoad.contains(inputRoad) || inputRoad.contains(targetRoad)) {
            return true;
        }

        Set<String> inputTokens = significantTokens(inputRoad);
        Set<String> targetTokens = significantTokens(targetRoad);
        if (inputTokens.isEmpty() || targetTokens.isEmpty()) {
            return false;
        }
        int overlap = 0;
        for (String tok : inputTokens) {
            if (targetTokens.contains(tok)) {
                overlap++;
            }
        }
        return overlap >= Math.min(2, inputTokens.size())
                || (inputTokens.size() == 1 && overlap == 1);
    }

    public static double haversineMeters(BigDecimal lat1, BigDecimal lng1, BigDecimal lat2, BigDecimal lng2) {
        if (lat1 == null || lng1 == null || lat2 == null || lng2 == null) {
            return Double.POSITIVE_INFINITY;
        }
        double phi1 = Math.toRadians(lat1.doubleValue());
        double phi2 = Math.toRadians(lat2.doubleValue());
        double dPhi = Math.toRadians(lat2.doubleValue() - lat1.doubleValue());
        double dLambda = Math.toRadians(lng2.doubleValue() - lng1.doubleValue());
        double a = Math.sin(dPhi / 2.0) * Math.sin(dPhi / 2.0)
                + Math.cos(phi1) * Math.cos(phi2) * Math.sin(dLambda / 2.0) * Math.sin(dLambda / 2.0);
        double c = 2.0 * Math.atan2(Math.sqrt(a), Math.sqrt(Math.max(0.0, 1.0 - a)));
        return EARTH_RADIUS_METERS * c;
    }

    private static String stripLeadingHouseAndExpandRoadTerms(String raw) {
        String norm = normalizeStreetText(raw);
        norm = (" " + norm + " ")
                .replace(" d ", " duong ")
                .replace(" ql ", " quoc lo ")
                .replace(" tl ", " tinh lo ")
                .replace(" kp ", " khu pho ")
                .trim();
        return LEADING_HOUSE_ALLEY_NO.matcher(norm).replaceFirst("").trim();
    }

    private static Set<String> significantTokens(String normalizedRoad) {
        Set<String> tokens = new HashSet<>();
        Arrays.stream(normalizedRoad.split("\\s+"))
                .filter(t -> t.length() >= 2 && !ROAD_STOPWORDS.contains(t) && !t.matches("^\\d+$"))
                .forEach(tokens::add);
        return tokens;
    }
}
