package com.nexus.notification.chat.infrastructure.persistence.repository;

import com.nexus.notification.chat.infrastructure.persistence.entity.ChatConversationItemJpaEntity;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface ChatConversationItemSpringDataRepository
        extends JpaRepository<ChatConversationItemJpaEntity, UUID> {

    List<ChatConversationItemJpaEntity> findByConversationIdOrderByLastSharedAtDesc(UUID conversationId);

    List<ChatConversationItemJpaEntity> findByConversationIdOrderByLastSharedAtDescIdDesc(UUID conversationId);

    @Query(value = """
            INSERT INTO notification_svc.chat_conversation_items (
                id,
                conversation_id,
                item_type,
                item_id,
                variant_id,
                normalized_variant_id,
                item_title,
                item_snapshot,
                first_shared_at,
                last_shared_at,
                first_shared_by,
                last_shared_by,
                share_count
            ) VALUES (
                :id,
                :conversationId,
                :itemType,
                :itemId,
                CAST(:variantId AS uuid),
                :normalizedVariantId,
                :itemTitle,
                CAST(:itemSnapshot AS jsonb),
                :sharedAt,
                :sharedAt,
                :sharedBy,
                :sharedBy,
                1
            )
            ON CONFLICT (conversation_id, item_type, item_id, normalized_variant_id)
            DO UPDATE SET
                last_shared_at = GREATEST(chat_conversation_items.last_shared_at, EXCLUDED.last_shared_at),
                last_shared_by = EXCLUDED.last_shared_by,
                item_title     = EXCLUDED.item_title,
                item_snapshot  = EXCLUDED.item_snapshot,
                share_count    = chat_conversation_items.share_count + 1
            RETURNING *
            """, nativeQuery = true)
    ChatConversationItemJpaEntity upsertSharedItem(
            @Param("id") UUID id,
            @Param("conversationId") UUID conversationId,
            @Param("itemType") String itemType,
            @Param("itemId") UUID itemId,
            @Param("variantId") UUID variantId,
            @Param("normalizedVariantId") UUID normalizedVariantId,
            @Param("itemTitle") String itemTitle,
            @Param("itemSnapshot") String itemSnapshot,
            @Param("sharedAt") Instant sharedAt,
            @Param("sharedBy") UUID sharedBy
    );
}
