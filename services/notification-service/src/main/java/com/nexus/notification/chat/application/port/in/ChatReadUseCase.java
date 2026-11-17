package com.nexus.notification.chat.application.port.in;

import com.nexus.notification.chat.application.dto.request.MarkConversationReadRequest;
import com.nexus.notification.chat.application.dto.response.MarkConversationReadResponse;
import java.util.UUID;

/**
 * Inbound application use-case port for Phase F API 6: Mark Conversation as Read.
 */
public interface ChatReadUseCase {

    MarkConversationReadResponse markConversationAsRead(
            UUID callerId,
            UUID conversationId,
            MarkConversationReadRequest request
    );
}
