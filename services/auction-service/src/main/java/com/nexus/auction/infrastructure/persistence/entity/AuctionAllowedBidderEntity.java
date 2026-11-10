package com.nexus.auction.infrastructure.persistence.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.IdClass;
import jakarta.persistence.PrePersist;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.UUID;

/**
 * JPA Entity cho bảng auction_allowed_bidders (BR-07: Deep Visibility cho phiên RESTRICTED).
 */
@Entity
@Table(name = "auction_allowed_bidders")
@IdClass(AuctionAllowedBidderId.class)
public class AuctionAllowedBidderEntity {

    @Id
    @Column(name = "auction_id", nullable = false, updatable = false)
    private UUID auctionId;

    @Id
    @Column(name = "user_id", nullable = false, updatable = false)
    private UUID userId;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    protected AuctionAllowedBidderEntity() {
    }

    public AuctionAllowedBidderEntity(UUID auctionId, UUID userId) {
        this(auctionId, userId, Instant.now());
    }

    public AuctionAllowedBidderEntity(UUID auctionId, UUID userId, Instant createdAt) {
        this.auctionId = auctionId;
        this.userId = userId;
        this.createdAt = createdAt != null ? createdAt : Instant.now();
    }

    @PrePersist
    protected void onCreate() {
        if (this.createdAt == null) {
            this.createdAt = Instant.now();
        }
    }

    public UUID getAuctionId() {
        return auctionId;
    }

    public void setAuctionId(UUID auctionId) {
        this.auctionId = auctionId;
    }

    public UUID getUserId() {
        return userId;
    }

    public void setUserId(UUID userId) {
        this.userId = userId;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }

    public void setCreatedAt(Instant createdAt) {
        this.createdAt = createdAt;
    }
}
