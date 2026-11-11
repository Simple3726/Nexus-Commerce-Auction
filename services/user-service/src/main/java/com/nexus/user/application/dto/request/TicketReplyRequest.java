package com.nexus.user.application.dto.request;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.util.List;

@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class TicketReplyRequest {

    private String message;

    private String text;

    private String mode;

    private String senderName;

    private String senderRole;

    private List<Object> attachments;

    public String resolvedMessage() {
        if (message != null && !message.isBlank()) {
            return message.trim();
        }
        if (text != null && !text.isBlank()) {
            return text.trim();
        }
        return "";
    }
}
