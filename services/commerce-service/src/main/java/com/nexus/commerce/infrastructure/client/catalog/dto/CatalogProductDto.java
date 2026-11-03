package com.nexus.commerce.infrastructure.client.catalog.dto;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import java.util.UUID;

@JsonIgnoreProperties(ignoreUnknown = true)
public record CatalogProductDto(
        UUID id,
        UUID sellerId,
        String status
) {}
