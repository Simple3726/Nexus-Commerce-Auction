package com.nexus.notification.chat.domain.model;

/**
 * Lifecycle statuses for a chat conversation.
 */
public enum ChatConversationStatus {
    ACTIVE,
    CLOSED,
    ARCHIVED;

    public boolean canTransitionTo(ChatConversationStatus target) {
        if (target == null) {
            return false;
        }
        return switch (this) {
            case ACTIVE -> target == ACTIVE || target == CLOSED || target == ARCHIVED;
            case CLOSED -> target == CLOSED || target == ARCHIVED;
            case ARCHIVED -> target == ARCHIVED;
        };
    }

    public boolean allowsNewMessages() {
        return this == ACTIVE;
    }
}
