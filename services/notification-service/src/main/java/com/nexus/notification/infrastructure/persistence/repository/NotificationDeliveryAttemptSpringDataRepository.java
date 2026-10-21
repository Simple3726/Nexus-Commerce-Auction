package com.nexus.notification.infrastructure.persistence.repository;

import com.nexus.notification.infrastructure.persistence.entity.NotificationDeliveryAttemptJpaEntity;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface NotificationDeliveryAttemptSpringDataRepository extends JpaRepository<NotificationDeliveryAttemptJpaEntity, UUID> {
    List<NotificationDeliveryAttemptJpaEntity> findByNotificationChannelIdOrderByAttemptNoAsc(UUID notificationChannelId);
}
