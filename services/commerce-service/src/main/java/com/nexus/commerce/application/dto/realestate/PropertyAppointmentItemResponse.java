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
public class PropertyAppointmentItemResponse {

    private String appointmentId;
    private PropertySummaryDto property;
    private AgentSummaryDto agent;
    private String scheduledDate;
    private String timeSlot;
    private String visitType;
    private String status;

    @Getter
    @Setter
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class PropertySummaryDto {
        private String id;
        private String title;
    }

    @Getter
    @Setter
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class AgentSummaryDto {
        private String name;
        private String phone;
    }
}
