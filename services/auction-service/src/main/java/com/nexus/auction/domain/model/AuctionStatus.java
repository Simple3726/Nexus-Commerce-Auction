package com.nexus.auction.domain.model;

/**
 * Trạng thái phiên đấu giá chuẩn SRS 3.5 / 3.6 & DB enum auction_status (V1 + V2).
 */
public enum AuctionStatus {
    DRAFT,
    SCHEDULED,
    ACTIVE,
    ENDED,
    SETTLED,
    COMPLETED,
    UNPAID,
    FAILED,
    CANCELLED;

    public boolean isOpen() {
        return this == SCHEDULED || this == ACTIVE;
    }

    public boolean isTerminal() {
        return this == COMPLETED || this == UNPAID || this == FAILED || this == CANCELLED;
    }
}
