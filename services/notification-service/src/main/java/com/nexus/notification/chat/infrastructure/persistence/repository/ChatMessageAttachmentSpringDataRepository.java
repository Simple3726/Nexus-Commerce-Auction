package com.nexus.notification.chat.infrastructure.persistence.repository;

import com.nexus.notification.chat.infrastructure.persistence.entity.ChatMessageAttachmentJpaEntity;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface ChatMessageAttachmentSpringDataRepository
        extends JpaRepository<ChatMessageAttachmentJpaEntity, UUID> {

    List<ChatMessageAttachmentJpaEntity> findByMessageIdOrderBySortOrderAsc(UUID messageId);

    List<ChatMessageAttachmentJpaEntity> findByMessageIdInOrderByMessageIdAscSortOrderAsc(Collection<UUID> messageIds);

    boolean existsByMediaId(String mediaId);

    @Query(value = """
            SELECT a.*
            FROM notification_svc.chat_message_attachments a
            INNER JOIN notification_svc.chat_messages m
                ON m.message_id = a.message_id
            WHERE a.attachment_id = :attachmentId
              AND a.conversation_id = :conversationId
              AND m.is_deleted = FALSE
            """, nativeQuery = true)
    Optional<ChatMessageAttachmentJpaEntity> findActiveAttachment(
            @Param("conversationId") UUID conversationId,
            @Param("attachmentId") UUID attachmentId
    );
}
