package com.nexus.commerce.infrastructure.persistence.repository;

import com.nexus.commerce.infrastructure.persistence.entity.OrderJpaEntity;
import jakarta.persistence.LockModeType;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface OrderSpringDataRepository extends JpaRepository<OrderJpaEntity, UUID> {

    @Override
    @EntityGraph(attributePaths = {"items"})
    Optional<OrderJpaEntity> findById(UUID orderId);

    @EntityGraph(attributePaths = {"items"})
    Optional<OrderJpaEntity> findByOrderNumber(String orderNumber);

    @EntityGraph(attributePaths = {"items"})
    Optional<OrderJpaEntity> findByIdempotencyKey(String idempotencyKey);

    @EntityGraph(attributePaths = {"items"})
    Optional<OrderJpaEntity> findByCheckoutId(UUID checkoutId);

    @EntityGraph(attributePaths = {"items"})
    Optional<OrderJpaEntity> findByAuctionId(UUID auctionId);

    @EntityGraph(attributePaths = {"items"})
    List<OrderJpaEntity> findByUserIdOrderByCreatedAtDesc(UUID userId);

    @EntityGraph(attributePaths = {"items"})
    List<OrderJpaEntity> findByUserIdAndStatusOrderByCreatedAtDesc(UUID userId, String status);

    @EntityGraph(attributePaths = {"items"})
    @Query("SELECT DISTINCT o FROM OrderJpaEntity o JOIN o.items i WHERE i.sellerId = :sellerId ORDER BY o.createdAt DESC")
    List<OrderJpaEntity> findBySellerIdOrderByCreatedAtDesc(@Param("sellerId") UUID sellerId);

    @EntityGraph(attributePaths = {"items"})
    @Query("SELECT DISTINCT o FROM OrderJpaEntity o JOIN o.items i WHERE i.sellerId = :sellerId AND o.status = :status ORDER BY o.createdAt DESC")
    List<OrderJpaEntity> findBySellerIdAndStatusOrderByCreatedAtDesc(@Param("sellerId") UUID sellerId, @Param("status") String status);

    @EntityGraph(attributePaths = {"items"})
    List<OrderJpaEntity> findAllByOrderByCreatedAtDesc();

    @EntityGraph(attributePaths = {"items"})
    List<OrderJpaEntity> findByStatusOrderByCreatedAtDesc(String status);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT o FROM OrderJpaEntity o WHERE o.orderId = :orderId")
    Optional<OrderJpaEntity> findByIdForUpdate(@Param("orderId") UUID orderId);

    @EntityGraph(attributePaths = {"items"})
    List<OrderJpaEntity> findAllByOrderByCreatedAtDesc(Pageable pageable);

    @Query("""
            SELECT
                COALESCE(SUM(CASE WHEN o.status NOT IN :excludedStatuses THEN o.totalAmount ELSE 0 END), 0),
                COALESCE(SUM(CASE WHEN o.status NOT IN :excludedStatuses AND o.source = 'CART' THEN o.totalAmount ELSE 0 END), 0),
                COALESCE(SUM(CASE WHEN o.status NOT IN :excludedStatuses AND o.source = 'AUCTION' THEN o.totalAmount ELSE 0 END), 0),
                COALESCE(SUM(CASE WHEN o.status IN :escrowStatuses THEN o.totalAmount ELSE 0 END), 0),
                COUNT(CASE WHEN o.status NOT IN :excludedStatuses THEN 1 ELSE NULL END),
                COUNT(CASE WHEN o.status = 'DELIVERED' THEN 1 ELSE NULL END),
                COUNT(CASE WHEN o.status <> 'PENDING_PAYMENT' THEN 1 ELSE NULL END)
            FROM OrderJpaEntity o
            """)
    List<Object[]> summarizeAdminOrders(
            @Param("excludedStatuses") Collection<String> excludedStatuses,
            @Param("escrowStatuses") Collection<String> escrowStatuses
    );
}
