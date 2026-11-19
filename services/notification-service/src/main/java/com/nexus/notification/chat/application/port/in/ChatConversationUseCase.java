package com.nexus.notification.chat.application.port.in;

import com.nexus.notification.chat.application.dto.request.AddComplaintParticipantRequest;
import com.nexus.notification.chat.application.dto.request.OpenConversationRequest;
import com.nexus.notification.chat.application.dto.response.ConversationDetailResponse;
import com.nexus.notification.chat.application.dto.response.ConversationPageResponse;
import com.nexus.notification.chat.application.dto.response.ConversationParticipantResponse;
import com.nexus.notification.chat.application.dto.response.ConversationSharedItemResponse;
import java.util.List;
import java.util.UUID;

/**
 * Inbound application port for Chat Conversation Management (API 1, API 2, API 5, API 7).
 */
public interface ChatConversationUseCase {

    record OpenConversationResult(
            ConversationDetailResponse conversation,
            boolean created
    ) {
    }

    OpenConversationResult openOrGetConversation(
            UUID callerId,
            boolean callerIsAdmin,
            OpenConversationRequest request
    );

    ConversationPageResponse getMyConversations(
            UUID callerId,
            String channelType,
            String role,
            String keyword,
            int page,
            int size
    );

    List<ConversationSharedItemResponse> getConversationItems(
            UUID callerId,
            UUID conversationId
    );

    ConversationParticipantResponse addComplaintParticipant(
            UUID callerId,
            boolean callerIsAdmin,
            UUID conversationId,
            AddComplaintParticipantRequest request
    );
}
