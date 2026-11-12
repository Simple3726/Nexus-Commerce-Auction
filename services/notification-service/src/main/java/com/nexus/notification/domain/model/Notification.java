package com.nexus.notification.domain.model;

import java.time.Instant;
import java.util.UUID;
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
public class Notification {
    private UUID id;
    private UUID userId;
    private NotificationType type;
    private String title;
    private String content;
    private UUID sourceEventId;
    private boolean isMandatory;
    private boolean isRead;
    @Builder.Default
    private NotificationAudience audience = NotificationAudience.BUYER;
    private Instant createdAt;
    private Instant readAt;

    public void markAsRead() {
        if (!this.isRead) {
            this.isRead = true;
            this.readAt = Instant.now();
        }
    }
}
