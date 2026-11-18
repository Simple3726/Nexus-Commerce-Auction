package com.nexus.notification.chat.application.dto.request;

import java.util.UUID;

/**
 * Optional request body for API 6: PATCH /api/v1/chat/conversations/{conversationId}/read.
 * If omitted or lastReadMessageId is null, the server advances the read watermark
 * to the latest non-deleted message in the conversation.
 */
public record MarkConversationReadRequest(
        UUID lastReadMessageId
) {
}
