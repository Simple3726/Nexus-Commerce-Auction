package com.nexus.notification.domain.repository;

import com.nexus.notification.infrastructure.persistence.entity.NotificationChannelJpaEntity;
import com.nexus.notification.infrastructure.persistence.entity.NotificationDeliveryAttemptJpaEntity;
import java.time.Instant;
import java.util.List;

public interface NotificationChannelRepository {
    NotificationChannelJpaEntity save(NotificationChannelJpaEntity channel);
    List<NotificationChannelJpaEntity> findPendingRetryable(Instant threshold);
    NotificationDeliveryAttemptJpaEntity recordAttempt(NotificationDeliveryAttemptJpaEntity attempt);
}
