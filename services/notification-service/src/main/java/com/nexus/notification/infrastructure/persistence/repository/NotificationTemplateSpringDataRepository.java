package com.nexus.notification.infrastructure.persistence.repository;

import com.nexus.notification.infrastructure.persistence.entity.NotificationTemplateJpaEntity;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface NotificationTemplateSpringDataRepository extends JpaRepository<NotificationTemplateJpaEntity, UUID> {
    Optional<NotificationTemplateJpaEntity> findFirstByTypeAndChannelAndLocaleOrderByVersionDesc(String type, String channel, String locale);
}
