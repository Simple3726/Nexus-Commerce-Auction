package com.nexus.notification.infrastructure.persistence.repository;

import com.nexus.notification.infrastructure.persistence.entity.UserContactJpaEntity;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface UserContactSpringDataRepository extends JpaRepository<UserContactJpaEntity, UUID> {
}
