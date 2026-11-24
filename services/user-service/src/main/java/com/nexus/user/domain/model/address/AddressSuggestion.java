package com.nexus.user.domain.model.address;

import java.math.BigDecimal;

public record AddressSuggestion(
        String placeId,
        String description,
        String mainText,
        String secondaryText,
        String streetAddress,
        String wardCode,
        String wardName,
        String provinceCode,
        String provinceName,
        BigDecimal latitude,
        BigDecimal longitude,
        AddressPrecision precision,
        String provider,
        boolean authoritative
) {
}
