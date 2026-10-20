package com.nexus.auction.infrastructure.persistence.entity;

import jakarta.persistence.*;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "bids", uniqueConstraints = @UniqueConstraint(columnNames = {"auction_id", "bidder_id", "idempotency_key"}))
public class BidEntity {
    @Id private UUID id;
    @Column(name = "auction_id", nullable = false) private UUID auctionId;
    @Column(name = "bidder_id", nullable = false) private UUID bidderId;
    @Column(name = "bid_amount", nullable = false) private BigDecimal amount;
    @Column(name = "idempotency_key", nullable = false) private String idempotencyKey;
    @Column(name = "bid_time", nullable = false) private Instant placedAt;

    protected BidEntity() {}

    public BidEntity(UUID id, UUID auctionId, UUID bidderId, BigDecimal amount, String idempotencyKey, Instant placedAt) {
        this.id = id; this.auctionId = auctionId; this.bidderId = bidderId; this.amount = amount;
        this.idempotencyKey = idempotencyKey; this.placedAt = placedAt;
    }

    public UUID getId() { return id; }
    public UUID getAuctionId() { return auctionId; }
    public UUID getBidderId() { return bidderId; }
    public BigDecimal getAmount() { return amount; }
    public String getIdempotencyKey() { return idempotencyKey; }
    public Instant getPlacedAt() { return placedAt; }
}
