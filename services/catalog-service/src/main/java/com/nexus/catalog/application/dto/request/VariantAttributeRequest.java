package com.nexus.catalog.application.dto.request;

import com.fasterxml.jackson.annotation.JsonAlias;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.util.UUID;

public record VariantAttributeRequest(
    @NotNull(message = "Attribute ID is required")
    @JsonAlias("attribute_id")
    UUID attributeId,

    @NotBlank(message = "Attribute value is required")
    @Size(max = 255, message = "Attribute value must be at most 255 characters")
    String value,

    String code,

    String name
) {
    public VariantAttributeRequest(UUID attributeId, String value) {
        this(attributeId, value, null, null);
    }
}
