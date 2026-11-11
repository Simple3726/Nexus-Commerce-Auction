package com.nexus.user.infrastructure.persistence;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.UUID;

@Repository
public interface UserComplianceLogJpaRepository extends JpaRepository<UserComplianceLogJpaEntity, UUID> {

    List<UserComplianceLogJpaEntity> findByUserIdOrderByCreatedAtDesc(UUID userId);

    boolean existsByUserIdAndReferenceId(UUID userId, String referenceId);
}
