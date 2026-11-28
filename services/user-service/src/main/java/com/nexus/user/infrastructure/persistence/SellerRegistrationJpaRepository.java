package com.nexus.user.infrastructure.persistence;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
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
public interface SellerRegistrationJpaRepository extends JpaRepository<SellerRegistrationJpaEntity, UUID> {

    Optional<SellerRegistrationJpaEntity> findTopByUserIdOrderByCreatedAtDesc(UUID userId);

    List<SellerRegistrationJpaEntity> findAllByUserIdOrderByCreatedAtDesc(UUID userId);

    List<SellerRegistrationJpaEntity> findByUserIdInOrderByCreatedAtDesc(Collection<UUID> userIds);

    boolean existsByUserIdAndStatusIn(UUID userId, Collection<String> statuses);

    @Query("SELECT r FROM SellerRegistrationJpaEntity r WHERE r.pickupLatitude IS NOT NULL " +
            "AND (r.addressVerifiedAt < :cutoff OR r.addressVerifiedAt IS NULL OR r.addressVerifiedAt > :futureCutoff)")
    List<SellerRegistrationJpaEntity> findGoogleRetentionCandidates(
            @Param("cutoff") Instant cutoff,
            @Param("futureCutoff") Instant futureCutoff
    );

    Page<SellerRegistrationJpaEntity> findByStatus(String status, Pageable pageable);

    @Query("SELECT r FROM SellerRegistrationJpaEntity r WHERE " +
           "(:status IS NULL OR r.status = :status) AND (" +
           ":query IS NULL OR :query = '' OR " +
           "LOWER(r.storeName) LIKE LOWER(CONCAT('%', :query, '%')) OR " +
           "LOWER(r.storeSlug) LIKE LOWER(CONCAT('%', :query, '%')) OR " +
           "LOWER(r.identityFullName) LIKE LOWER(CONCAT('%', :query, '%')) OR " +
           "r.identityNumber LIKE CONCAT('%', :query, '%') OR " +
           "r.taxCode LIKE CONCAT('%', :query, '%'))")
    Page<SellerRegistrationJpaEntity> searchRegistrations(
            @Param("status") String status,
            @Param("query") String query,
            Pageable pageable
    );
}

