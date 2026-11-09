package com.nexus.auction.domain.model;

/**
 * Trạng thái lượt đặt giá chuẩn SRS 3.5 & DB enum bid_status (V1 + V2).
 */
public enum BidStatus {
    ACCEPTED,
    WINNING,
    OUTBID,
    WON,
    REJECTED
}
