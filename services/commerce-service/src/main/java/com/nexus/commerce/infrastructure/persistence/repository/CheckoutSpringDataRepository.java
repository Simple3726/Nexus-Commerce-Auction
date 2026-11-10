package com.nexus.commerce.infrastructure.persistence.repository;

import com.nexus.commerce.domain.model.CheckoutStatus;
import com.nexus.commerce.infrastructure.persistence.entity.CheckoutJpaEntity;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface CheckoutSpringDataRepository extends JpaRepository<CheckoutJpaEntity, UUID> {

    @Override
    @EntityGraph(attributePaths = {"items"})
    Optional<CheckoutJpaEntity> findById(UUID checkoutId);

    @EntityGraph(attributePaths = {"items"})
    Optional<CheckoutJpaEntity> findByCartIdAndStatusIn(UUID cartId, Collection<CheckoutStatus> statuses);

    @EntityGraph(attributePaths = {"items"})
    List<CheckoutJpaEntity> findByCartIdAndStatusInOrderByCreatedAtDesc(UUID cartId, Collection<CheckoutStatus> statuses);

    @EntityGraph(attributePaths = {"items"})
    Optional<CheckoutJpaEntity> findByIdempotencyKey(String idempotencyKey);

    List<CheckoutJpaEntity> findByUserIdOrderByCreatedAtDesc(UUID userId);

    List<CheckoutJpaEntity> findByCartId(UUID cartId);

    boolean existsByCouponId(UUID couponId);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT c FROM CheckoutJpaEntity c WHERE c.checkoutId = :checkoutId")
    Optional<CheckoutJpaEntity> findByIdWithLock(@Param("checkoutId") UUID checkoutId);

    @Modifying(clearAutomatically = true)
    @Query("UPDATE CheckoutJpaEntity c SET c.status = :newStatus, c.updatedAt = :now WHERE c.checkoutId = :checkoutId AND c.status IN :openStatuses AND c.expiresAt < :now")
    int markExpiredIfOpenAndPastDeadline(@Param("checkoutId") UUID checkoutId,
                                         @Param("newStatus") CheckoutStatus newStatus,
                                         @Param("openStatuses") Collection<CheckoutStatus> openStatuses,
                                         @Param("now") Instant now);
}

