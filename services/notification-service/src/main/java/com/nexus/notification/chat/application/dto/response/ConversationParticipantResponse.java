package com.nexus.notification.chat.application.dto.response;

import com.nexus.notification.chat.domain.model.ChatParticipantRole;
import java.time.Instant;
import java.util.UUID;

public record ConversationParticipantResponse(
        UUID userId,
        ChatParticipantRole role,
        String displayName,
        String avatarUrl,
        Instant joinedAt,
        Instant lastReadAt,
        int unreadCount
) {
}
