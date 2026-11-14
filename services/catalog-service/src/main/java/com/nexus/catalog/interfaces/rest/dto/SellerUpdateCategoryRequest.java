package com.nexus.catalog.interfaces.rest.dto;

import jakarta.validation.constraints.Size;
import java.util.UUID;

public record SellerUpdateCategoryRequest(
        @Size(max = 150, message = "Category name must not exceed 150 characters")
        String name,

        UUID globalCategoryId,

        String description,

        String requestReason
) {
}
