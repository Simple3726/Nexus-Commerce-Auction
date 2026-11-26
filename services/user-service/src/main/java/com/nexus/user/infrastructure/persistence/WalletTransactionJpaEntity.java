package com.nexus.user.infrastructure.persistence;

import jakarta.persistence.*;
import lombok.*;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "wallet_transactions")
@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class WalletTransactionJpaEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Column(name = "wallet_id", nullable = false)
    private UUID walletId;

    @Column(name = "reference_id", nullable = false, length = 100)
    private String referenceId;

    @Column(name = "reference_type", nullable = false, length = 50)
    private String referenceType; // TOP_UP, WITHDRAWAL, ORDER_PAYMENT, ESCROW_RELEASE, AUCTION_DEPOSIT, PLATFORM_FEE, REFUND

    @Column(name = "hold_reference_id", length = 100)
    private String holdReferenceId;

    @Column(precision = 19, scale = 2, nullable = false)
    private BigDecimal amount;

    @Column(name = "balance_before", precision = 19, scale = 2, nullable = false)
    private BigDecimal balanceBefore;

    @Column(name = "balance_after", precision = 19, scale = 2, nullable = false)
    private BigDecimal balanceAfter;

    @Column(name = "hold_balance_before", precision = 19, scale = 2)
    private BigDecimal holdBalanceBefore;

    @Column(name = "hold_balance_after", precision = 19, scale = 2)
    private BigDecimal holdBalanceAfter;

    @Column(name = "available_balance_after", precision = 19, scale = 2)
    private BigDecimal availableBalanceAfter;

    @Column(nullable = false, length = 10)
    private String direction; // CREDIT, DEBIT

    @Column(nullable = false, length = 20)
    private String status; // PENDING, COMPLETED, FAILED, CANCELLED

    @Column(columnDefinition = "TEXT")
    private String description;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @PrePersist
    protected void onCreate() {
        createdAt = Instant.now();
        if (status == null) status = "COMPLETED";
    }
}

