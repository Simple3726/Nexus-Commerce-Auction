package com.nexus.notification.infrastructure.persistence.repository;

import com.nexus.notification.infrastructure.persistence.entity.NotificationDeliveryAttemptJpaEntity;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface NotificationDeliveryAttemptSpringDataRepository extends JpaRepository<NotificationDeliveryAttemptJpaEntity, UUID> {
    List<NotificationDeliveryAttemptJpaEntity> findByNotificationChannelIdOrderByAttemptNoAsc(UUID notificationChannelId);

    @Query("SELECT COALESCE(MAX(a.attemptNo), 0) FROM NotificationDeliveryAttemptJpaEntity a WHERE a.notificationChannelId = :channelId")
    int findMaxAttemptNo(@Param("channelId") UUID channelId);
}
