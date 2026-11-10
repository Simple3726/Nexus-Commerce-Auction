package com.nexus.commerce.infrastructure.persistence.repository;

import com.nexus.commerce.infrastructure.persistence.entity.ReFavoritePropertyJpaEntity;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface ReFavoritePropertySpringDataRepository extends JpaRepository<ReFavoritePropertyJpaEntity, String> {

    boolean existsByBuyerIdAndPropertyId(UUID buyerId, String propertyId);

    Optional<ReFavoritePropertyJpaEntity> findByBuyerIdAndPropertyId(UUID buyerId, String propertyId);

    List<ReFavoritePropertyJpaEntity> findByBuyerIdOrderByCreatedAtDesc(UUID buyerId);
}
