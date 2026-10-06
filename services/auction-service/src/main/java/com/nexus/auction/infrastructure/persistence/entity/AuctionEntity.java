package com.nexus.auction.infrastructure.persistence.entity;

import com.nexus.auction.domain.model.AuctionStatus;
import jakarta.persistence.*;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "auctions")
public class AuctionEntity {
    @Id private UUID id;
    @Column(name = "seller_id", nullable = false) private UUID sellerId;
    @Enumerated(EnumType.STRING) @Column(nullable = false) private AuctionStatus status;
    @Column(name = "starting_price", nullable = false) private BigDecimal startingPrice;
    @Column(name = "bid_increment", nullable = false) private BigDecimal bidIncrement;
    @Column(name = "current_price", nullable = false) private BigDecimal currentPrice;
    @Column(name = "highest_bidder_id") private UUID highestBidderId;
    @Column(name = "start_time", nullable = false) private Instant startTime;
    @Column(name = "end_time", nullable = false) private Instant endTime;
    @Version private long version;

    protected AuctionEntity() {}

    public AuctionEntity(UUID id, UUID sellerId, AuctionStatus status, BigDecimal startingPrice, BigDecimal bidIncrement,
                         BigDecimal currentPrice, UUID highestBidderId, Instant startTime, Instant endTime, long version) {
        this.id = id; this.sellerId = sellerId; this.status = status; this.startingPrice = startingPrice;
        this.bidIncrement = bidIncrement; this.currentPrice = currentPrice; this.highestBidderId = highestBidderId;
        this.startTime = startTime; this.endTime = endTime; this.version = version;
    }

    public UUID getId() { return id; }
    public UUID getSellerId() { return sellerId; }
    public AuctionStatus getStatus() { return status; }
    public BigDecimal getStartingPrice() { return startingPrice; }
    public BigDecimal getBidIncrement() { return bidIncrement; }
    public BigDecimal getCurrentPrice() { return currentPrice; }
    public UUID getHighestBidderId() { return highestBidderId; }
    public Instant getStartTime() { return startTime; }
    public Instant getEndTime() { return endTime; }
    public long getVersion() { return version; }
}
