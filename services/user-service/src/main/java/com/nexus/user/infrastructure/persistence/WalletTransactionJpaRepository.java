package com.nexus.user.infrastructure.persistence;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.math.BigDecimal;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface WalletTransactionJpaRepository extends JpaRepository<WalletTransactionJpaEntity, UUID> {

    @Query("""
            SELECT new com.nexus.user.application.dto.AdminAuctionWalletEntry(
                t.id, w.userId, t.referenceId, t.holdReferenceId, t.referenceType, t.amount,
                t.holdBalanceBefore, t.holdBalanceAfter, t.status, t.createdAt)
            FROM WalletTransactionJpaEntity t JOIN WalletJpaEntity w ON w.id = t.walletId
            WHERE (t.referenceType IN ('AUCTION_DEPOSIT', 'AUCTION_DEPOSIT_HOLD', 'AUCTION_DEPOSIT_RELEASE',
                                       'AUCTION_DEPOSIT_SETTLE', 'AUCTION_DEPOSIT_FORFEIT_SETTLE',
                                       'AUCTION_DEPOSIT_FORFEIT_CREDIT')
                   AND (t.referenceId = :auctionId OR t.referenceId LIKE CONCAT(:auctionId, ':%')))
               OR (t.referenceType = 'ORDER_PAYMENT'
                   AND (t.holdReferenceId = :auctionId OR t.holdReferenceId LIKE CONCAT(:auctionId, ':%')))
            ORDER BY t.createdAt, t.id
            """)
    java.util.List<com.nexus.user.application.dto.AdminAuctionWalletEntry> findAuctionWalletEntries(
            @Param("auctionId") String auctionId);
    Page<WalletTransactionJpaEntity> findByWalletIdOrderByCreatedAtDesc(UUID walletId, Pageable pageable);

    Optional<WalletTransactionJpaEntity> findByReferenceId(String referenceId);

    Optional<WalletTransactionJpaEntity> findFirstByWalletIdAndReferenceIdAndReferenceTypeOrderByCreatedAtDesc(
            UUID walletId, String referenceId, String referenceType);

    @Query("""
            SELECT COUNT(DISTINCT wt.referenceId)
            FROM WalletTransactionJpaEntity wt, WalletJpaEntity w
            WHERE wt.walletId = w.id
              AND w.userId = :userId
              AND w.type = 'BUYER'
              AND wt.referenceType IN ('ORDER_PAYMENT', 'AUCTION_SETTLEMENT')
              AND wt.direction = 'DEBIT'
              AND wt.status = 'COMPLETED'
              AND wt.referenceId LIKE 'ORD-AUC-%'
            """)
    long countDistinctPaidAuctionOrdersByUserId(@Param("userId") UUID userId);

    @Query("""
            SELECT COUNT(DISTINCT wt.referenceId)
            FROM WalletTransactionJpaEntity wt, WalletJpaEntity w
            WHERE wt.walletId = w.id
              AND w.userId = :userId
              AND wt.status = 'COMPLETED'
              AND wt.referenceType IN ('ORDER_PAYMENT', 'AUCTION_SETTLEMENT')
              AND wt.direction = 'DEBIT'
            """)
    long countDistinctPaidOrdersByUserId(@Param("userId") UUID userId);

    /**
     * Sum of positive hold additions (HOLD_BUYER) recorded for a specific business reference
     * or auction-level prefix (e.g. auctionId matching auctionId:depositId).
     */
    @Query("""
            SELECT COALESCE(SUM(t.holdBalanceAfter - t.holdBalanceBefore), 0)
            FROM WalletTransactionJpaEntity t
            WHERE t.walletId = :walletId
              AND (t.referenceId = :referenceId OR t.referenceId LIKE CONCAT(:referenceId, ':%'))
              AND t.status = 'COMPLETED'
              AND t.holdBalanceBefore IS NOT NULL
              AND t.holdBalanceAfter IS NOT NULL
              AND t.holdBalanceAfter > t.holdBalanceBefore
            """)
    BigDecimal sumHeldAmountForReference(@Param("walletId") UUID walletId, @Param("referenceId") String referenceId);

    /**
     * Sum of hold reductions (RELEASE_HOLD, SETTLE_HOLD, SETTLE_AND_DEBIT_BUYER) recorded for a
     * specific business reference, auction-level prefix, or explicit holdReferenceId linkage.
     */
    @Query("""
            SELECT COALESCE(SUM(t.holdBalanceBefore - t.holdBalanceAfter), 0)
            FROM WalletTransactionJpaEntity t
            WHERE t.walletId = :walletId
              AND (
                  t.referenceId = :referenceId
                  OR t.referenceId LIKE CONCAT(:referenceId, ':%')
                  OR t.holdReferenceId = :referenceId
                  OR t.holdReferenceId LIKE CONCAT(:referenceId, ':%')
              )
              AND t.status = 'COMPLETED'
              AND t.holdBalanceBefore IS NOT NULL
              AND t.holdBalanceAfter IS NOT NULL
              AND t.holdBalanceAfter < t.holdBalanceBefore
            """)
    BigDecimal sumConsumedHoldForReference(@Param("walletId") UUID walletId, @Param("referenceId") String referenceId);

    /**
     * Net outstanding hold balance currently allocated to OTHER tracked business references in the same wallet.
     */
    @Query("""
            SELECT COALESCE(SUM(t.holdBalanceAfter - t.holdBalanceBefore), 0)
            FROM WalletTransactionJpaEntity t
            WHERE t.walletId = :walletId
              AND t.referenceId <> :referenceId
              AND t.referenceId NOT LIKE CONCAT(:referenceId, ':%')
              AND (t.holdReferenceId IS NULL OR (t.holdReferenceId <> :referenceId AND t.holdReferenceId NOT LIKE CONCAT(:referenceId, ':%')))
              AND t.status = 'COMPLETED'
              AND t.holdBalanceBefore IS NOT NULL
              AND t.holdBalanceAfter IS NOT NULL
            """)
    BigDecimal sumNetOutstandingHoldForOtherReferences(@Param("walletId") UUID walletId, @Param("referenceId") String referenceId);

    /**
     * Total debited payment amount recorded for a specific business reference (for cumulative refund cap enforcement).
     */
    @Query("""
            SELECT COALESCE(SUM(t.balanceBefore - t.balanceAfter), 0)
            FROM WalletTransactionJpaEntity t
            WHERE t.walletId = :walletId
              AND t.referenceId = :referenceId
              AND t.status = 'COMPLETED'
              AND t.direction = 'DEBIT'
              AND t.balanceBefore > t.balanceAfter
            """)
    BigDecimal sumDebitedAmountForReference(@Param("walletId") UUID walletId, @Param("referenceId") String referenceId);

    /**
     * Total already refunded amount recorded for a specific business reference.
     */
    @Query("""
            SELECT COALESCE(SUM(t.balanceAfter - t.balanceBefore), 0)
            FROM WalletTransactionJpaEntity t
            WHERE t.walletId = :walletId
              AND t.referenceId = :referenceId
              AND t.status = 'COMPLETED'
              AND t.direction = 'CREDIT'
              AND UPPER(t.referenceType) LIKE 'REFUND%'
              AND t.balanceAfter > t.balanceBefore
            """)
    BigDecimal sumRefundedAmountForReference(@Param("walletId") UUID walletId, @Param("referenceId") String referenceId);
}
