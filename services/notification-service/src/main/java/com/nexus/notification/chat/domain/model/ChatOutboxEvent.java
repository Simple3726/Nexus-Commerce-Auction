package com.nexus.notification.chat.domain.model;

import com.nexus.common.exception.BusinessException;
import com.nexus.notification.chat.domain.exception.ChatErrorCode;
import java.time.Duration;
import java.time.Instant;
import java.util.Objects;
import java.util.UUID;
import lombok.Getter;

/**
 * Domain model enforcing the crash-consistent lease state machine for chat outbox events:
 * PENDING -> PROCESSING (lease) -> PUBLISHED / PENDING (retry backoff) / FAILED.
 */
@Getter
public class ChatOutboxEvent {

    public static final int MAX_RETRIES = 10;
    public static final Duration DEFAULT_LEASE_DURATION = Duration.ofSeconds(30);

    private final UUID eventId;
    private final UUID conversationId;
    private final UUID messageId;
    private final ChatOutboxEventType eventType;
    private final String payloadJson;
    private ChatOutboxStatus status;
    private String claimOwner;
    private Instant leaseUntil;
    private int retryCount;
    private Instant nextRetryAt;
    private String lastError;
    private final Instant createdAt;
    private Instant publishedAt;

    private ChatOutboxEvent(
            UUID eventId,
            UUID conversationId,
            UUID messageId,
            ChatOutboxEventType eventType,
            String payloadJson,
            ChatOutboxStatus status,
            String claimOwner,
            Instant leaseUntil,
            int retryCount,
            Instant nextRetryAt,
            String lastError,
            Instant createdAt,
            Instant publishedAt
    ) {
        this.eventId = Objects.requireNonNull(eventId, "eventId must not be null");
        if (conversationId == null || eventType == null) {
            throw new BusinessException(ChatErrorCode.CHAT_INVALID_DOMAIN_STATE, "conversationId và eventType không được để trống");
        }
        if (payloadJson == null || payloadJson.isBlank()) {
            throw new BusinessException(ChatErrorCode.CHAT_INVALID_DOMAIN_STATE, "payloadJson không được để trống");
        }
        if (retryCount < 0) {
            throw new BusinessException(ChatErrorCode.CHAT_INVALID_DOMAIN_STATE, "retryCount không thể âm");
        }
        this.conversationId = conversationId;
        this.messageId = messageId;
        this.eventType = eventType;
        this.payloadJson = payloadJson;
        this.status = status != null ? status : ChatOutboxStatus.PENDING;
        this.claimOwner = claimOwner;
        this.leaseUntil = leaseUntil;
        this.retryCount = retryCount;
        Instant created = createdAt != null ? createdAt : Instant.now();
        this.createdAt = created;
        this.nextRetryAt = nextRetryAt != null ? nextRetryAt : created;
        this.lastError = lastError;
        this.publishedAt = publishedAt;
    }

    public static ChatOutboxEvent createPending(
            UUID conversationId,
            UUID messageId,
            ChatOutboxEventType eventType,
            String payloadJson,
            Instant now
    ) {
        Instant ts = now != null ? now : Instant.now();
        return new ChatOutboxEvent(
                UUID.randomUUID(),
                conversationId,
                messageId,
                eventType,
                payloadJson,
                ChatOutboxStatus.PENDING,
                null,
                null,
                0,
                ts,
                null,
                ts,
                null
        );
    }

    public static ChatOutboxEvent reconstitute(
            UUID eventId,
            UUID conversationId,
            UUID messageId,
            ChatOutboxEventType eventType,
            String payloadJson,
            ChatOutboxStatus status,
            String claimOwner,
            Instant leaseUntil,
            int retryCount,
            Instant nextRetryAt,
            String lastError,
            Instant createdAt,
            Instant publishedAt
    ) {
        return new ChatOutboxEvent(
                eventId,
                conversationId,
                messageId,
                eventType,
                payloadJson,
                status,
                claimOwner,
                leaseUntil,
                retryCount,
                nextRetryAt,
                lastError,
                createdAt,
                publishedAt
        );
    }

    public boolean isClaimableAt(Instant now) {
        if (this.status == ChatOutboxStatus.PENDING) {
            return !this.nextRetryAt.isAfter(now);
        }
        if (this.status == ChatOutboxStatus.PROCESSING) {
            return this.leaseUntil != null && this.leaseUntil.isBefore(now);
        }
        return false;
    }

    public void claim(String owner, Instant now, Duration leaseDuration) {
        if (owner == null || owner.isBlank()) {
            throw new BusinessException(ChatErrorCode.CHAT_INVALID_OUTBOX_TRANSITION, "claimOwner không được để trống");
        }
        Instant ts = now != null ? now : Instant.now();
        if (!this.status.canTransitionTo(ChatOutboxStatus.PROCESSING) || !isClaimableAt(ts)) {
            throw new BusinessException(ChatErrorCode.CHAT_INVALID_OUTBOX_TRANSITION,
                    "Không thể claim outbox event ở trạng thái " + this.status);
        }
        Duration lease = leaseDuration != null ? leaseDuration : DEFAULT_LEASE_DURATION;
        this.status = ChatOutboxStatus.PROCESSING;
        this.claimOwner = owner.trim();
        this.leaseUntil = ts.plus(lease);
    }

    public void markPublished(String expectedOwner, Instant now) {
        if (this.status != ChatOutboxStatus.PROCESSING || !Objects.equals(this.claimOwner, expectedOwner)) {
            throw new BusinessException(ChatErrorCode.CHAT_INVALID_OUTBOX_TRANSITION,
                    "Chỉ có worker đang giữ lease hợp lệ mới được đánh dấu PUBLISHED");
        }
        this.status = ChatOutboxStatus.PUBLISHED;
        this.publishedAt = now != null ? now : Instant.now();
        this.leaseUntil = null;
    }

    public void releaseForRetryOrFail(String expectedOwner, String errorMessage, Instant now) {
        if (this.status != ChatOutboxStatus.PROCESSING || !Objects.equals(this.claimOwner, expectedOwner)) {
            throw new BusinessException(ChatErrorCode.CHAT_INVALID_OUTBOX_TRANSITION,
                    "Chỉ có worker đang giữ lease hợp lệ mới được giải phóng lease");
        }
        Instant ts = now != null ? now : Instant.now();
        this.retryCount++;
        long backoffSeconds = 1L << Math.min(this.retryCount, 6);
        this.nextRetryAt = ts.plusSeconds(backoffSeconds);
        this.leaseUntil = null;
        this.claimOwner = null;
        this.lastError = errorMessage;
        this.status = this.retryCount >= MAX_RETRIES ? ChatOutboxStatus.FAILED : ChatOutboxStatus.PENDING;
    }
}
