package com.nexus.catalog.application.dto.request;

import com.fasterxml.jackson.annotation.JsonAlias;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

/**
 * Request payload for {@code POST /api/v1/products/{productId}/concierge-requests} (API 07).
 */
public record SubmitConciergeRequestDto(
        @NotBlank(message = "Contact name is required")
        @Size(max = 150, message = "Contact name must not exceed 150 characters")
        @JsonAlias("fullName")
        String contactName,

        @NotBlank(message = "Contact phone is required")
        @Size(max = 30, message = "Contact phone must not exceed 30 characters")
        @Pattern(regexp = "^[0-9+()\\-\\s]{7,30}$", message = "Contact phone format is invalid")
        @JsonAlias("phone")
        String contactPhone,

        @Email(message = "Contact email must be valid")
        @Size(max = 150, message = "Contact email must not exceed 150 characters")
        @JsonAlias("email")
        String contactEmail,

        @NotBlank(message = "Preferred contact method is required")
        @Size(max = 40, message = "Preferred contact method must not exceed 40 characters")
        @JsonAlias("contactMethod")
        String preferredContactMethod,

        @Size(max = 50, message = "Consultation topic must not exceed 50 characters")
        String consultationTopic,

        @Size(max = 100, message = "Budget range must not exceed 100 characters")
        String budgetRange,

        @Size(max = 150, message = "Appointment window must not exceed 150 characters")
        String appointmentWindow,

        @Size(max = 50, message = "Preferred date must not exceed 50 characters")
        String preferredDate,

        @Size(max = 80, message = "Preferred window must not exceed 80 characters")
        String preferredWindow,

        Boolean ndaAccepted,

        @Size(max = 5000, message = "Message must not exceed 5000 characters")
        @JsonAlias("notes")
        String message
) {

    public SubmitConciergeRequestDto(
            String contactName,
            String contactPhone,
            String contactEmail,
            String preferredContactMethod,
            String consultationTopic,
            String budgetRange,
            String appointmentWindow,
            Boolean ndaAccepted,
            String message
    ) {
        this(
                contactName,
                contactPhone,
                contactEmail,
                preferredContactMethod,
                consultationTopic,
                budgetRange,
                appointmentWindow,
                null,
                null,
                ndaAccepted,
                message
        );
    }

    /**
     * Resolves {@code appointmentWindow} either directly or from split {@code preferredDate}/{@code preferredWindow}
     * fields, capped at 150 characters to match {@code V17} column width.
     */
    public String resolvedAppointmentWindow() {
        if (appointmentWindow != null && !appointmentWindow.isBlank()) {
            String trimmed = appointmentWindow.trim();
            return trimmed.length() <= 150 ? trimmed : trimmed.substring(0, 150);
        }
        String date = preferredDate != null ? preferredDate.trim() : "";
        String window = preferredWindow != null ? preferredWindow.trim() : "";
        if (date.isEmpty() && window.isEmpty()) {
            return null;
        }
        String combined;
        if (!date.isEmpty() && !window.isEmpty()) {
            combined = date + " (" + window + ")";
        } else {
            combined = !date.isEmpty() ? date : window;
        }
        return combined.length() <= 150 ? combined : combined.substring(0, 150);
    }
}
