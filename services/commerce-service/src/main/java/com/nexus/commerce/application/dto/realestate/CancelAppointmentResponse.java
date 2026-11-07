package com.nexus.commerce.application.dto.realestate;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.Instant;

@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class CancelAppointmentResponse {

    private String appointmentId;
    private String status;
    private Instant cancelledAt;
}
