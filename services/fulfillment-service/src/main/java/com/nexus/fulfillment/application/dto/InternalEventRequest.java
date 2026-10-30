package com.nexus.fulfillment.application.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.util.Map;
import java.util.UUID;

@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class InternalEventRequest {

    @NotNull(message = "eventId is required")
    private UUID eventId;

    @NotBlank(message = "eventType is required")
    private String eventType;

    @NotBlank(message = "sourceService is required")
    private String sourceService;

    @NotNull(message = "payload is required")
    private Map<String, Object> payload;

    private String traceId;
}

