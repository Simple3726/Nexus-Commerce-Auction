package com.nexus.catalog.interfaces.rest.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.util.UUID;

/** Request contract for the internal Category creation endpoint. */
public record CreateCategoryRequest(
        @NotBlank(message = "name is required")
        @Size(max = 150, message = "name must not exceed 150 characters")
        String name,
        @NotBlank(message = "scope is required")
        String scope,
        UUID parentId,
        UUID globalCategoryId,
        UUID targetSellerId
) {
}
