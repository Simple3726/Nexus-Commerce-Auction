package com.nexus.notification.chat.domain.model;

/**
 * Supported realtime outbox event types emitted by the Chat bounded context.
 */
public enum ChatOutboxEventType {
    CHAT_MESSAGE_CREATED,
    CHAT_CONVERSATION_READ
}
