package com.nexus.user.infrastructure.persistence;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.UUID;

@Repository
public interface PayoutRequestJpaRepository extends JpaRepository<PayoutRequestJpaEntity, UUID> {
    Page<PayoutRequestJpaEntity> findByUserIdOrderByCreatedAtDesc(UUID userId, Pageable pageable);
    Page<PayoutRequestJpaEntity> findByStatusOrderByCreatedAtDesc(String status, Pageable pageable);
}

