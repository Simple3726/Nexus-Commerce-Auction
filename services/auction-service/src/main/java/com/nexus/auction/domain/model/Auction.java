package com.nexus.auction.domain.model;

import com.nexus.auction.domain.event.BidPlaced;
import com.nexus.auction.domain.exception.AuctionErrorCode;
import com.nexus.common.exception.BusinessException;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

/** Aggregate root. Chứa luật nghiệp vụ, KHÔNG phụ thuộc Spring/JPA. */
public class Auction {
    private final UUID id;
    private final UUID sellerId;
    private AuctionStatus status;
    private final BigDecimal startingPrice;
    private final BigDecimal bidIncrement;
    private BigDecimal currentPrice;
    private UUID highestBidderId;
    private final Instant startTime;
    private Instant endTime;
    private long version;

    public Auction(UUID id, UUID sellerId, AuctionStatus status, BigDecimal startingPrice, BigDecimal bidIncrement,
                   BigDecimal currentPrice, UUID highestBidderId, Instant startTime, Instant endTime, long version) {
        this.id = id; this.sellerId = sellerId; this.status = status;
        this.startingPrice = startingPrice; this.bidIncrement = bidIncrement;
        this.currentPrice = currentPrice; this.highestBidderId = highestBidderId;
        this.startTime = startTime; this.endTime = endTime; this.version = version;
    }

    public BigDecimal minimumNextBid() {
        return highestBidderId == null ? startingPrice : currentPrice.add(bidIncrement);
    }

    /** Luật đặt giá (SRS 3.5.2). Trả về domain event để lớp application phát đi qua outbox. */
    public BidPlaced placeBid(UUID bidderId, BigDecimal amount, Instant now) {
        if (status != AuctionStatus.ACTIVE || now.isBefore(startTime) || !now.isBefore(endTime))
            throw new BusinessException(AuctionErrorCode.AUCTION_NOT_ACTIVE);
        if (bidderId.equals(sellerId))
            throw new BusinessException(AuctionErrorCode.SELLER_CANNOT_BID);
        if (amount.compareTo(minimumNextBid()) < 0)
            throw new BusinessException(AuctionErrorCode.BID_TOO_LOW,
                    "Giá tối thiểu hợp lệ: " + minimumNextBid().toPlainString());

        UUID previous = highestBidderId;
        this.currentPrice = amount;
        this.highestBidderId = bidderId;
        // TODO: anti-sniping -> gia hạn endTime theo cấu hình hệ thống (SRS 3.5.1)
        return new BidPlaced(id, bidderId, previous, amount, now);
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
