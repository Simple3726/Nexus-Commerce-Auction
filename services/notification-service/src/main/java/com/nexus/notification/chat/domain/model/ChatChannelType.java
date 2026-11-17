package com.nexus.notification.chat.domain.model;

/**
 * Supported business channels for Chat conversations.
 */
public enum ChatChannelType {
    COMMERCE,
    AUCTION,
    COMPLAINT;

    public boolean isDirectBuyerSellerChannel() {
        return this == COMMERCE || this == AUCTION;
    }

    public boolean isComplaint() {
        return this == COMPLAINT;
    }
}
