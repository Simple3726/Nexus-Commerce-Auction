package com.nexus.user.infrastructure.persistence;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.Optional;
import java.util.UUID;

@Repository
public interface StoreJpaRepository extends JpaRepository<StoreJpaEntity, UUID> {
    Optional<StoreJpaEntity> findBySellerId(UUID sellerId);
    Optional<StoreJpaEntity> findBySlug(String slug);
    boolean existsBySlug(String slug);
    boolean existsBySellerId(UUID sellerId);
}

