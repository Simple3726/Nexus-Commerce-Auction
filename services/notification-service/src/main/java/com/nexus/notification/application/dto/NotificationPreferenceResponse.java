package com.nexus.notification.application.dto;

import com.nexus.notification.domain.model.NotificationPreference;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;

@Getter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class NotificationPreferenceResponse {
    private String notificationType;
    private boolean emailEnabled;
    private boolean pushEnabled;
    private boolean inAppEnabled;

    public static NotificationPreferenceResponse from(NotificationPreference model) {
        return NotificationPreferenceResponse.builder()
                .notificationType(model.getNotificationType())
                .emailEnabled(model.isEmailEnabled())
                .pushEnabled(model.isPushEnabled())
                .inAppEnabled(model.isInAppEnabled())
                .build();
    }
}
