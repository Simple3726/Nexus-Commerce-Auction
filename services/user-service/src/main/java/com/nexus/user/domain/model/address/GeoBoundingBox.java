package com.nexus.user.domain.model.address;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;

import java.math.BigDecimal;

/**
 * Geographic viewport / bounding box reported by Google Places or Google Geocoding.
 * Used only for coarse drift containment alongside Haversine radius — never treated as authoritative ward geometry.
 */
@JsonIgnoreProperties(ignoreUnknown = true)
public record GeoBoundingBox(
        BigDecimal southLat,
        BigDecimal westLng,
        BigDecimal northLat,
        BigDecimal eastLng
) {
    private static final double METERS_PER_DEG_LAT = 111_320.0;

    public boolean isValid() {
        return southLat != null && westLng != null && northLat != null && eastLng != null
                && southLat.compareTo(northLat) <= 0
                && westLng.compareTo(eastLng) <= 0;
    }

    /**
     * Checks whether {@code (lat, lng)} falls within this viewport expanded by {@code bufferMeters}.
     */
    public boolean containsBuffered(BigDecimal lat, BigDecimal lng, double bufferMeters) {
        if (!isValid() || lat == null || lng == null || bufferMeters < 0) {
            return false;
        }
        double safeBuffer = Math.max(0.0, bufferMeters);
        double midLat = (southLat.doubleValue() + northLat.doubleValue()) / 2.0;
        double latMargin = safeBuffer / METERS_PER_DEG_LAT;
        double cosLat = Math.max(0.1, Math.cos(Math.toRadians(midLat)));
        double lngMargin = safeBuffer / (METERS_PER_DEG_LAT * cosLat);

        double actualLat = lat.doubleValue();
        double actualLng = lng.doubleValue();
        return actualLat >= (southLat.doubleValue() - latMargin)
                && actualLat <= (northLat.doubleValue() + latMargin)
                && actualLng >= (westLng.doubleValue() - lngMargin)
                && actualLng <= (eastLng.doubleValue() + lngMargin);
    }
}
