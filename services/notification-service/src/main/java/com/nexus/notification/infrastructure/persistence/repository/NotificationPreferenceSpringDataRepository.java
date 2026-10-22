package com.nexus.notification.infrastructure.persistence.repository;

import com.nexus.notification.infrastructure.persistence.entity.NotificationPreferenceJpaEntity;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface NotificationPreferenceSpringDataRepository extends JpaRepository<NotificationPreferenceJpaEntity, UUID> {
    Optional<NotificationPreferenceJpaEntity> findByUserIdAndNotificationType(UUID userId, String notificationType);
    List<NotificationPreferenceJpaEntity> findByUserId(UUID userId);
}
