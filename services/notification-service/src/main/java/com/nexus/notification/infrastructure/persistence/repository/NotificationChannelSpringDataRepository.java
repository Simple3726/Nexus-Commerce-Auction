package com.nexus.notification.infrastructure.persistence.repository;

import com.nexus.notification.infrastructure.persistence.entity.NotificationChannelJpaEntity;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface NotificationChannelSpringDataRepository extends JpaRepository<NotificationChannelJpaEntity, UUID> {
    List<NotificationChannelJpaEntity> findByStatusAndIsRetryableTrueAndNextRetryAtBefore(String status, Instant threshold);
    List<NotificationChannelJpaEntity> findByNotificationId(UUID notificationId);
}
