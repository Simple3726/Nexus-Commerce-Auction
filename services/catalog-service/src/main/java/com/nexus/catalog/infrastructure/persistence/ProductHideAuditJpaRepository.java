package com.nexus.catalog.infrastructure.persistence;

import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

@Repository
public interface ProductHideAuditJpaRepository extends JpaRepository<ProductHideAuditJpaEntity, UUID> {

    List<ProductHideAuditJpaEntity> findByProductIdOrderByOccurredAtAscAuditIdAsc(UUID productId);
}
