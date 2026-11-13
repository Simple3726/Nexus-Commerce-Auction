package com.nexus.notification.infrastructure.persistence.adapter;

import com.nexus.notification.domain.model.Notification;
import com.nexus.notification.domain.model.NotificationAudience;
import com.nexus.notification.domain.model.NotificationType;
import com.nexus.notification.domain.repository.NotificationRepository;
import com.nexus.notification.infrastructure.persistence.entity.NotificationJpaEntity;
import com.nexus.notification.infrastructure.persistence.repository.NotificationSpringDataRepository;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

@Component
public class NotificationRepositoryAdapter implements NotificationRepository {

    private final NotificationSpringDataRepository repository;

    public NotificationRepositoryAdapter(NotificationSpringDataRepository repository) {
        this.repository = repository;
    }

    @Override
    public Notification save(Notification notification) {
        NotificationJpaEntity entity = NotificationJpaEntity.builder()
                .id(notification.getId())
                .userId(notification.getUserId())
                .type(notification.getType() != null ? notification.getType().name() : "SYSTEM_ANNOUNCEMENT")
                .title(notification.getTitle())
                .content(notification.getContent())
                .sourceEventId(notification.getSourceEventId())
                .isMandatory(notification.isMandatory())
                .isRead(notification.isRead())
                .audience(notification.getAudience() != null ? notification.getAudience().name() : "BUYER")
                .createdAt(notification.getCreatedAt() != null ? notification.getCreatedAt() : Instant.now())
                .readAt(notification.getReadAt())
                .build();

        NotificationJpaEntity saved = repository.save(entity);
        return toDomain(saved);
    }

    @Override
    public Optional<Notification> findById(UUID id) {
        return repository.findById(id).map(this::toDomain);
    }

    @Override
    public List<Notification> findByUserId(UUID userId, int page, int size) {
        return repository.findByUserIdOrderByCreatedAtDesc(userId, PageRequest.of(page, size))
                .map(this::toDomain)
                .getContent();
    }

    @Override
    public long countUnreadByUserId(UUID userId) {
        return repository.countByUserIdAndIsReadFalse(userId);
    }

    @Override
    @Transactional
    public int markAllAsRead(UUID userId) {
        return repository.markAllAsReadByUserId(userId, Instant.now());
    }

    @Override
    @Transactional
    public void deleteById(UUID id) {
        repository.deleteById(id);
    }

    @Override
    @Transactional
    public int deleteAllReadByUserId(UUID userId) {
        return repository.deleteAllReadByUserId(userId);
    }

    @Override
    public boolean existsBySourceEventIdAndUserIdAndType(UUID sourceEventId, UUID userId, String type) {
        return repository.existsBySourceEventIdAndUserIdAndType(sourceEventId, userId, type);
    }

    private Notification toDomain(NotificationJpaEntity entity) {
        NotificationType type = null;
        try {
            if (entity.getType() != null) {
                type = NotificationType.valueOf(entity.getType());
            }
        } catch (IllegalArgumentException ignored) {
            type = NotificationType.SYSTEM_ANNOUNCEMENT;
        }

        NotificationAudience audience = NotificationAudience.BUYER;
        try {
            if (entity.getAudience() != null) {
                audience = NotificationAudience.valueOf(entity.getAudience());
            }
        } catch (IllegalArgumentException ignored) {
            audience = NotificationAudience.BUYER;
        }

        return Notification.builder()
                .id(entity.getId())
                .userId(entity.getUserId())
                .type(type)
                .title(entity.getTitle())
                .content(entity.getContent())
                .sourceEventId(entity.getSourceEventId())
                .isMandatory(entity.isMandatory())
                .isRead(entity.isRead())
                .audience(audience)
                .createdAt(entity.getCreatedAt())
                .readAt(entity.getReadAt())
                .build();
    }
}
