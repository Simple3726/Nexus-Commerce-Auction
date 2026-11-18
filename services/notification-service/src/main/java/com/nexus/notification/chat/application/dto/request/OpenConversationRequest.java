package com.nexus.notification.chat.application.dto.request;

import com.nexus.notification.chat.domain.model.ChatChannelType;
import com.nexus.notification.chat.domain.model.ChatItemType;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.UUID;

/**
 * Request contract for API 1: POST /api/v1/chat/conversations.
 * Caller identity and participant roles are strictly derived server-side from JWT and peer services.
 */
public record OpenConversationRequest(
        @NotNull(message = "channelType không được để trống")
        ChatChannelType channelType,
        UUID targetSellerId,
        @Size(max = 80, message = "disputeId không hợp lệ")
        String disputeId,
        @Valid
        AttachedItemRequest attachedItem
) {
    public record AttachedItemRequest(
            @NotNull(message = "itemType không được để trống")
            ChatItemType itemType,
            @NotNull(message = "itemId không được để trống")
            UUID itemId,
            UUID variantId
    ) {
    }
}
