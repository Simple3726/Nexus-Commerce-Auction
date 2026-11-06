package com.nexus.user.infrastructure.persistence;

import jakarta.persistence.*;
import lombok.*;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "wallets", uniqueConstraints = {
        @UniqueConstraint(name = "uq_wallets_user_type", columnNames = {"user_id", "type"})
})
@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class WalletJpaEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Column(name = "user_id", nullable = false)
    private UUID userId;

    @Column(name = "store_id")
    private UUID storeId;

    @Column(nullable = false, length = 20)
    private String type; // BUYER, SELLER

    @Column(nullable = false, length = 10)
    private String currency; // VND

    @Column(precision = 19, scale = 2, nullable = false)
    private BigDecimal balance;

    @Column(name = "hold_balance", precision = 19, scale = 2, nullable = false)
    private BigDecimal holdBalance;

    @Column(nullable = false, length = 20)
    private String status; // ACTIVE, FROZEN, LOCKED

    @Version
    @Column(nullable = false)
    private Long version;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    @PrePersist
    protected void onCreate() {
        createdAt = Instant.now();
        updatedAt = Instant.now();
        if (currency == null) currency = "VND";
        if (balance == null) balance = BigDecimal.ZERO;
        if (holdBalance == null) holdBalance = BigDecimal.ZERO;
        if (status == null) status = "ACTIVE";
        if (version == null) version = 0L;
    }

    @PreUpdate
    protected void onUpdate() {
        updatedAt = Instant.now();
    }
}

