package com.nexus.notification.infrastructure.persistence.repository;

import com.nexus.notification.infrastructure.persistence.entity.InboxEventJpaEntity;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface InboxEventSpringDataRepository extends JpaRepository<InboxEventJpaEntity, UUID> {
}
