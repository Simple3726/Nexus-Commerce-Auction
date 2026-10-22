package com.nexus.notification.infrastructure.persistence.adapter;

import com.nexus.notification.domain.repository.NotificationChannelRepository;
import com.nexus.notification.infrastructure.persistence.entity.NotificationChannelJpaEntity;
import com.nexus.notification.infrastructure.persistence.entity.NotificationDeliveryAttemptJpaEntity;
import com.nexus.notification.infrastructure.persistence.repository.NotificationChannelSpringDataRepository;
import com.nexus.notification.infrastructure.persistence.repository.NotificationDeliveryAttemptSpringDataRepository;
import java.time.Instant;
import java.util.List;
import org.springframework.stereotype.Component;

@Component
public class NotificationChannelRepositoryAdapter implements NotificationChannelRepository {

    private final NotificationChannelSpringDataRepository channelRepository;
    private final NotificationDeliveryAttemptSpringDataRepository attemptRepository;

    public NotificationChannelRepositoryAdapter(
            NotificationChannelSpringDataRepository channelRepository,
            NotificationDeliveryAttemptSpringDataRepository attemptRepository
    ) {
        this.channelRepository = channelRepository;
        this.attemptRepository = attemptRepository;
    }

    @Override
    public NotificationChannelJpaEntity save(NotificationChannelJpaEntity channel) {
        return channelRepository.save(channel);
    }

    @Override
    public List<NotificationChannelJpaEntity> findPendingRetryable(Instant threshold) {
        return channelRepository.findByStatusAndIsRetryableTrueAndNextRetryAtBefore("PENDING", threshold);
    }

    @Override
    public NotificationDeliveryAttemptJpaEntity recordAttempt(NotificationDeliveryAttemptJpaEntity attempt) {
        return attemptRepository.save(attempt);
    }
}
