package com.nexus.notification.chat.application.dto.event;

import com.nexus.notification.chat.domain.model.ChatParticipantRole;
import java.time.Instant;
import java.util.UUID;

/**
 * STOMP payload pushed to /user/queue/chat.read for CHAT_CONVERSATION_READ events.
 */
public record ChatReadReceiptWsEvent(
        UUID eventId,
        String eventType,
        UUID conversationId,
        UUID userId,
        ChatParticipantRole participantRole,
        Instant lastReadAt,
        UUID lastReadMessageId
) {
}
