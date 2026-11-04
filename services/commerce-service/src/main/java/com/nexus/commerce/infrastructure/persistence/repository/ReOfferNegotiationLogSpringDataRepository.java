package com.nexus.commerce.infrastructure.persistence.repository;

import com.nexus.commerce.infrastructure.persistence.entity.ReOfferNegotiationLogJpaEntity;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.UUID;

@Repository
public interface ReOfferNegotiationLogSpringDataRepository extends JpaRepository<ReOfferNegotiationLogJpaEntity, UUID> {

    List<ReOfferNegotiationLogJpaEntity> findByOfferIdOrderByCreatedAtAsc(String offerId);
}

