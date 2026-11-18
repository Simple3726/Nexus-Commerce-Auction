package com.nexus.notification.chat.domain.model;

/**
 * Crash-consistent lease state machine for chat outbox events.
 */
public enum ChatOutboxStatus {
    PENDING,
    PROCESSING,
    PUBLISHED,
    FAILED;

    public boolean canTransitionTo(ChatOutboxStatus target) {
        if (target == null) {
            return false;
        }
        return switch (this) {
            case PENDING -> target == PROCESSING;
            case PROCESSING -> target == PROCESSING || target == PUBLISHED || target == PENDING || target == FAILED;
            case PUBLISHED, FAILED -> false;
        };
    }
}
