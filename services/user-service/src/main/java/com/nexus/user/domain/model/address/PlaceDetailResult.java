package com.nexus.user.domain.model.address;

import java.math.BigDecimal;

public record PlaceDetailResult(
        String placeId,
        String formattedAddress,
        String streetAddress,
        String wardCode,
        String wardName,
        String provinceCode,
        String provinceName,
        String country,
        BigDecimal latitude,
        BigDecimal longitude,
        AddressPrecision precision,
        String provider,
        boolean authoritative,
        String providerReference,
        boolean hasStreetNumber,
        String premiseType,
        GeoBoundingBox viewport,
        boolean partialMatch,
        int candidateCount,
        boolean ambiguousProvinceWide
) {
    public PlaceDetailResult(
            String placeId,
            String formattedAddress,
            String streetAddress,
            String wardCode,
            String wardName,
            String provinceCode,
            String provinceName,
            String country,
            BigDecimal latitude,
            BigDecimal longitude,
            AddressPrecision precision,
            String provider,
            boolean authoritative,
            String providerReference
    ) {
        this(
                placeId,
                formattedAddress,
                streetAddress,
                wardCode,
                wardName,
                provinceCode,
                provinceName,
                country,
                latitude,
                longitude,
                precision,
                provider,
                authoritative,
                providerReference,
                precision == AddressPrecision.ROOFTOP || precision == AddressPrecision.RANGE_INTERPOLATED,
                precision != null ? precision.name() : AddressPrecision.UNKNOWN.name(),
                null,
                false,
                1,
                false
        );
    }

    public PlaceDetailResult(
            String placeId,
            String formattedAddress,
            String streetAddress,
            String wardCode,
            String wardName,
            String provinceCode,
            String provinceName,
            String country,
            BigDecimal latitude,
            BigDecimal longitude,
            AddressPrecision precision,
            String provider,
            boolean authoritative,
            String providerReference,
            boolean hasStreetNumber,
            String premiseType
    ) {
        this(
                placeId,
                formattedAddress,
                streetAddress,
                wardCode,
                wardName,
                provinceCode,
                provinceName,
                country,
                latitude,
                longitude,
                precision,
                provider,
                authoritative,
                providerReference,
                hasStreetNumber,
                premiseType,
                null,
                false,
                1,
                false
        );
    }
}
