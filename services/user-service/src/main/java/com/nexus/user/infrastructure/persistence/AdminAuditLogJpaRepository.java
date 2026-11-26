package com.nexus.user.infrastructure.persistence;

import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.UUID;

@Repository
public interface AdminAuditLogJpaRepository extends JpaRepository<AdminAuditLogJpaEntity, UUID> {

    List<AdminAuditLogJpaEntity> findAllByOrderByCreatedAtDesc();

    List<AdminAuditLogJpaEntity> findAllByOrderByCreatedAtDesc(Pageable pageable);

    List<AdminAuditLogJpaEntity> findByCategoryIgnoreCaseOrderByCreatedAtDesc(String category);

    List<AdminAuditLogJpaEntity> findByCategoryIgnoreCaseOrderByCreatedAtDesc(String category, Pageable pageable);

    List<AdminAuditLogJpaEntity> findByTargetIdOrderByCreatedAtDesc(String targetId);

    List<AdminAuditLogJpaEntity> findByActorIdOrderByCreatedAtDesc(String actorId);
}
