package com.nexus.commerce.infrastructure.persistence.repository;

import com.nexus.commerce.infrastructure.persistence.entity.RePropertyOfferJpaEntity;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.UUID;

@Repository
public interface RePropertyOfferSpringDataRepository extends JpaRepository<RePropertyOfferJpaEntity, String> {

    Page<RePropertyOfferJpaEntity> findByBuyerIdOrderByUpdatedAtDesc(UUID buyerId, Pageable pageable);

    Page<RePropertyOfferJpaEntity> findByBuyerIdAndStatusIgnoreCaseOrderByUpdatedAtDesc(
            UUID buyerId, String status, Pageable pageable
    );

    Page<RePropertyOfferJpaEntity> findByStatusIgnoreCaseOrderByUpdatedAtDesc(String status, Pageable pageable);

    List<RePropertyOfferJpaEntity> findAllByOrderByUpdatedAtDesc();
}

