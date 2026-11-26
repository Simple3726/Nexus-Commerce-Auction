package com.nexus.notification.chat.application.service;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.nexus.notification.chat.application.dto.response.ChatAttachmentResponse;
import com.nexus.notification.chat.application.dto.response.ChatMessageResponse;
import com.nexus.notification.chat.domain.model.ChatChannelType;
import com.nexus.notification.chat.domain.model.ChatMessage;
import com.nexus.notification.chat.domain.model.ChatOutboxEventType;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * Shared serializer turning persisted {@link ChatMessage} snapshots into canonical
 * {@code CHAT_MESSAGE_CREATED} outbox JSON payloads across Phase E (API 4) and Phase H (API 7).
 */
final class ChatOutboxPayloadSerializer {

    private ChatOutboxPayloadSerializer() {
    }

    static ChatMessageResponse toMessageResponse(ChatMessage msg, ObjectMapper objectMapper) {
        List<ChatAttachmentResponse> attachmentDtos = msg.getAttachments().stream()
                .map(att -> new ChatAttachmentResponse(
                        att.getAttachmentId(),
                        att.getFileName(),
                        att.getFileUrl(),
                        att.getContentType(),
                        att.getFileSizeBytes(),
                        att.getSortOrder()
                ))
                .toList();

        JsonNode itemJson = null;
        if (msg.getAttachedItemSnapshot() != null && msg.getAttachedItemSnapshot().snapshotJson() != null) {
            try {
                itemJson = objectMapper.readTree(msg.getAttachedItemSnapshot().snapshotJson());
            } catch (JsonProcessingException ex) {
                throw new IllegalStateException("Corrupt attached_item_snapshot JSON on message " + msg.getMessageId(), ex);
            }
        }

        return new ChatMessageResponse(
                msg.getMessageId(),
                msg.getConversationId(),
                msg.getSenderId(),
                msg.getSenderRole(),
                msg.getMessageType(),
                msg.getContent(),
                msg.getClientMessageId(),
                attachmentDtos,
                itemJson,
                msg.getCreatedAt(),
                msg.getSeq()
        );
    }

    static String serializeMessageCreatedPayload(
            UUID eventId,
            ChatChannelType channelType,
            ChatMessageResponse msg,
            ObjectMapper objectMapper
    ) {
        Map<String, Object> payload = new LinkedHashMap<>();
        payload.put("eventId", eventId);
        payload.put("eventType", ChatOutboxEventType.CHAT_MESSAGE_CREATED.name());
        payload.put("conversationId", msg.conversationId());
        payload.put("channelType", channelType.name());
        payload.put("messageId", msg.messageId());
        payload.put("clientMessageId", msg.clientMessageId());
        payload.put("senderId", msg.senderId());
        payload.put("senderRole", msg.senderRole().name());
        payload.put("messageType", msg.messageType().name());
        payload.put("content", msg.content());
        payload.put("attachments", msg.attachments());
        payload.put("attachedItemSnapshot", msg.attachedItemSnapshot());
        payload.put("createdAt", msg.createdAt());
        payload.put("seq", msg.seq());
        try {
            return objectMapper.writeValueAsString(payload);
        } catch (JsonProcessingException ex) {
            throw new IllegalStateException("Failed to serialize CHAT_MESSAGE_CREATED outbox payload", ex);
        }
    }
}
