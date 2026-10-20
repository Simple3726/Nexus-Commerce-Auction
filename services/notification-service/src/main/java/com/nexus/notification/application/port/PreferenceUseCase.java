package com.nexus.notification.application.port;

import com.nexus.notification.application.dto.NotificationPreferenceResponse;
import com.nexus.notification.application.dto.UpdatePreferenceRequest;
import java.util.List;
import java.util.UUID;

public interface PreferenceUseCase {
    List<NotificationPreferenceResponse> getPreferences(UUID userId);
    NotificationPreferenceResponse updatePreference(UUID userId, UpdatePreferenceRequest request);
}
