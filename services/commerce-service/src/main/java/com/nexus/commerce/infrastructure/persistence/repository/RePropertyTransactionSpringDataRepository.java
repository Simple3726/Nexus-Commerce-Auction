package com.nexus.commerce.infrastructure.persistence.repository;

import com.nexus.commerce.infrastructure.persistence.entity.RePropertyTransactionJpaEntity;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface RePropertyTransactionSpringDataRepository extends JpaRepository<RePropertyTransactionJpaEntity, String> {

    Page<RePropertyTransactionJpaEntity> findByBuyerIdOrderByUpdatedAtDesc(UUID buyerId, Pageable pageable);

    Page<RePropertyTransactionJpaEntity> findByBuyerIdAndCurrentStageIgnoreCaseOrderByUpdatedAtDesc(
            UUID buyerId, String currentStage, Pageable pageable
    );

    Page<RePropertyTransactionJpaEntity> findByCurrentStageIgnoreCaseOrderByUpdatedAtDesc(
            String currentStage, Pageable pageable
    );

    List<RePropertyTransactionJpaEntity> findAllByOrderByUpdatedAtDesc();

    Optional<RePropertyTransactionJpaEntity> findByDepositId(String depositId);
}

