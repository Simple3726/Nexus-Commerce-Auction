package com.nexus.commerce.application.dto.request;

import jakarta.validation.constraints.NotBlank;

public record UpdateOrderStatusRequest(
        @NotBlank(message = "Status is required")
        String status,
        String note,
        Boolean resumeCarrierSync
) {
    public UpdateOrderStatusRequest(String status, String note) {
        this(status, note, false);
    }
}
