package com.nexus.notification.chat.infrastructure.persistence.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.UUID;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

@Entity
@Table(name = "chat_conversation_items", schema = "notification_svc")
@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class ChatConversationItemJpaEntity {

    @Id
    @Column(name = "id", nullable = false, updatable = false)
    private UUID id;

    @Column(name = "conversation_id", nullable = false)
    private UUID conversationId;

    @Column(name = "item_type", nullable = false, length = 20)
    private String itemType;

    @Column(name = "item_id", nullable = false)
    private UUID itemId;

    @Column(name = "variant_id")
    private UUID variantId;

    @Column(name = "normalized_variant_id", nullable = false)
    private UUID normalizedVariantId;

    @Column(name = "item_title", nullable = false, length = 255)
    private String itemTitle;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "item_snapshot", nullable = false, columnDefinition = "jsonb")
    private String itemSnapshot;

    @Column(name = "first_shared_at", nullable = false, updatable = false)
    private Instant firstSharedAt;

    @Column(name = "last_shared_at", nullable = false)
    private Instant lastSharedAt;

    @Column(name = "first_shared_by", nullable = false, updatable = false)
    private UUID firstSharedBy;

    @Column(name = "last_shared_by", nullable = false)
    private UUID lastSharedBy;

    @Column(name = "share_count", nullable = false)
    private int shareCount;
}
