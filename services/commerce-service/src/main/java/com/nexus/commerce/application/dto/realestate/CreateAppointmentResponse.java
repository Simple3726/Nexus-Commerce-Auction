package com.nexus.commerce.application.dto.realestate;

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
public class CreateAppointmentResponse {

    private String appointmentId;
    private String status;
    private String scheduledDate;
    private String timeSlot;
    private String visitType;
}
