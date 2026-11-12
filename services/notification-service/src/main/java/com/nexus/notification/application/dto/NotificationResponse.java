package com.nexus.notification.application.dto;

import com.nexus.notification.domain.model.Notification;
import java.time.Instant;
import java.util.UUID;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;

@Getter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class NotificationResponse {
    private UUID id;
    private UUID userId;
    private String type;
    private String title;
    private String content;
    private String audience;
    private boolean isMandatory;
    private boolean isRead;
    private Instant createdAt;
    private Instant readAt;

    public static NotificationResponse from(Notification model) {
        return NotificationResponse.builder()
                .id(model.getId())
                .userId(model.getUserId())
                .type(model.getType() != null ? model.getType().name() : null)
                .title(model.getTitle())
                .content(model.getContent())
                .audience(model.getAudience() != null ? model.getAudience().name() : "BUYER")
                .isMandatory(model.isMandatory())
                .isRead(model.isRead())
                .createdAt(model.getCreatedAt())
                .readAt(model.getReadAt())
                .build();
    }
}
