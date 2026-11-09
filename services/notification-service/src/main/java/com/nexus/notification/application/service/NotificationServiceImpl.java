package com.nexus.notification.application.service;

import com.nexus.common.exception.BusinessException;
import com.nexus.notification.application.dto.NotificationResponse;
import com.nexus.notification.application.dto.UnreadCountResponse;
import com.nexus.notification.application.port.NotificationUseCase;
import com.nexus.notification.domain.exception.NotificationErrorCode;
import com.nexus.notification.domain.model.Notification;
import com.nexus.notification.domain.repository.NotificationRepository;
import java.util.List;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class NotificationServiceImpl implements NotificationUseCase {

    private final NotificationRepository notificationRepository;

    public NotificationServiceImpl(NotificationRepository notificationRepository) {
        this.notificationRepository = notificationRepository;
    }

    @Override
    @Transactional(readOnly = true)
    public List<NotificationResponse> getNotifications(UUID userId, int page, int size) {
        return notificationRepository.findByUserId(userId, page, size)
                .stream()
                .map(NotificationResponse::from)
                .toList();
    }

    @Override
    @Transactional(readOnly = true)
    public UnreadCountResponse getUnreadCount(UUID userId) {
        long count = notificationRepository.countUnreadByUserId(userId);
        return new UnreadCountResponse(count);
    }

    @Override
    @Transactional
    public NotificationResponse markAsRead(UUID notificationId, UUID userId) {
        Notification notification = notificationRepository.findById(notificationId)
                .orElseThrow(() -> new BusinessException(NotificationErrorCode.NOTIFICATION_NOT_FOUND));

        if (!notification.getUserId().equals(userId)) {
            throw new BusinessException(NotificationErrorCode.FORBIDDEN_ACCESS);
        }

        notification.markAsRead();
        Notification updated = notificationRepository.save(notification);
        return NotificationResponse.from(updated);
    }

    @Override
    @Transactional
    public int markAllAsRead(UUID userId) {
        return notificationRepository.markAllAsRead(userId);
    }

    @Override
    @Transactional
    public void deleteNotification(UUID notificationId, UUID userId) {
        Notification notification = notificationRepository.findById(notificationId)
                .orElseThrow(() -> new BusinessException(NotificationErrorCode.NOTIFICATION_NOT_FOUND));

        if (!notification.getUserId().equals(userId)) {
            throw new BusinessException(NotificationErrorCode.FORBIDDEN_ACCESS);
        }

        notificationRepository.deleteById(notificationId);
    }

    @Override
    @Transactional
    public int deleteAllReadNotifications(UUID userId) {
        return notificationRepository.deleteAllReadByUserId(userId);
    }
}
