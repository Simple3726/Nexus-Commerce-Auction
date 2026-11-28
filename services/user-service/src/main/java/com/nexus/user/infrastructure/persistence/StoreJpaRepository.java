package com.nexus.user.infrastructure.persistence;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface StoreJpaRepository extends JpaRepository<StoreJpaEntity, UUID> {
    Optional<StoreJpaEntity> findBySellerId(UUID sellerId);
    List<StoreJpaEntity> findBySellerIdIn(Collection<UUID> sellerIds);
    Optional<StoreJpaEntity> findBySlug(String slug);
    boolean existsBySlug(String slug);
    boolean existsBySellerId(UUID sellerId);

    @Query("SELECT s FROM StoreJpaEntity s WHERE s.pickupLatitude IS NOT NULL " +
            "AND (s.addressVerifiedAt < :cutoff OR s.addressVerifiedAt IS NULL OR s.addressVerifiedAt > :futureCutoff)")
    List<StoreJpaEntity> findGoogleRetentionCandidates(
            @Param("cutoff") Instant cutoff,
            @Param("futureCutoff") Instant futureCutoff
    );
}

