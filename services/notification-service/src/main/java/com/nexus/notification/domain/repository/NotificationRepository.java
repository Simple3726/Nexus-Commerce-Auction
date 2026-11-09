package com.nexus.notification.domain.repository;

import com.nexus.notification.domain.model.Notification;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface NotificationRepository {
    Notification save(Notification notification);
    Optional<Notification> findById(UUID id);
    List<Notification> findByUserId(UUID userId, int page, int size);
    long countUnreadByUserId(UUID userId);
    int markAllAsRead(UUID userId);
    void deleteById(UUID id);
    int deleteAllReadByUserId(UUID userId);
    boolean existsBySourceEventIdAndUserIdAndType(UUID sourceEventId, UUID userId, String type);
}
