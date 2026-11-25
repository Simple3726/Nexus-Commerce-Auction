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

@Entity
@Table(name = "chat_conversations", schema = "notification_svc")
@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class ChatConversationJpaEntity {

    @Id
    @Column(name = "conversation_id", nullable = false, updatable = false)
    private UUID conversationId;

    @Column(name = "channel_type", nullable = false, length = 20)
    private String channelType;

    @Column(name = "status", nullable = false, length = 20)
    private String status;

    @Column(name = "buyer_id", nullable = false)
    private UUID buyerId;

    @Column(name = "seller_id", nullable = false)
    private UUID sellerId;

    @Column(name = "dispute_id")
    private UUID disputeId;

    @Column(name = "dispute_code", length = 50)
    private String disputeCode;

    @Column(name = "order_id")
    private UUID orderId;

    @Column(name = "complaint_item_title", length = 255)
    private String complaintItemTitle;

    @Column(name = "complaint_reason", length = 255)
    private String complaintReason;

    @Column(name = "complaint_status", length = 30)
    private String complaintStatus;

    @Column(name = "last_message_id")
    private UUID lastMessageId;

    @Column(name = "last_message_preview", length = 300)
    private String lastMessagePreview;

    @Column(name = "last_message_at")
    private Instant lastMessageAt;

    @Column(name = "last_message_seq", nullable = false)
    private long lastMessageSeq;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;
}
