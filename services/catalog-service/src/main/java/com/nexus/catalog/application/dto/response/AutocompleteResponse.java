package com.nexus.catalog.application.dto.response;

import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;

public record AutocompleteResponse(
    List<String> keywords,
    List<AutocompleteProductResponse> products
) {
    public record AutocompleteProductResponse(
        UUID id,
        String name,
        String thumbnail,
        BigDecimal displayPrice,
        String currency,
        boolean isAuctionEnabled
    ) {}
}
