package com.nexus.commerce.infrastructure.persistence.repository;

import com.nexus.commerce.infrastructure.persistence.entity.OrderItemJpaEntity;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.UUID;

@Repository
public interface OrderItemSpringDataRepository extends JpaRepository<OrderItemJpaEntity, UUID> {

    List<OrderItemJpaEntity> findByOrderOrderId(UUID orderId);

    @Query("SELECT i FROM OrderItemJpaEntity i WHERE i.order.orderId = :orderId")
    List<OrderItemJpaEntity> findByOrderId(@Param("orderId") UUID orderId);

    @Query("""
            SELECT o.orderId, o.status, o.source, o.createdAt, i.subtotal
            FROM OrderItemJpaEntity i
            JOIN i.order o
            WHERE i.sellerId = :sellerId
              AND o.demoSeed = false
              AND o.createdAt >= :from
              AND o.createdAt < :to
            """)
    List<Object[]> findSellerAnalyticsRows(
            @Param("sellerId") UUID sellerId,
            @Param("from") Instant from,
            @Param("to") Instant to
    );

    @Query("""
            SELECT i.sellerId, COALESCE(SUM(i.subtotal), 0), COUNT(DISTINCT o.orderId)
            FROM OrderItemJpaEntity i
            JOIN i.order o
            WHERE o.demoSeed = false
              AND o.status NOT IN :excludedStatuses
            GROUP BY i.sellerId
            ORDER BY SUM(i.subtotal) DESC
            """)
    List<Object[]> findTopSellers(
            @Param("excludedStatuses") Collection<String> excludedStatuses,
            Pageable pageable
    );

    @Query("""
            SELECT i.categoryId, i.categoryName, COALESCE(SUM(i.subtotal), 0)
            FROM OrderItemJpaEntity i
            JOIN i.order o
            WHERE o.demoSeed = false
              AND o.status NOT IN :excludedStatuses
            GROUP BY i.categoryId, i.categoryName
            ORDER BY SUM(i.subtotal) DESC
            """)
    List<Object[]> findRevenueByCategory(@Param("excludedStatuses") Collection<String> excludedStatuses);

    @Query("SELECT DISTINCT i.productId FROM OrderItemJpaEntity i WHERE i.categoryId IS NULL")
    List<UUID> findDistinctProductIdsWithMissingCategory();

    @Modifying
    @Query("UPDATE OrderItemJpaEntity i SET i.categoryId = :categoryId, i.categoryName = :categoryName WHERE i.productId = :productId AND i.categoryId IS NULL")
    int backfillCategoryByProductId(
            @Param("productId") UUID productId,
            @Param("categoryId") UUID categoryId,
            @Param("categoryName") String categoryName
    );

    @Query("""
            SELECT i.productId, COUNT(DISTINCT o.userId), COALESCE(SUM(i.quantity), 0)
            FROM OrderItemJpaEntity i
            JOIN i.order o
            WHERE i.productId IN :productIds
              AND o.status IN :includedStatuses
            GROUP BY i.productId
            """)
    List<Object[]> findProductSalesStatsByProductIds(
            @Param("productIds") Collection<UUID> productIds,
            @Param("includedStatuses") Collection<String> includedStatuses
    );
}
