package com.nexus.user.domain.model.address;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.HexFormat;
import java.util.Locale;

/**
 * Computes a deterministic SHA-256 canonical destination fingerprint binding all location-critical
 * destination components: normalized country, provinceCode, wardCode, normalized streetAddress,
 * normalized sub-premise detail (apartment, floor, tower, gate, warehouse), quantized coordinates,
 * provider, and placeId.
 *
 * <p>Equivalent lexical formatting ({@code 12 / 4} vs {@code 12/4}, whitespace/diacritics/case)
 * produces the same digest, while courier {@code deliveryNotes} are excluded.</p>
 */
public final class CanonicalAddressFingerprint {

    private static final int COORD_SCALE = 6;

    private CanonicalAddressFingerprint() {
    }

    public static String compute(
            String country,
            String provinceCode,
            String wardCode,
            String streetAddress,
            String addressDetail,
            BigDecimal latitude,
            BigDecimal longitude,
            String provider,
            String placeId
    ) {
        String normCountry = AddressNormalizationUtils.normalizeCountry(country);
        String normProvince = provinceCode != null ? provinceCode.trim().toUpperCase(Locale.ROOT) : "";
        String normWard = wardCode != null ? wardCode.trim().toUpperCase(Locale.ROOT) : "";
        String normStreet = AddressNormalizationUtils.normalizeStreetText(streetAddress);
        String normDetail = AddressDetailPolicy.normalizeForFingerprint(addressDetail);
        String quantLat = latitude != null ? latitude.setScale(COORD_SCALE, RoundingMode.HALF_UP).toPlainString() : "";
        String quantLng = longitude != null ? longitude.setScale(COORD_SCALE, RoundingMode.HALF_UP).toPlainString() : "";
        String normProvider = provider != null ? provider.trim().toUpperCase(Locale.ROOT) : "";
        String normPlaceId = placeId != null ? placeId.trim() : "";

        StringBuilder payload = new StringBuilder(192);
        appendField(payload, normCountry);
        appendField(payload, normProvince);
        appendField(payload, normWard);
        appendField(payload, normStreet);
        appendField(payload, normDetail);
        appendField(payload, quantLat);
        appendField(payload, quantLng);
        appendField(payload, normProvider);
        appendField(payload, normPlaceId);

        return sha256Hex(payload.toString());
    }

    /**
     * Computes text-only canonical fingerprint (country, provinceCode, wardCode, streetAddress, addressDetail)
     * for single-use Pin Confirmation Challenge Tokens ({@code PCT}). Coordinates are excluded so pin adjustments
     * inside allowed drift bounds do not mutate administrative/street text.
     */
    public static String computeTextOnly(
            String country,
            String provinceCode,
            String wardCode,
            String streetAddress,
            String addressDetail
    ) {
        String normCountry = AddressNormalizationUtils.normalizeCountry(country);
        String normProvince = provinceCode != null ? provinceCode.trim().toUpperCase(Locale.ROOT) : "";
        String normWard = wardCode != null ? wardCode.trim().toUpperCase(Locale.ROOT) : "";
        String normStreet = AddressNormalizationUtils.normalizeStreetText(streetAddress);
        String normDetail = AddressDetailPolicy.normalizeForFingerprint(addressDetail);

        StringBuilder payload = new StringBuilder(160);
        appendField(payload, normCountry);
        appendField(payload, normProvince);
        appendField(payload, normWard);
        appendField(payload, normStreet);
        appendField(payload, normDetail);

        return sha256Hex(payload.toString());
    }

    private static String sha256Hex(String input) {
        try {
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            byte[] digest = md.digest(input.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(digest);
        } catch (NoSuchAlgorithmException ex) {
            throw new IllegalStateException("SHA-256 unavailable", ex);
        }
    }

    private static void appendField(StringBuilder sb, String value) {
        String safe = value != null ? value : "";
        sb.append(safe.length()).append(':').append(safe).append('|');
    }
}
