package com.nexus.notification.chat.application.dto.response;

import com.fasterxml.jackson.databind.JsonNode;
import com.nexus.notification.chat.domain.model.ChatItemType;
import java.time.Instant;
import java.util.UUID;

public record ConversationSharedItemResponse(
        ChatItemType itemType,
        UUID itemId,
        UUID variantId,
        JsonNode itemSnapshot,
        Instant firstSharedAt,
        Instant lastSharedAt,
        UUID sharedBy,
        UUID firstSharedBy,
        int shareCount
) {
}
