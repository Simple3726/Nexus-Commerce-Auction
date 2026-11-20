package com.nexus.catalog.application.dto.request;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.util.UUID;

/**
 * Request payload for {@code POST /api/v1/products/{productId}/apply} (API 01).
 */
public record SubmitJobApplicationRequest(
        @NotBlank(message = "Full name is required")
        @Size(max = 150, message = "Full name must not exceed 150 characters")
        String fullName,

        @NotBlank(message = "Email is required")
        @Email(message = "Email must be valid")
        @Size(max = 150, message = "Email must not exceed 150 characters")
        String email,

        @NotBlank(message = "Phone number is required")
        @Size(max = 30, message = "Phone number must not exceed 30 characters")
        @Pattern(regexp = "^[0-9+()\\-\\s]{7,30}$", message = "Phone number format is invalid")
        String phone,

        @NotNull(message = "cvFileId is required")
        UUID cvFileId,

        @Size(max = 5000, message = "Cover letter must not exceed 5000 characters")
        String coverLetter,

        @Size(max = 500, message = "cvUrl must not exceed 500 characters")
        String cvUrl
) {

    public SubmitJobApplicationRequest(
            String fullName,
            String email,
            String phone,
            UUID cvFileId,
            String coverLetter
    ) {
        this(fullName, email, phone, cvFileId, coverLetter, null);
    }
}
