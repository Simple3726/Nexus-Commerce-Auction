package com.nexus.notification.chat.domain.model;

import com.nexus.common.exception.BusinessException;
import com.nexus.notification.chat.domain.exception.ChatErrorCode;
import java.time.Instant;
import java.util.Objects;
import java.util.UUID;
import lombok.Getter;

/**
 * Aggregate root representing a chat conversation across COMMERCE, AUCTION, or COMPLAINT channels.
 */
@Getter
public class Conversation {

    private final UUID conversationId;
    private final ChatChannelType channelType;
    private ChatConversationStatus status;
    private final UUID buyerId;
    private final UUID sellerId;
    private final UUID disputeId;
    private final String disputeCode;
    private final UUID orderId;
    private final String complaintItemTitle;
    private final String complaintReason;
    private String complaintStatus;
    private UUID lastMessageId;
    private String lastMessagePreview;
    private Instant lastMessageAt;
    private long lastMessageSeq;
    private final Instant createdAt;
    private Instant updatedAt;

    private Conversation(
            UUID conversationId,
            ChatChannelType channelType,
            ChatConversationStatus status,
            UUID buyerId,
            UUID sellerId,
            UUID disputeId,
            String disputeCode,
            UUID orderId,
            String complaintItemTitle,
            String complaintReason,
            String complaintStatus,
            UUID lastMessageId,
            String lastMessagePreview,
            Instant lastMessageAt,
            long lastMessageSeq,
            Instant createdAt,
            Instant updatedAt
    ) {
        this.conversationId = Objects.requireNonNull(conversationId, "conversationId must not be null");
        this.channelType = validateChannelType(channelType);
        this.status = status != null ? status : ChatConversationStatus.ACTIVE;
        this.buyerId = requireNonNullUser(buyerId, "buyerId");
        this.sellerId = requireNonNullUser(sellerId, "sellerId");
        if (this.buyerId.equals(this.sellerId)) {
            throw new BusinessException(ChatErrorCode.CHAT_SELF_CONVERSATION_NOT_ALLOWED);
        }
        if (this.channelType == ChatChannelType.COMPLAINT && (disputeCode == null || disputeCode.isBlank())) {
            throw new BusinessException(ChatErrorCode.CHAT_INVALID_DOMAIN_STATE, "disputeCode bắt buộc phải có đối với hội thoại COMPLAINT");
        }
        this.disputeId = disputeId;
        this.disputeCode = disputeCode != null && !disputeCode.isBlank() ? disputeCode.trim() : null;
        this.orderId = orderId;
        this.complaintItemTitle = truncate(complaintItemTitle, 255);
        this.complaintReason = truncate(complaintReason, 255);
        this.complaintStatus = truncate(complaintStatus, 30);
        this.lastMessageId = lastMessageId;
        this.lastMessagePreview = truncate(lastMessagePreview, 300);
        this.lastMessageAt = lastMessageAt;
        this.lastMessageSeq = Math.max(0L, lastMessageSeq);
        Instant created = createdAt != null ? createdAt : Instant.now();
        this.createdAt = created;
        this.updatedAt = updatedAt != null ? updatedAt : created;
    }

    public static Conversation openDirect(ChatChannelType channelType, UUID buyerId, UUID sellerId, Instant now) {
        if (channelType == null || !channelType.isDirectBuyerSellerChannel()) {
            throw new BusinessException(ChatErrorCode.CHAT_INVALID_DOMAIN_STATE, "Kênh trực tiếp chỉ chấp nhận COMMERCE hoặc AUCTION");
        }
        Instant ts = now != null ? now : Instant.now();
        return new Conversation(
                UUID.randomUUID(),
                channelType,
                ChatConversationStatus.ACTIVE,
                buyerId,
                sellerId,
                null,
                null,
                null,
                null,
                null,
                null,
                null,
                null,
                null,
                0L,
                ts,
                ts
        );
    }

    public static Conversation openComplaint(
            UUID buyerId,
            UUID sellerId,
            UUID disputeId,
            String disputeCode,
            UUID orderId,
            String complaintItemTitle,
            String complaintReason,
            String complaintStatus,
            Instant now
    ) {
        Instant ts = now != null ? now : Instant.now();
        return new Conversation(
                UUID.randomUUID(),
                ChatChannelType.COMPLAINT,
                ChatConversationStatus.ACTIVE,
                buyerId,
                sellerId,
                disputeId,
                disputeCode,
                orderId,
                complaintItemTitle,
                complaintReason,
                complaintStatus,
                null,
                null,
                null,
                0L,
                ts,
                ts
        );
    }

