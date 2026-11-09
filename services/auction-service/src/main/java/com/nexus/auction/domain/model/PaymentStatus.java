package com.nexus.auction.domain.model;

/**
 * Trạng thái thanh toán sau khi chốt phiên (SRS 3.5.3.4 / BR-13, BR-14).
 */
public enum PaymentStatus {
    PENDING,
    PAID,
    TIMEOUT,
    CANCELLED
}
