package com.nexus.commerce.infrastructure.persistence.repository;

import com.nexus.commerce.infrastructure.persistence.entity.CartJpaEntity;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Optional;
import java.util.UUID;

public interface SpringDataCartRepository extends JpaRepository<CartJpaEntity, UUID> {

    @Query("SELECT c FROM CartJpaEntity c LEFT JOIN FETCH c.items WHERE c.userId = :userId AND c.status = 'ACTIVE'")
    Optional<CartJpaEntity> findActiveByUserId(@Param("userId") UUID userId);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT c FROM CartJpaEntity c WHERE c.userId = :userId AND c.status = 'ACTIVE'")
    Optional<CartJpaEntity> findActiveByUserIdWithLock(@Param("userId") UUID userId);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT c FROM CartJpaEntity c WHERE c.cartId = :cartId")
    Optional<CartJpaEntity> findByIdWithLock(@Param("cartId") UUID cartId);

    @Query("SELECT c FROM CartJpaEntity c JOIN c.items i WHERE i.cartItemId = :cartItemId AND c.status = 'ACTIVE'")
    Optional<CartJpaEntity> findActiveCartByItemId(@Param("cartItemId") UUID cartItemId);
}
