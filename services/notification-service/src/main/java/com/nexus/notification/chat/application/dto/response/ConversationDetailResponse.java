package com.nexus.notification.chat.application.dto.response;

import com.nexus.notification.chat.domain.model.ChatChannelType;
import com.nexus.notification.chat.domain.model.ChatConversationStatus;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

public record ConversationDetailResponse(
        UUID conversationId,
        ChatChannelType channelType,
        ChatConversationStatus status,
        List<ConversationParticipantResponse> participants,
        ComplaintDetailResponse complaintDetail,
        String lastMessagePreview,
        Instant lastMessageAt,
        Instant createdAt
) {
    public record ComplaintDetailResponse(
            UUID disputeId,
            String disputeCode,
            UUID orderId,
            String itemTitle,
            String reasonTitle,
            String status
    ) {
    }
}
