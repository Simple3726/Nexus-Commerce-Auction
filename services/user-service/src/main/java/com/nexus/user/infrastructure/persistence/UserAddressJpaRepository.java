package com.nexus.user.infrastructure.persistence;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface UserAddressJpaRepository extends JpaRepository<UserAddressJpaEntity, UUID> {

    List<UserAddressJpaEntity> findByUserIdOrderByIsDefaultDescCreatedAtDesc(UUID userId);

    Optional<UserAddressJpaEntity> findByIdAndUserId(UUID id, UUID userId);

    Optional<UserAddressJpaEntity> findFirstByUserIdAndIsDefaultTrue(UUID userId);

    Optional<UserAddressJpaEntity> findFirstByUserIdOrderByCreatedAtDesc(UUID userId);

    long countByUserId(UUID userId);

    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("UPDATE UserAddressJpaEntity a SET a.isDefault = false, a.updatedAt = CURRENT_TIMESTAMP WHERE a.userId = :userId AND a.isDefault = true")
    int clearDefaultForUser(@Param("userId") UUID userId);
}

