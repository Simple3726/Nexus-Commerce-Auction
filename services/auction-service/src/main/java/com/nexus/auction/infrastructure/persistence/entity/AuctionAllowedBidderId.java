package com.nexus.auction.infrastructure.persistence.entity;

import java.io.Serializable;
import java.util.Objects;
import java.util.UUID;

/**
 * Composite Primary Key (auction_id, user_id) cho bảng auction_allowed_bidders.
 */
public class AuctionAllowedBidderId implements Serializable {

    private UUID auctionId;
    private UUID userId;

    public AuctionAllowedBidderId() {
    }

    public AuctionAllowedBidderId(UUID auctionId, UUID userId) {
        this.auctionId = auctionId;
        this.userId = userId;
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

    @Override
    public boolean equals(Object o) {
        if (this == o) return true;
        if (!(o instanceof AuctionAllowedBidderId that)) return false;
        return Objects.equals(auctionId, that.auctionId) && Objects.equals(userId, that.userId);
    }

    @Override
    public int hashCode() {
        return Objects.hash(auctionId, userId);
    }
}
