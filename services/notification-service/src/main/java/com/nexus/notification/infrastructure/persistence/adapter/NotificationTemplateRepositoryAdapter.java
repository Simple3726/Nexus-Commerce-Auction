package com.nexus.notification.infrastructure.persistence.adapter;

import com.nexus.notification.domain.repository.NotificationTemplateRepository;
import com.nexus.notification.infrastructure.persistence.entity.NotificationTemplateJpaEntity;
import com.nexus.notification.infrastructure.persistence.repository.NotificationTemplateSpringDataRepository;
import java.util.Optional;
import org.springframework.stereotype.Component;

@Component
public class NotificationTemplateRepositoryAdapter implements NotificationTemplateRepository {

    private final NotificationTemplateSpringDataRepository repository;

    public NotificationTemplateRepositoryAdapter(NotificationTemplateSpringDataRepository repository) {
        this.repository = repository;
    }

    @Override
    public Optional<String> findBodyFormat(String type, String channel, String locale) {
        return repository.findFirstByTypeAndChannelAndLocaleOrderByVersionDesc(type, channel, locale)
                .map(NotificationTemplateJpaEntity::getBodyFormat);
    }

    @Override
    public Optional<String> findSubject(String type, String channel, String locale) {
        return repository.findFirstByTypeAndChannelAndLocaleOrderByVersionDesc(type, channel, locale)
                .map(NotificationTemplateJpaEntity::getSubject);
    }
}
