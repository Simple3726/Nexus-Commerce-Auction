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

import java.time.Instant;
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
    @Query("SELECT DISTINCT o FROM OrderJpaEntity o JOIN o.items i WHERE i.sellerId = :sellerId AND o.demoSeed = false ORDER BY o.createdAt DESC")
    List<OrderJpaEntity> findBySellerIdOrderByCreatedAtDesc(@Param("sellerId") UUID sellerId);

    @EntityGraph(attributePaths = {"items"})
    @Query("SELECT DISTINCT o FROM OrderJpaEntity o JOIN o.items i WHERE i.sellerId = :sellerId AND o.status = :status AND o.demoSeed = false ORDER BY o.createdAt DESC")
    List<OrderJpaEntity> findBySellerIdAndStatusOrderByCreatedAtDesc(@Param("sellerId") UUID sellerId, @Param("status") String status);

    @Query("SELECT o.orderId FROM OrderJpaEntity o WHERE o.userId = :userId ORDER BY o.createdAt DESC")
    List<UUID> findUserOrderIds(@Param("userId") UUID userId, Pageable pageable);

    @Query("SELECT o.orderId FROM OrderJpaEntity o WHERE o.userId = :userId AND o.status = :status ORDER BY o.createdAt DESC")
    List<UUID> findUserOrderIdsByStatus(@Param("userId") UUID userId, @Param("status") String status, Pageable pageable);

    @Query("SELECT o.orderId FROM OrderJpaEntity o WHERE o.demoSeed = false AND EXISTS (SELECT 1 FROM OrderItemJpaEntity i WHERE i.order = o AND i.sellerId = :sellerId) ORDER BY o.createdAt DESC")
    List<UUID> findSellerOrderIds(@Param("sellerId") UUID sellerId, Pageable pageable);

    @Query("SELECT o.orderId FROM OrderJpaEntity o WHERE o.demoSeed = false AND o.status = :status AND EXISTS (SELECT 1 FROM OrderItemJpaEntity i WHERE i.order = o AND i.sellerId = :sellerId) ORDER BY o.createdAt DESC")
    List<UUID> findSellerOrderIdsByStatus(@Param("sellerId") UUID sellerId, @Param("status") String status, Pageable pageable);

    @Query("SELECT o.orderId FROM OrderJpaEntity o WHERE o.demoSeed = false ORDER BY o.createdAt DESC")
    List<UUID> findAllOrderIds(Pageable pageable);

    @Query("SELECT o.orderId FROM OrderJpaEntity o WHERE o.demoSeed = false AND o.status = :status ORDER BY o.createdAt DESC")
    List<UUID> findOrderIdsByStatus(@Param("status") String status, Pageable pageable);

    @EntityGraph(attributePaths = {"items"})
    List<OrderJpaEntity> findByOrderIdInOrderByCreatedAtDesc(Collection<UUID> orderIds);

    @EntityGraph(attributePaths = {"items"})
    List<OrderJpaEntity> findByOrderIdInOrderByPaymentDeadlineAtAsc(Collection<UUID> orderIds);

    @EntityGraph(attributePaths = {"items"})
    List<OrderJpaEntity> findByOrderIdInOrderByCreatedAtAsc(Collection<UUID> orderIds);

    @EntityGraph(attributePaths = {"items"})
    @Query("SELECT o FROM OrderJpaEntity o WHERE o.demoSeed = false ORDER BY o.createdAt DESC")
    List<OrderJpaEntity> findAllByOrderByCreatedAtDesc();

    @EntityGraph(attributePaths = {"items"})
    @Query("SELECT o FROM OrderJpaEntity o WHERE o.demoSeed = false AND o.status = :status ORDER BY o.createdAt DESC")
    List<OrderJpaEntity> findByStatusOrderByCreatedAtDesc(@Param("status") String status);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT o FROM OrderJpaEntity o WHERE o.orderId = :orderId")
    Optional<OrderJpaEntity> findByIdForUpdate(@Param("orderId") UUID orderId);

    @Query("""
            SELECT
                COALESCE(SUM(CASE WHEN o.status NOT IN :excludedStatuses THEN o.totalAmount ELSE 0 END), 0),
                COALESCE(SUM(CASE WHEN o.status NOT IN :excludedStatuses AND o.source = 'CART' THEN o.totalAmount ELSE 0 END), 0),
                COALESCE(SUM(CASE WHEN o.status NOT IN :excludedStatuses AND o.source = 'AUCTION' THEN o.totalAmount ELSE 0 END), 0),
                COALESCE(SUM(CASE WHEN o.status IN :escrowStatuses THEN o.totalAmount ELSE 0 END), 0),
                COUNT(CASE WHEN o.status NOT IN :excludedStatuses THEN 1 ELSE NULL END),
                COUNT(CASE WHEN o.status = 'DELIVERED' THEN 1 ELSE NULL END),
                COUNT(CASE WHEN o.status <> 'PENDING_PAYMENT' THEN 1 ELSE NULL END),
                COUNT(CASE WHEN o.status IN :escrowStatuses THEN 1 ELSE NULL END)
            FROM OrderJpaEntity o
            WHERE o.demoSeed = false
            """)
    List<Object[]> summarizeAdminOrders(
            @Param("excludedStatuses") Collection<String> excludedStatuses,
            @Param("escrowStatuses") Collection<String> escrowStatuses
    );

    @Query("""
            SELECT o.orderId FROM OrderJpaEntity o
            WHERE o.status = 'PENDING_PAYMENT'
              AND o.source = 'CART'
              AND o.paymentDeadlineAt IS NOT NULL
              AND o.paymentDeadlineAt <= :now
            ORDER BY o.paymentDeadlineAt ASC
            """)
    List<UUID> findExpiredPendingCartOrderIds(@Param("now") Instant now, Pageable pageable);

    @Query("""
            SELECT o.orderId FROM OrderJpaEntity o
            WHERE o.status = 'PENDING_PAYMENT'
              AND o.source = 'CART'
              AND o.paymentDeadlineAt IS NULL
              AND o.createdAt <= :createdBefore
              AND EXISTS (
                  SELECT 1 FROM PaymentJpaEntity p
                  WHERE p.orderId = o.orderId
              )
            ORDER BY o.createdAt ASC
            """)
    List<UUID> findLegacyExpiredPendingCartOrderIds(@Param("createdBefore") Instant createdBefore, Pageable pageable);
}
