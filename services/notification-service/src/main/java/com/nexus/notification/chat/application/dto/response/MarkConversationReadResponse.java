package com.nexus.notification.chat.application.dto.response;

import java.time.Instant;
import java.util.UUID;

/**
 * Response contract for API 6: PATCH /api/v1/chat/conversations/{conversationId}/read.
 */
public record MarkConversationReadResponse(
        UUID conversationId,
        UUID userId,
        Instant lastReadAt,
        UUID lastReadMessageId,
        int unreadCount
) {
}
