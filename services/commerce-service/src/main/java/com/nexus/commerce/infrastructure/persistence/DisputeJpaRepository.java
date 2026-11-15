package com.nexus.commerce.infrastructure.persistence;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface DisputeJpaRepository extends JpaRepository<DisputeJpaEntity, UUID> {
    Optional<DisputeJpaEntity> findByDisputeCodeIgnoreCase(String disputeCode);
    Optional<DisputeJpaEntity> findByOrderId(UUID orderId);
    List<DisputeJpaEntity> findAllByOrderByCreatedAtDesc();
}

