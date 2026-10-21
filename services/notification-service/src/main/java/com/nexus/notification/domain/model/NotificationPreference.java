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
public class NotificationPreference {
    private UUID id;
    private UUID userId;
    private String notificationType;
    private boolean emailEnabled;
    private boolean pushEnabled;
    private boolean inAppEnabled;
    private Instant createdAt;
    private Instant updatedAt;

    public static NotificationPreference defaultFor(UUID userId, String type) {
        return NotificationPreference.builder()
                .userId(userId)
                .notificationType(type)
                .emailEnabled(true)
                .pushEnabled(true)
                .inAppEnabled(true)
                .createdAt(Instant.now())
                .updatedAt(Instant.now())
                .build();
    }
}
