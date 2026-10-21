package com.nexus.notification.domain.repository;

import com.nexus.notification.domain.model.NotificationPreference;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface NotificationPreferenceRepository {
    NotificationPreference save(NotificationPreference preference);
    Optional<NotificationPreference> findByUserIdAndNotificationType(UUID userId, String notificationType);
    List<NotificationPreference> findByUserId(UUID userId);
}
