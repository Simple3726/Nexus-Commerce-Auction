package com.nexus.user.infrastructure.persistence;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface UserAddressJpaRepository extends JpaRepository<UserAddressJpaEntity, UUID> {

    List<UserAddressJpaEntity> findByUserIdOrderByIsDefaultDescCreatedAtDesc(UUID userId);

    Optional<UserAddressJpaEntity> findByIdAndUserId(UUID id, UUID userId);

    Optional<UserAddressJpaEntity> findFirstByUserIdAndIsDefaultTrue(UUID userId);

    Optional<UserAddressJpaEntity> findFirstByUserIdOrderByCreatedAtDesc(UUID userId);

    @Query("SELECT a FROM UserAddressJpaEntity a WHERE a.latitude IS NOT NULL " +
            "AND (a.verifiedAt < :cutoff OR a.verifiedAt IS NULL OR a.verifiedAt > :futureCutoff)")
    List<UserAddressJpaEntity> findGoogleRetentionCandidates(
            @Param("cutoff") Instant cutoff,
            @Param("futureCutoff") Instant futureCutoff
    );

    long countByUserId(UUID userId);

    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("UPDATE UserAddressJpaEntity a SET a.isDefault = false, a.updatedAt = CURRENT_TIMESTAMP WHERE a.userId = :userId AND a.isDefault = true")
    int clearDefaultForUser(@Param("userId") UUID userId);
}

