package com.nexus.commerce.application.dto.response;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.Instant;

@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class DisputeResponse {

    private String id;
    private String createdTime;
    private String priority;
    private String type;
    private String typeBadge;
    private ParticipantDto buyer;
    private ParticipantDto seller;
    private DisputeItemDto item;
    private String status;
    private DisputeReasonDto reason;
    private String resolutionType;
    private String trustPenalty;
    private String adminNotes;
    private Instant createdAt;
    private Instant updatedAt;

    @Data
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class ParticipantDto {
        private String name;
        private String id;
        private Integer trustScore;
    }

    @Data
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class DisputeItemDto {
        private String title;
        private String escrowAmount;
        private String escrowState;
    }

    @Data
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class DisputeReasonDto {
        private String title;
        private String description;
    }
}

