package com.nexus.commerce.application.dto.request;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record ReplyReviewRequest(
        @NotBlank(message = "reply is required")
        @Size(max = 2000, message = "reply must not exceed 2000 characters")
        String reply
) {}
