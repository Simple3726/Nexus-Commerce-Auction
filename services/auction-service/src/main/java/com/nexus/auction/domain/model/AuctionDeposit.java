package com.nexus.auction.domain.model;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.Objects;
import java.util.UUID;

public class AuctionDeposit {

    private final UUID id;
    private final UUID auctionId;
    private final UUID bidderId;
    private final BigDecimal amount;
    private AuctionDepositStatus status;
    private UUID walletTxId;
    private final Instant createdAt;
    private Instant updatedAt;

    public AuctionDeposit(
            UUID id,
            UUID auctionId,
            UUID bidderId,
            BigDecimal amount,
            AuctionDepositStatus status,
            UUID walletTxId,
            Instant createdAt,
            Instant updatedAt
    ) {
        this.id = Objects.requireNonNull(id, "id is required");
        this.auctionId = Objects.requireNonNull(auctionId, "auctionId is required");
        this.bidderId = Objects.requireNonNull(bidderId, "bidderId is required");
        this.amount = Objects.requireNonNull(amount, "amount is required");
        this.status = status != null ? status : AuctionDepositStatus.HELD;
        this.walletTxId = walletTxId;
        this.createdAt = createdAt != null ? createdAt : Instant.now();
        this.updatedAt = updatedAt != null ? updatedAt : this.createdAt;
    }

    public static AuctionDeposit create(
            UUID auctionId,
            UUID bidderId,
            BigDecimal amount,
            UUID walletTxId,
            Instant now
    ) {
        Instant timestamp = now != null ? now : Instant.now();
        return new AuctionDeposit(
                UUID.randomUUID(),
                auctionId,
                bidderId,
                amount,
                AuctionDepositStatus.HELD,
                walletTxId,
                timestamp,
                timestamp
        );
    }

    public static AuctionDeposit createWithId(
            UUID id,
            UUID auctionId,
            UUID bidderId,
            BigDecimal amount,
            UUID walletTxId,
            Instant now
    ) {
        Instant timestamp = now != null ? now : Instant.now();
        return new AuctionDeposit(
                id != null ? id : UUID.randomUUID(),
                auctionId,
                bidderId,
                amount,
                AuctionDepositStatus.HELD,
                walletTxId,
                timestamp,
                timestamp
        );
    }

    public void markRefunded(Instant now) {
        this.status = AuctionDepositStatus.REFUNDED;
        this.updatedAt = now != null ? now : Instant.now();
    }

    public void markForfeited(Instant now) {
        this.status = AuctionDepositStatus.FORFEITED;
        this.updatedAt = now != null ? now : Instant.now();
    }

    public void markSettled(Instant now) {
        this.status = AuctionDepositStatus.SETTLED;
        this.updatedAt = now != null ? now : Instant.now();
    }

    public UUID getId() { return id; }
    public UUID getAuctionId() { return auctionId; }
    public UUID getBidderId() { return bidderId; }
    public BigDecimal getAmount() { return amount; }
    public AuctionDepositStatus getStatus() { return status; }
    public UUID getWalletTxId() { return walletTxId; }
    public Instant getCreatedAt() { return createdAt; }
    public Instant getUpdatedAt() { return updatedAt; }

    public void setWalletTxId(UUID walletTxId) { this.walletTxId = walletTxId; }
}
