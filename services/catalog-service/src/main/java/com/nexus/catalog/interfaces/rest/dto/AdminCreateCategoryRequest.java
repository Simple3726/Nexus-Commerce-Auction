package com.nexus.catalog.interfaces.rest.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.util.UUID;

/** Request contract for Administrator Category creation (F28). */
public record AdminCreateCategoryRequest(
        @NotBlank(message = "name is required")
        @Size(max = 150, message = "name must not exceed 150 characters")
        String name,
        UUID parentId,
        String scope
) {
}
