package com.nexus.notification.chat.domain.model;

import com.nexus.common.exception.BusinessException;
import com.nexus.notification.chat.domain.exception.ChatErrorCode;
import java.time.Instant;
import java.util.List;
import java.util.Objects;
import java.util.UUID;
import lombok.Getter;

/**
 * Domain entity representing an immutable chat message (with optional attachments or item snapshot).
 */
@Getter
public class ChatMessage {

    public static final int MAX_CONTENT_LENGTH = 4000;
    public static final int MAX_ATTACHMENTS_PER_MESSAGE = 6;
    public static final UUID SYSTEM_SENDER_ID = UUID.fromString("00000000-0000-0000-0000-000000000000");

    private final UUID messageId;
    private final UUID conversationId;
    private final UUID senderId;
    private final ChatSenderRole senderRole;
    private final ChatMessageType messageType;
    private final String content;
    private final String clientMessageId;
    private final AttachedItemSnapshot attachedItemSnapshot;
    private final List<ChatMessageAttachment> attachments;
    private boolean deleted;
    private final long seq;
    private final Instant createdAt;

    private ChatMessage(
            UUID messageId,
            UUID conversationId,
            UUID senderId,
            ChatSenderRole senderRole,
            ChatMessageType messageType,
            String content,
            String clientMessageId,
            AttachedItemSnapshot attachedItemSnapshot,
            List<ChatMessageAttachment> attachments,
            boolean deleted,
            long seq,
            Instant createdAt
    ) {
        this.messageId = Objects.requireNonNull(messageId, "messageId must not be null");
        if (conversationId == null || senderId == null || senderRole == null || messageType == null) {
            throw new BusinessException(ChatErrorCode.CHAT_INVALID_MESSAGE_PAYLOAD, "Thiếu thông tin định danh tin nhắn bắt buộc");
        }
        if (clientMessageId == null || clientMessageId.isBlank() || clientMessageId.trim().length() > 100) {
            throw new BusinessException(ChatErrorCode.CHAT_INVALID_MESSAGE_PAYLOAD, "clientMessageId không hợp lệ");
        }
        List<ChatMessageAttachment> safeAttachments = attachments == null ? List.of() : List.copyOf(attachments);
        if (safeAttachments.size() > MAX_ATTACHMENTS_PER_MESSAGE) {
            throw new BusinessException(ChatErrorCode.CHAT_INVALID_ATTACHMENT,
                    "Mỗi tin nhắn chỉ được đính kèm tối đa 6 ảnh");
        }
        for (ChatMessageAttachment attachment : safeAttachments) {
            if (!this.messageId.equals(attachment.getMessageId()) || !conversationId.equals(attachment.getConversationId())) {
                throw new BusinessException(ChatErrorCode.CHAT_INVALID_ATTACHMENT,
                        "Tệp đính kèm không khớp với messageId hoặc conversationId");
            }
        }

        String normalizedContent = content != null ? content.trim() : null;
        if (normalizedContent != null && normalizedContent.length() > MAX_CONTENT_LENGTH) {
            throw new BusinessException(ChatErrorCode.CHAT_INVALID_MESSAGE_PAYLOAD,
                    "Nội dung tin nhắn không được vượt quá 4000 ký tự");
        }

        validateTypeRules(senderRole, messageType, normalizedContent, safeAttachments, attachedItemSnapshot);

        this.conversationId = conversationId;
        this.senderId = senderId;
        this.senderRole = senderRole;
        this.messageType = messageType;
        this.content = normalizedContent;
        this.clientMessageId = clientMessageId.trim();
        this.attachedItemSnapshot = attachedItemSnapshot;
        this.attachments = safeAttachments;
        this.deleted = deleted;
        this.seq = Math.max(0L, seq);
        this.createdAt = createdAt != null ? createdAt : Instant.now();
    }

    public static ChatMessage createUserMessage(
            UUID messageId,
            UUID conversationId,
            UUID senderId,
            ChatParticipantRole senderParticipantRole,
            ChatMessageType messageType,
            String content,
            String clientMessageId,
            AttachedItemSnapshot attachedItemSnapshot,
            List<ChatMessageAttachment> attachments,
            Instant now
    ) {
        return createUserMessage(
                messageId,
                conversationId,
                senderId,
                senderParticipantRole,
                messageType,
                content,
                clientMessageId,
                attachedItemSnapshot,
                attachments,
                0L,
                now
        );
    }

