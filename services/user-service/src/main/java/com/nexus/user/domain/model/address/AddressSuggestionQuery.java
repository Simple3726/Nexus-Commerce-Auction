package com.nexus.user.domain.model.address;

public record AddressSuggestionQuery(
        String query,
        String provinceCode,
        String provinceName,
        String wardCode,
        String wardName,
        Double biasLatitude,
        Double biasLongitude,
        int limit
) {
}
