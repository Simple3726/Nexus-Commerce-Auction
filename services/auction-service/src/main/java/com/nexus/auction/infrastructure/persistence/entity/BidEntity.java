package com.nexus.auction.infrastructure.persistence.entity;

import com.nexus.auction.domain.model.Bid;
import com.nexus.auction.domain.model.BidStatus;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.PrePersist;
import jakarta.persistence.Table;
import jakarta.persistence.UniqueConstraint;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

/**
 * JPA Entity cho bảng bids, ánh xạ đầy đủ status (BidStatus), masked_bidder_name (BR-08)
 * và unique constraint uq_bids_idempotency (BR-11).
 */
@Entity
@Table(
        name = "bids",
        uniqueConstraints = @UniqueConstraint(
                name = "uq_bids_idempotency",
                columnNames = {"auction_id", "bidder_id", "idempotency_key"}
        )
)
public class BidEntity {

    @Id
    @Column(name = "id", nullable = false, updatable = false)
    private UUID id;

    @Column(name = "auction_id", nullable = false)
    private UUID auctionId;

    @Column(name = "bidder_id", nullable = false)
    private UUID bidderId;

    @Column(name = "bid_amount", nullable = false, precision = 19, scale = 2)
    private BigDecimal amount;

    @Column(name = "bid_time", nullable = false)
    private Instant placedAt;

    @Enumerated(EnumType.STRING)
    @Column(name = "status", nullable = false)
    private BidStatus status = BidStatus.WINNING;

    @Column(name = "idempotency_key", nullable = false, length = 100)
    private String idempotencyKey;

    @Column(name = "masked_bidder_name", length = 100)
    private String maskedBidderName;

    protected BidEntity() {
    }

    /**
     * Constructor 6 tham số tương thích ngược.
     */
    public BidEntity(
            UUID id,
            UUID auctionId,
            UUID bidderId,
            BigDecimal amount,
            String idempotencyKey,
            Instant placedAt
    ) {
        this(id, auctionId, bidderId, amount, placedAt, BidStatus.WINNING, idempotencyKey, Bid.maskBidder(bidderId, null));
    }

    /**
     * Full constructor ánh xạ đầy đủ 8 cột của bảng bids.
     */
    public BidEntity(
            UUID id,
            UUID auctionId,
            UUID bidderId,
            BigDecimal amount,
            Instant placedAt,
            BidStatus status,
            String idempotencyKey,
            String maskedBidderName
    ) {
        this.id = id;
        this.auctionId = auctionId;
        this.bidderId = bidderId;
        this.amount = amount;
        this.placedAt = placedAt != null ? placedAt : Instant.now();
        this.status = status != null ? status : BidStatus.WINNING;
        this.idempotencyKey = idempotencyKey;
        this.maskedBidderName = (maskedBidderName != null && !maskedBidderName.isBlank())
                ? maskedBidderName
                : Bid.maskBidder(bidderId, null);
    }

    @PrePersist
    protected void onCreate() {
        if (this.placedAt == null) {
            this.placedAt = Instant.now();
        }
        if (this.status == null) {
            this.status = BidStatus.WINNING;
        }
        if (this.maskedBidderName == null || this.maskedBidderName.isBlank()) {
            this.maskedBidderName = Bid.maskBidder(this.bidderId, null);
        }
    }

    public UUID getId() { return id; }
    public void setId(UUID id) { this.id = id; }

    public UUID getAuctionId() { return auctionId; }
    public void setAuctionId(UUID auctionId) { this.auctionId = auctionId; }

    public UUID getBidderId() { return bidderId; }
    public void setBidderId(UUID bidderId) { this.bidderId = bidderId; }

    public BigDecimal getAmount() { return amount; }
    public void setAmount(BigDecimal amount) { this.amount = amount; }

    public Instant getPlacedAt() { return placedAt; }
    public void setPlacedAt(Instant placedAt) { this.placedAt = placedAt; }

    public BidStatus getStatus() { return status; }
    public void setStatus(BidStatus status) { this.status = status; }

    public String getIdempotencyKey() { return idempotencyKey; }
    public void setIdempotencyKey(String idempotencyKey) { this.idempotencyKey = idempotencyKey; }

    public String getMaskedBidderName() { return maskedBidderName; }
    public void setMaskedBidderName(String maskedBidderName) { this.maskedBidderName = maskedBidderName; }
}
