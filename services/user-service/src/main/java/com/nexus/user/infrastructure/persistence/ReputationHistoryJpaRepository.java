package com.nexus.user.infrastructure.persistence;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface ReputationHistoryJpaRepository extends JpaRepository<ReputationHistoryJpaEntity, UUID> {

    List<ReputationHistoryJpaEntity> findByUserIdOrderByCreatedAtDesc(UUID userId);
}
