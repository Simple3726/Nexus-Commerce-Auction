package com.nexus.notification.infrastructure.persistence.adapter;

import com.nexus.notification.domain.model.NotificationPreference;
import com.nexus.notification.domain.repository.NotificationPreferenceRepository;
import com.nexus.notification.infrastructure.persistence.entity.NotificationPreferenceJpaEntity;
import com.nexus.notification.infrastructure.persistence.repository.NotificationPreferenceSpringDataRepository;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.stereotype.Component;

@Component
public class NotificationPreferenceRepositoryAdapter implements NotificationPreferenceRepository {

    private final NotificationPreferenceSpringDataRepository repository;

    public NotificationPreferenceRepositoryAdapter(NotificationPreferenceSpringDataRepository repository) {
        this.repository = repository;
    }

    @Override
    public NotificationPreference save(NotificationPreference preference) {
        NotificationPreferenceJpaEntity entity = NotificationPreferenceJpaEntity.builder()
                .id(preference.getId())
                .userId(preference.getUserId())
                .notificationType(preference.getNotificationType())
                .emailEnabled(preference.isEmailEnabled())
                .pushEnabled(preference.isPushEnabled())
                .inAppEnabled(preference.isInAppEnabled())
                .createdAt(preference.getCreatedAt() != null ? preference.getCreatedAt() : Instant.now())
                .updatedAt(Instant.now())
                .build();

        NotificationPreferenceJpaEntity saved = repository.save(entity);
        return toDomain(saved);
    }

    @Override
    public Optional<NotificationPreference> findByUserIdAndNotificationType(UUID userId, String notificationType) {
        return repository.findByUserIdAndNotificationType(userId, notificationType).map(this::toDomain);
    }

    @Override
    public List<NotificationPreference> findByUserId(UUID userId) {
        return repository.findByUserId(userId).stream().map(this::toDomain).toList();
    }

    private NotificationPreference toDomain(NotificationPreferenceJpaEntity entity) {
        return NotificationPreference.builder()
                .id(entity.getId())
                .userId(entity.getUserId())
                .notificationType(entity.getNotificationType())
                .emailEnabled(entity.isEmailEnabled())
                .pushEnabled(entity.isPushEnabled())
                .inAppEnabled(entity.isInAppEnabled())
                .createdAt(entity.getCreatedAt())
                .updatedAt(entity.getUpdatedAt())
                .build();
    }
}
