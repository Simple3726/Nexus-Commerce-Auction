package com.nexus.notification.domain.repository;

import com.nexus.notification.infrastructure.persistence.entity.NotificationChannelJpaEntity;
import com.nexus.notification.infrastructure.persistence.entity.NotificationDeliveryAttemptJpaEntity;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

public interface NotificationChannelRepository {
    NotificationChannelJpaEntity save(NotificationChannelJpaEntity channel);
    List<NotificationChannelJpaEntity> findPendingRetryable(Instant threshold);
    NotificationDeliveryAttemptJpaEntity recordAttempt(NotificationDeliveryAttemptJpaEntity attempt);

    default int findMaxAttemptNo(UUID notificationChannelId) {
        return 0;
    }
}
