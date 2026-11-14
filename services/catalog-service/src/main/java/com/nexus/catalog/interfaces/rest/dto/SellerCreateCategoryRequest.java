package com.nexus.catalog.interfaces.rest.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.UUID;

public record SellerCreateCategoryRequest(
        @NotBlank(message = "Category name is required")
        @Size(max = 150, message = "Category name must not exceed 150 characters")
        String name,

        UUID parentId,

        @NotNull(message = "globalCategoryId is required")
        UUID globalCategoryId,

        String description,

        String requestReason
) {
}
