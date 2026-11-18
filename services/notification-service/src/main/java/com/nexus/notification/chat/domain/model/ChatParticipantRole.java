package com.nexus.notification.chat.domain.model;

/**
 * Functional role of a participant inside a specific chat conversation.
 * Note: MODERATOR is strictly a conversation-scoped role assigned to users holding system role ADMIN.
 */
public enum ChatParticipantRole {
    BUYER,
    SELLER,
    ADMIN,
    MODERATOR;

    public boolean isStaffParticipant() {
        return this == ADMIN || this == MODERATOR;
    }

    public boolean requiresSystemAdminRole() {
        return isStaffParticipant();
    }

    public ChatSenderRole toSenderRole() {
        return switch (this) {
            case BUYER -> ChatSenderRole.BUYER;
            case SELLER -> ChatSenderRole.SELLER;
            case ADMIN -> ChatSenderRole.ADMIN;
            case MODERATOR -> ChatSenderRole.MODERATOR;
        };
    }
}
