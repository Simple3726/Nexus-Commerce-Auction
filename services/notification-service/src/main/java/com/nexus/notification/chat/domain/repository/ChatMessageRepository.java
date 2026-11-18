package com.nexus.notification.chat.domain.repository;

import com.nexus.notification.chat.domain.model.ChatMessage;
import com.nexus.notification.chat.domain.model.ChatMessageAttachment;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

/**
 * Domain repository port for {@link ChatMessage} and its attachments.
 */
public interface ChatMessageRepository {

    ChatMessage save(ChatMessage message);

    Optional<ChatMessage> findById(UUID messageId);

    Optional<ChatMessage> findActiveByMessageIdAndConversationId(UUID messageId, UUID conversationId);

    Optional<ChatMessage> findLatestActiveMessage(UUID conversationId);

    Optional<ChatMessage> findByIdempotencyKey(UUID conversationId, UUID senderId, String clientMessageId);

    List<ChatMessage> findHistoryBeforeCursor(UUID conversationId, Instant cursorCreatedAt, UUID cursorMessageId, int limit);

    Optional<ChatMessageAttachment> findActiveAttachment(UUID conversationId, UUID attachmentId);

    boolean existsAttachmentByMediaId(String mediaId);
}
