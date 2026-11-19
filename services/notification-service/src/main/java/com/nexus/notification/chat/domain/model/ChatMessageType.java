package com.nexus.notification.chat.domain.model;

/**
 * Supported chat message types.
 */
public enum ChatMessageType {
    TEXT,
    IMAGE,
    ITEM_SHARE,
    SYSTEM;

    public boolean isUserGenerated() {
        return this != SYSTEM;
    }
}
