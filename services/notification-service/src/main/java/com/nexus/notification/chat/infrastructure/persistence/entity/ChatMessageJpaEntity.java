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
@Table(name = "chat_messages", schema = "notification_svc")
@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class ChatMessageJpaEntity {

    @Id
    @Column(name = "message_id", nullable = false, updatable = false)
    private UUID messageId;

    @Column(name = "conversation_id", nullable = false)
    private UUID conversationId;

    @Column(name = "sender_id", nullable = false)
    private UUID senderId;

    @Column(name = "sender_role", nullable = false, length = 20)
    private String senderRole;

    @Column(name = "message_type", nullable = false, length = 20)
    private String messageType;

    @Column(name = "content", columnDefinition = "TEXT")
    private String content;

    @Column(name = "client_message_id", nullable = false, length = 100)
    private String clientMessageId;

    @Column(name = "attached_item_type", length = 20)
    private String attachedItemType;

    @Column(name = "attached_item_id")
    private UUID attachedItemId;

    @Column(name = "attached_variant_id")
    private UUID attachedVariantId;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "attached_item_snapshot", columnDefinition = "jsonb")
    private String attachedItemSnapshot;

    @Column(name = "is_deleted", nullable = false)
    private boolean isDeleted;

    @Column(name = "seq", nullable = false)
    private long seq;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;
}
