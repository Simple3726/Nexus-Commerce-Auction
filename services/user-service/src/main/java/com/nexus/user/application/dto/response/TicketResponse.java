package com.nexus.user.application.dto.response;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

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
    private UUID assigneeId;
    private UUID userId;
    private String userRole;
    private String userPhone;
    private String referenceCode;
    private UUID auctionId;
    private UserInfo user;
    private String description;
    private List<String> attachments;
    private List<TicketMessageDto> messages;
    private List<TicketMessageDto> timelineMessages;
    private Instant createdAt;
    private Instant updatedAt;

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

        public UserInfo(String name, String email) {
            this.name = name;
            this.email = email;
        }
    }

    @Data
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class TicketMessageDto {
        private String id;
        private String type;
        private UUID senderId;
        private String senderName;
        private String senderRole;
        private String mode;
        private String message;
        private String text;
        private List<String> content;
        private AuthorInfo author;
        private String badge;
        private String statusText;
        private String timeAgo;
        private List<String> attachments;
        private Instant createdAt;
    }

    @Data
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class AuthorInfo {
        private String name;
        private String role;
        private String initials;
        private String desk;
    }
}
