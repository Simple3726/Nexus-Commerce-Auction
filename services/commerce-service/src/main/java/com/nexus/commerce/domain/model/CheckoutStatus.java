package com.nexus.commerce.domain.model;

/**
 * Status of a checkout session.
 * Maps to database check constraint: ck_checkout_status
 * CHECK (status IN ('STARTED','CONFIRMED','COMPLETED','EXPIRED','CANCELLED','FAILED'))
 */
public enum CheckoutStatus {
    STARTED,
    CONFIRMED,
    COMPLETED,
    EXPIRED,
    CANCELLED,
    FAILED;

    public boolean isOpen() {
        return this == STARTED || this == CONFIRMED;
    }

    public boolean isTerminal() {
        return this == COMPLETED || this == EXPIRED || this == CANCELLED || this == FAILED;
    }
}