    public static Conversation reconstitute(
            UUID conversationId,
            ChatChannelType channelType,
            ChatConversationStatus status,
            UUID buyerId,
            UUID sellerId,
            UUID disputeId,
            String disputeCode,
            UUID orderId,
            String complaintItemTitle,
            String complaintReason,
            String complaintStatus,
            UUID lastMessageId,
            String lastMessagePreview,
            Instant lastMessageAt,
            Instant createdAt,
            Instant updatedAt
    ) {
        return reconstitute(
                conversationId,
                channelType,
                status,
                buyerId,
                sellerId,
                disputeId,
                disputeCode,
                orderId,
                complaintItemTitle,
                complaintReason,
                complaintStatus,
                lastMessageId,
                lastMessagePreview,
                lastMessageAt,
                0L,
                createdAt,
                updatedAt
        );
    }

    public static Conversation reconstitute(
            UUID conversationId,
            ChatChannelType channelType,
            ChatConversationStatus status,
            UUID buyerId,
            UUID sellerId,
            UUID disputeId,
            String disputeCode,
            UUID orderId,
            String complaintItemTitle,
            String complaintReason,
            String complaintStatus,
            UUID lastMessageId,
            String lastMessagePreview,
            Instant lastMessageAt,
            long lastMessageSeq,
            Instant createdAt,
            Instant updatedAt
    ) {
        return new Conversation(
                conversationId,
                channelType,
                status,
                buyerId,
                sellerId,
                disputeId,
                disputeCode,
                orderId,
                complaintItemTitle,
                complaintReason,
                complaintStatus,
                lastMessageId,
                lastMessagePreview,
                lastMessageAt,
                lastMessageSeq,
                createdAt,
                updatedAt
        );
    }

    public long allocateNextMessageSeq() {
        this.lastMessageSeq += 1L;
        return this.lastMessageSeq;
    }

    public void close(Instant now) {
        transitionStatus(ChatConversationStatus.CLOSED, now);
    }

    public void archive(Instant now) {
        transitionStatus(ChatConversationStatus.ARCHIVED, now);
    }

    public void recordLatestMessage(UUID messageId, String preview, Instant messageCreatedAt) {
        if (!this.status.allowsNewMessages()) {
            throw new BusinessException(ChatErrorCode.CHAT_CONVERSATION_CLOSED);
        }
        if (messageId == null || messageCreatedAt == null) {
            throw new BusinessException(ChatErrorCode.CHAT_INVALID_DOMAIN_STATE, "messageId và messageCreatedAt không được để trống");
        }
        if (this.lastMessageAt == null || !messageCreatedAt.isBefore(this.lastMessageAt)) {
            this.lastMessageId = messageId;
            this.lastMessagePreview = truncate(preview, 300);
            this.lastMessageAt = messageCreatedAt;
        }
        this.updatedAt = messageCreatedAt;
    }

    public boolean isParticipantIdentity(UUID userId) {
        return userId != null && (userId.equals(buyerId) || userId.equals(sellerId));
    }

    private void transitionStatus(ChatConversationStatus target, Instant now) {
        if (!this.status.canTransitionTo(target)) {
            throw new BusinessException(ChatErrorCode.CHAT_INVALID_DOMAIN_STATE,
                    "Không thể chuyển trạng thái hội thoại từ " + this.status + " sang " + target);
        }
        this.status = target;
        this.updatedAt = now != null ? now : Instant.now();
    }

    private static ChatChannelType validateChannelType(ChatChannelType channelType) {
        if (channelType == null) {
            throw new BusinessException(ChatErrorCode.CHAT_INVALID_DOMAIN_STATE, "channelType không được để trống");
        }
        return channelType;
    }

    private static UUID requireNonNullUser(UUID userId, String fieldName) {
        if (userId == null) {
            throw new BusinessException(ChatErrorCode.CHAT_INVALID_DOMAIN_STATE, fieldName + " không được để trống");
        }
        return userId;
    }

    private static String truncate(String value, int maxLen) {
        if (value == null) {
            return null;
        }
        String trimmed = value.trim();
        return trimmed.length() <= maxLen ? trimmed : trimmed.substring(0, maxLen);
    }
}
