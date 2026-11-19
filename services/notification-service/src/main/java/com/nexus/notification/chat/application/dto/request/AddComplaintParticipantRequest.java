package com.nexus.notification.chat.application.dto.request;

import com.nexus.notification.chat.domain.model.ChatParticipantRole;
import jakarta.validation.constraints.NotNull;
import java.util.UUID;

/**
 * Request payload for API 7: POST /api/v1/chat/conversations/{conversationId}/participants.
 * Note: Client-supplied {@code role} cannot escalate privileges; persisted staff role
 * is synchronized strictly from the authoritative Commerce dispute assignment.
 */
public record AddComplaintParticipantRequest(
        @NotNull(message = "userId không được để trống")
        UUID userId,
        ChatParticipantRole role
) {
}
