package com.nexus.user.infrastructure.persistence;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

/**
 * Spring Data JPA Repository cho hồ sơ mở gian hàng.
 */
public interface StoreRegistrationJpaRepository extends JpaRepository<StoreRegistrationJpaEntity, UUID> {

    Optional<StoreRegistrationJpaEntity> findFirstByUserIdOrderByCreatedAtDesc(UUID userId);

    List<StoreRegistrationJpaEntity> findByUserIdInOrderByCreatedAtDesc(Collection<UUID> userIds);

    Optional<StoreRegistrationJpaEntity> findByUserIdAndStatus(UUID userId, String status);

    boolean existsByUserIdAndStatus(UUID userId, String status);

    boolean existsByStoreNameIgnoreCaseAndStatus(String storeName, String status);

    long countByStatus(String status);

    @Query("SELECT r FROM StoreRegistrationJpaEntity r WHERE r.pickupLatitude IS NOT NULL " +
            "AND (r.addressVerifiedAt < :cutoff OR r.addressVerifiedAt IS NULL OR r.addressVerifiedAt > :futureCutoff)")
    List<StoreRegistrationJpaEntity> findGoogleRetentionCandidates(
            @Param("cutoff") Instant cutoff,
            @Param("futureCutoff") Instant futureCutoff
    );

    @Query("SELECT r FROM StoreRegistrationJpaEntity r WHERE " +
            "(:status IS NULL OR :status = '' OR r.status = :status) AND " +
            "(:keyword IS NULL OR :keyword = '' OR " +
            "LOWER(r.storeName) LIKE LOWER(CONCAT('%', :keyword, '%')) OR " +
            "LOWER(r.email) LIKE LOWER(CONCAT('%', :keyword, '%')) OR " +
            "LOWER(r.phone) LIKE LOWER(CONCAT('%', :keyword, '%')) OR " +
            "LOWER(r.identificationNumber) LIKE LOWER(CONCAT('%', :keyword, '%')))")
    Page<StoreRegistrationJpaEntity> searchRegistrations(
            @Param("keyword") String keyword,
            @Param("status") String status,
            Pageable pageable
    );
}

