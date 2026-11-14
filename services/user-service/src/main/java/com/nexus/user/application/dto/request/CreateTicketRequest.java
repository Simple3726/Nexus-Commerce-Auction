package com.nexus.user.application.dto.request;

import jakarta.validation.constraints.NotBlank;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.util.List;
import java.util.UUID;

@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class CreateTicketRequest {

    private String ticketNumber;

    @NotBlank(message = "Subject is required")
    private String subject;

    private String priority;

    private String category;

    private String assignedTo;

    private String description;

    private String referenceCode;

    private List<Object> attachments;

    private UserInfo user;

    @Data
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class UserInfo {
        private UUID id;
        private String name;
        private String email;
        private String phone;
        private String role;
    }
}
