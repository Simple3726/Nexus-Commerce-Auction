package com.nexus.catalog.infrastructure.persistence;

import jakarta.persistence.LockModeType;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

@Repository
public interface ProductHideStateJpaRepository extends JpaRepository<ProductHideStateJpaEntity, UUID> {

    boolean existsByProductIdAndHiddenTrue(UUID productId);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT state FROM ProductHideStateJpaEntity state WHERE state.productId = :productId")
    Optional<ProductHideStateJpaEntity> findByProductIdForUpdate(@Param("productId") UUID productId);
}
