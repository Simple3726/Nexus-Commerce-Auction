package com.nexus.commerce.infrastructure.persistence;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface DisputeAssignmentJpaRepository extends JpaRepository<DisputeAssignmentJpaEntity, UUID> {

    List<DisputeAssignmentJpaEntity> findByDisputeIdAndStatusOrderByAssignedAtAscAssignmentIdAsc(
            UUID disputeId,
            String status
    );

    List<DisputeAssignmentJpaEntity> findByDisputeIdOrderByAssignedAtAscAssignmentIdAsc(UUID disputeId);

    Optional<DisputeAssignmentJpaEntity> findByDisputeIdAndAdminIdAndStatus(
            UUID disputeId,
            UUID adminId,
            String status
    );

    Optional<DisputeAssignmentJpaEntity> findByAssignmentIdAndDisputeIdAndStatus(
            UUID assignmentId,
            UUID disputeId,
            String status
    );

    long countByDisputeIdAndStatus(UUID disputeId, String status);

    boolean existsByDisputeId(UUID disputeId);

    @Query("SELECT COALESCE(SUM(a.version), 0) + COUNT(a) FROM DisputeAssignmentJpaEntity a WHERE a.disputeId = :disputeId")
    long computeAssignmentVersion(@Param("disputeId") UUID disputeId);
}
