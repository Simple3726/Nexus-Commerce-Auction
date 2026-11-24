package com.nexus.user.domain.model.address;

import java.text.Normalizer;
import java.util.Locale;

public final class AddressNormalizationUtils {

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
}
