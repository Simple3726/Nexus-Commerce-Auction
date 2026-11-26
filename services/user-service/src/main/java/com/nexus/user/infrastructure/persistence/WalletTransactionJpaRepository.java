package com.nexus.user.infrastructure.persistence;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.Optional;
import java.util.UUID;

@Repository
public interface WalletTransactionJpaRepository extends JpaRepository<WalletTransactionJpaEntity, UUID> {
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
}