    public static ChatMessage createUserMessage(
            UUID messageId,
            UUID conversationId,
            UUID senderId,
            ChatParticipantRole senderParticipantRole,
            ChatMessageType messageType,
            String content,
            String clientMessageId,
            AttachedItemSnapshot attachedItemSnapshot,
            List<ChatMessageAttachment> attachments,
            long seq,
            Instant now
    ) {
        if (messageType == null || !messageType.isUserGenerated()) {
            throw new BusinessException(ChatErrorCode.CHAT_INVALID_MESSAGE_TYPE,
                    "Người dùng không thể gửi tin nhắn loại SYSTEM");
        }
        if (senderParticipantRole == null) {
            throw new BusinessException(ChatErrorCode.CHAT_PARTICIPANT_ROLE_INVALID);
        }
        UUID actualMessageId = messageId != null ? messageId : UUID.randomUUID();
        return new ChatMessage(
                actualMessageId,
                conversationId,
                senderId,
                senderParticipantRole.toSenderRole(),
                messageType,
                content,
                clientMessageId,
                attachedItemSnapshot,
                attachments,
                false,
                seq,
                now
        );
    }

    public static ChatMessage createSystemMessage(
            UUID conversationId,
            String content,
            String clientMessageId,
            Instant now
    ) {
        return createSystemMessage(conversationId, content, clientMessageId, 0L, now);
    }

    public static ChatMessage createSystemMessage(
            UUID conversationId,
            String content,
            String clientMessageId,
            long seq,
            Instant now
    ) {
        return new ChatMessage(
                UUID.randomUUID(),
                conversationId,
                SYSTEM_SENDER_ID,
                ChatSenderRole.SYSTEM,
                ChatMessageType.SYSTEM,
                content,
                clientMessageId,
                null,
                List.of(),
                false,
                seq,
                now
        );
    }

    public static ChatMessage reconstitute(
            UUID messageId,
            UUID conversationId,
            UUID senderId,
            ChatSenderRole senderRole,
            ChatMessageType messageType,
            String content,
            String clientMessageId,
            AttachedItemSnapshot attachedItemSnapshot,
            List<ChatMessageAttachment> attachments,
            boolean deleted,
            Instant createdAt
    ) {
        return reconstitute(
                messageId,
                conversationId,
                senderId,
                senderRole,
                messageType,
                content,
                clientMessageId,
                attachedItemSnapshot,
                attachments,
                deleted,
                0L,
                createdAt
        );
    }

    public static ChatMessage reconstitute(
            UUID messageId,
            UUID conversationId,
            UUID senderId,
            ChatSenderRole senderRole,
            ChatMessageType messageType,
            String content,
            String clientMessageId,
            AttachedItemSnapshot attachedItemSnapshot,
            List<ChatMessageAttachment> attachments,
            boolean deleted,
            long seq,
            Instant createdAt
    ) {
        return new ChatMessage(
                messageId,
                conversationId,
                senderId,
                senderRole,
                messageType,
                content,
                clientMessageId,
                attachedItemSnapshot,
                attachments,
                deleted,
                seq,
                createdAt
        );
    }

    public void markDeleted() {
        this.deleted = true;
    }

    private static void validateTypeRules(
            ChatSenderRole senderRole,
            ChatMessageType messageType,
            String content,
            List<ChatMessageAttachment> attachments,
            AttachedItemSnapshot attachedItemSnapshot
    ) {
        switch (messageType) {
            case TEXT -> {
                if (senderRole == ChatSenderRole.SYSTEM) {
                    throw new BusinessException(ChatErrorCode.CHAT_INVALID_MESSAGE_TYPE);
                }
                if (content == null || content.isEmpty()) {
                    throw new BusinessException(ChatErrorCode.CHAT_INVALID_MESSAGE_PAYLOAD,
                            "Tin nhắn TEXT bắt buộc phải có nội dung");
                }
            }
            case IMAGE -> {
                if (senderRole == ChatSenderRole.SYSTEM) {
                    throw new BusinessException(ChatErrorCode.CHAT_INVALID_MESSAGE_TYPE);
                }
                if (attachments.isEmpty()) {
                    throw new BusinessException(ChatErrorCode.CHAT_INVALID_MESSAGE_PAYLOAD,
                            "Tin nhắn IMAGE bắt buộc phải có ít nhất 1 tệp ảnh");
                }
            }
            case ITEM_SHARE -> {
                if (senderRole == ChatSenderRole.SYSTEM) {
                    throw new BusinessException(ChatErrorCode.CHAT_INVALID_MESSAGE_TYPE);
                }
                if (attachedItemSnapshot == null) {
                    throw new BusinessException(ChatErrorCode.CHAT_INVALID_MESSAGE_PAYLOAD,
                            "Tin nhắn ITEM_SHARE bắt buộc phải có attachedItemSnapshot");
                }
            }
            case SYSTEM -> {
                if (senderRole != ChatSenderRole.SYSTEM) {
                    throw new BusinessException(ChatErrorCode.CHAT_INVALID_MESSAGE_TYPE,
                            "Chỉ hệ thống mới được phát tin nhắn SYSTEM");
                }
                if (content == null || content.isEmpty()) {
                    throw new BusinessException(ChatErrorCode.CHAT_INVALID_MESSAGE_PAYLOAD,
                            "Tin nhắn SYSTEM bắt buộc phải có nội dung");
                }
            }
        }
    }
}
