package com.nexus.notification.chat.application.dto.event;

import com.fasterxml.jackson.databind.JsonNode;
import com.nexus.notification.chat.domain.model.ChatChannelType;
import com.nexus.notification.chat.domain.model.ChatMessageType;
import com.nexus.notification.chat.domain.model.ChatSenderRole;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

/**
 * STOMP payload pushed to /user/queue/chat.messages for CHAT_MESSAGE_CREATED events.
 * Omits private S3 object keys (mediaId), HMAC tokens, and storage credentials;
 * clients fetch private images through authenticated backend download URLs.
 */
public record ChatMessageWsEvent(
        UUID eventId,
        String eventType,
        UUID conversationId,
        ChatChannelType channelType,
        UUID messageId,
        String clientMessageId,
        UUID senderId,
        ChatSenderRole senderRole,
        ChatMessageType messageType,
        String content,
        List<ChatAttachmentWsDto> attachments,
        JsonNode attachedItemSnapshot,
        Instant createdAt
) {
    public ChatMessageWsEvent {
        attachments = attachments != null ? List.copyOf(attachments) : List.of();
    }

    public record ChatAttachmentWsDto(
            UUID attachmentId,
            String fileName,
            String fileUrl,
            String contentType,
            long fileSizeBytes,
            int sortOrder
    ) {
    }
}
