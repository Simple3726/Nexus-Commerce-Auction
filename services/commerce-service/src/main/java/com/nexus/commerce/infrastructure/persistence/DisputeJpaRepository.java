package com.nexus.commerce.infrastructure.persistence;

import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface DisputeJpaRepository extends JpaRepository<DisputeJpaEntity, UUID> {
    Optional<DisputeJpaEntity> findByDisputeCodeIgnoreCase(String disputeCode);
    Optional<DisputeJpaEntity> findByOrderId(UUID orderId);
    List<DisputeJpaEntity> findAllByOrderByCreatedAtDesc();

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT d FROM DisputeJpaEntity d WHERE d.disputeId = :disputeId")
    Optional<DisputeJpaEntity> findByIdForUpdate(@Param("disputeId") UUID disputeId);
}

