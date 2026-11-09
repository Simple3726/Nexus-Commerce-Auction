package com.nexus.notification.application.port;

import com.nexus.notification.application.dto.NotificationResponse;
import com.nexus.notification.application.dto.UnreadCountResponse;
import java.util.List;
import java.util.UUID;

public interface NotificationUseCase {
    List<NotificationResponse> getNotifications(UUID userId, int page, int size);
    UnreadCountResponse getUnreadCount(UUID userId);
    NotificationResponse markAsRead(UUID notificationId, UUID userId);
    int markAllAsRead(UUID userId);
    void deleteNotification(UUID notificationId, UUID userId);
    int deleteAllReadNotifications(UUID userId);
}
