package com.nexus.notification.chat.infrastructure.persistence.repository;

import com.nexus.notification.chat.infrastructure.persistence.entity.ChatMessageJpaEntity;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface ChatMessageSpringDataRepository extends JpaRepository<ChatMessageJpaEntity, UUID> {

    Optional<ChatMessageJpaEntity> findByMessageIdAndConversationIdAndIsDeletedFalse(
            UUID messageId,
            UUID conversationId
    );

    Optional<ChatMessageJpaEntity> findByConversationIdAndSenderIdAndClientMessageId(
            UUID conversationId,
            UUID senderId,
            String clientMessageId
    );

    @Query(value = """
            SELECT m.*
            FROM notification_svc.chat_messages m
            WHERE m.conversation_id = :conversationId
              AND m.is_deleted = FALSE
            ORDER BY m.created_at DESC, m.message_id DESC
            LIMIT :limit
            """, nativeQuery = true)
    List<ChatMessageJpaEntity> findLatestActiveMessages(
            @Param("conversationId") UUID conversationId,
            @Param("limit") int limit
    );

    @Query(value = """
            SELECT m.*
            FROM notification_svc.chat_messages m
            WHERE m.conversation_id = :conversationId
              AND m.is_deleted = FALSE
              AND (m.created_at, m.message_id) < (:cursorCreatedAt, :cursorMessageId)
            ORDER BY m.created_at DESC, m.message_id DESC
            LIMIT :limit
            """, nativeQuery = true)
    List<ChatMessageJpaEntity> findActiveMessagesBeforeCursor(
            @Param("conversationId") UUID conversationId,
            @Param("cursorCreatedAt") Instant cursorCreatedAt,
            @Param("cursorMessageId") UUID cursorMessageId,
            @Param("limit") int limit
    );
}
