package com.nexus.commerce.infrastructure.client.catalog.dto;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import java.math.BigDecimal;
import java.util.UUID;

@JsonIgnoreProperties(ignoreUnknown = true)
public record CatalogVariantDto(
        UUID id,
        UUID productId,
        String sku,
        String variantName,
        BigDecimal price,
        String status
) {}
