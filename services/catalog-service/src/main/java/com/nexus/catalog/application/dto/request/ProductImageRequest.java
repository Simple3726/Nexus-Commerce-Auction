package com.nexus.catalog.application.dto.request;

import com.fasterxml.jackson.annotation.JsonAlias;
import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.validation.constraints.NotBlank;
import java.util.UUID;

public record ProductImageRequest(
    UUID id,

    @NotBlank(message = "Image URL is required")
    @JsonProperty("imageUrl")
    @JsonAlias({"image_url", "url"})
    String imageUrl,

    @JsonProperty("isPrimary")
    @JsonAlias({"is_primary", "primary"})
    Boolean isPrimary,

    @JsonProperty("sortOrder")
    @JsonAlias({"sort_order", "order"})
    Integer sortOrder
) {
    public ProductImageRequest(String imageUrl, Boolean isPrimary, Integer sortOrder) {
        this(null, imageUrl, isPrimary, sortOrder);
    }
}

