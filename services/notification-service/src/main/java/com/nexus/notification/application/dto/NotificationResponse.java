package com.nexus.notification.application.dto;

import com.nexus.notification.domain.model.Notification;
import com.nexus.notification.domain.model.NotificationType;
import java.time.Instant;
import java.util.UUID;
import java.util.regex.Pattern;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;

@Getter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class NotificationResponse {
    private static final Pattern OTP_DIGITS_PATTERN = Pattern.compile("\\b\\d{6}\\b");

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
                .content(sanitizeContentForApi(model.getType(), model.getContent()))
                .audience(model.getAudience() != null ? model.getAudience().name() : "BUYER")
                .isMandatory(model.isMandatory())
                .isRead(model.isRead())
                .createdAt(model.getCreatedAt())
                .readAt(model.getReadAt())
                .build();
    }

    /**
     * Defense-in-depth at the API serialization boundary: even if a legacy DB row still contains a
     * 6-digit OTP code in {@code content}, never expose it through {@code GET /api/v1/notifications}.
     */
    private static String sanitizeContentForApi(NotificationType type, String content) {
        if (content == null || content.isEmpty()) {
            return content;
        }
        if (type == NotificationType.REGISTRATION_OTP
                || type == NotificationType.PASSWORD_RESET
                || type == NotificationType.WITHDRAW_OTP) {
            return OTP_DIGITS_PATTERN.matcher(content).replaceAll("******");
        }
        return content;
    }
}
