package com.nexus.notification.chat.application.dto.response;

import com.nexus.notification.chat.domain.model.ChatChannelType;
import com.nexus.notification.chat.domain.model.ChatConversationStatus;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

public record ConversationSummaryResponse(
        UUID conversationId,
        ChatChannelType channelType,
        ChatConversationStatus status,
        List<ConversationParticipantResponse> participants,
        String lastMessagePreview,
        Instant lastMessageAt,
        int unreadCount,
        ComplaintSummaryResponse complaintSummary,
        Instant createdAt
) {
    public record ComplaintSummaryResponse(
            UUID disputeId,
            String disputeCode,
            String itemTitle,
            String status
    ) {
    }
}
