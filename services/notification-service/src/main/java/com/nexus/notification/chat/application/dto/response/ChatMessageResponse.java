package com.nexus.notification.chat.application.dto.response;

import com.fasterxml.jackson.databind.JsonNode;
import com.nexus.notification.chat.domain.model.ChatMessageType;
import com.nexus.notification.chat.domain.model.ChatSenderRole;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

public record ChatMessageResponse(
        UUID messageId,
        UUID conversationId,
        UUID senderId,
        ChatSenderRole senderRole,
        ChatMessageType messageType,
        String content,
        String clientMessageId,
        List<ChatAttachmentResponse> attachments,
        JsonNode attachedItemSnapshot,
        Instant createdAt,
        long seq
) {
    public ChatMessageResponse(
            UUID messageId,
            UUID conversationId,
            UUID senderId,
            ChatSenderRole senderRole,
            ChatMessageType messageType,
            String content,
            String clientMessageId,
            List<ChatAttachmentResponse> attachments,
            JsonNode attachedItemSnapshot,
            Instant createdAt
    ) {
        this(
                messageId,
                conversationId,
                senderId,
                senderRole,
                messageType,
                content,
                clientMessageId,
                attachments,
                attachedItemSnapshot,
                createdAt,
                0L
        );
    }
}
