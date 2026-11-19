package com.nexus.commerce.application.dto.request;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.util.List;
import java.util.UUID;

public record CreateReviewRequest(
        @NotNull(message = "orderItemId is required")
        UUID orderItemId,

        @NotNull(message = "rating is required")
        @Min(value = 1, message = "rating must be between 1 and 5")
        @Max(value = 5, message = "rating must be between 1 and 5")
        Integer rating,

        @Size(max = 2000, message = "comment must not exceed 2000 characters")
        String comment,

        @Size(max = 5, message = "maximum 5 images allowed")
        List<String> imageUrls
) {}
