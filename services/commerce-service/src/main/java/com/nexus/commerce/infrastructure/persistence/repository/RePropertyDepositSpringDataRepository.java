package com.nexus.commerce.infrastructure.persistence.repository;

import com.nexus.commerce.infrastructure.persistence.entity.RePropertyDepositJpaEntity;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.UUID;

@Repository
public interface RePropertyDepositSpringDataRepository extends JpaRepository<RePropertyDepositJpaEntity, String> {

    List<RePropertyDepositJpaEntity> findByBuyerIdOrderByCreatedAtDesc(UUID buyerId);

    List<RePropertyDepositJpaEntity> findByBuyerIdAndStatusIgnoreCaseOrderByCreatedAtDesc(UUID buyerId, String status);

    List<RePropertyDepositJpaEntity> findByStatusIgnoreCaseOrderByCreatedAtDesc(String status);

    List<RePropertyDepositJpaEntity> findAllByOrderByCreatedAtDesc();
}

