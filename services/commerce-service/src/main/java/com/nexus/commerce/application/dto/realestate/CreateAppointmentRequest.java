package com.nexus.commerce.application.dto.realestate;

import jakarta.validation.constraints.NotBlank;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class CreateAppointmentRequest {

    @NotBlank(message = "propertyId is required")
    private String propertyId;

    @NotBlank(message = "scheduledDate is required")
    private String scheduledDate;

    @NotBlank(message = "timeSlot is required")
    private String timeSlot;

    @NotBlank(message = "visitType is required")
    private String visitType;

    private String note;
}
