package com.nexus.user.application.dto.response;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.Instant;
import java.util.List;

@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class TicketResponse {

    private String id;
    private String ticketNumber;
    private String subject;
    private String priority;
    private String status;
    private String category;
    private String assignedTo;
    private UserInfo user;
    private String description;
    private List<String> attachments;
    private Instant createdAt;
    private Instant updatedAt;

    @Data
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class UserInfo {
        private String name;
        private String email;
    }
}

