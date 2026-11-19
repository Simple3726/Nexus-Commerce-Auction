package com.nexus.notification.chat.domain.model;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.nexus.common.exception.BusinessException;
import com.nexus.notification.chat.domain.exception.ChatErrorCode;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;

class ChatDomainModelTest {

    @Test
    void conversation_directAndComplaintInvariantsAndStatusTransitions() {
        UUID buyerId = UUID.randomUUID();
        UUID sellerId = UUID.randomUUID();
        Instant t0 = Instant.parse("2026-11-17T10:00:00Z");

        assertThatThrownBy(() -> Conversation.openDirect(ChatChannelType.COMMERCE, buyerId, buyerId, t0))
                .isInstanceOf(BusinessException.class)
                .extracting(ex -> ((BusinessException) ex).getErrorCode())
                .isEqualTo(ChatErrorCode.CHAT_SELF_CONVERSATION_NOT_ALLOWED);

        assertThatThrownBy(() -> Conversation.openDirect(ChatChannelType.COMPLAINT, buyerId, sellerId, t0))
                .isInstanceOf(BusinessException.class);

        assertThatThrownBy(() -> Conversation.openComplaint(
                buyerId, sellerId, UUID.randomUUID(), "  ", null, "Item", "Reason", "OPEN", t0))
                .isInstanceOf(BusinessException.class);

        Conversation direct = Conversation.openDirect(ChatChannelType.AUCTION, buyerId, sellerId, t0);
        assertThat(direct.getStatus()).isEqualTo(ChatConversationStatus.ACTIVE);
        assertThat(direct.isParticipantIdentity(buyerId)).isTrue();
        assertThat(direct.isParticipantIdentity(sellerId)).isTrue();
        assertThat(direct.isParticipantIdentity(UUID.randomUUID())).isFalse();

        UUID msgId = UUID.randomUUID();
        direct.recordLatestMessage(msgId, "Xin chao", t0.plusSeconds(10));
        assertThat(direct.getLastMessageId()).isEqualTo(msgId);
        assertThat(direct.getLastMessageAt()).isEqualTo(t0.plusSeconds(10));

        direct.close(t0.plusSeconds(20));
        assertThat(direct.getStatus()).isEqualTo(ChatConversationStatus.CLOSED);
        assertThatThrownBy(() -> direct.recordLatestMessage(UUID.randomUUID(), "After close", t0.plusSeconds(30)))
                .isInstanceOf(BusinessException.class)
                .extracting(ex -> ((BusinessException) ex).getErrorCode())
                .isEqualTo(ChatErrorCode.CHAT_CONVERSATION_CLOSED);

        direct.archive(t0.plusSeconds(40));
        assertThat(direct.getStatus()).isEqualTo(ChatConversationStatus.ARCHIVED);
    }

    @Test
    void participant_roleCompatibilityAndWatermarkInvariants() {
        UUID convId = UUID.randomUUID();
        UUID userId = UUID.randomUUID();
        Instant t0 = Instant.parse("2026-11-17T10:00:00Z");

        ConversationParticipant.validateSystemRoleCompatibility(ChatParticipantRole.ADMIN, "ADMIN");
        ConversationParticipant.validateSystemRoleCompatibility(ChatParticipantRole.MODERATOR, "ADMIN");
        assertThatThrownBy(() -> ConversationParticipant.validateSystemRoleCompatibility(ChatParticipantRole.MODERATOR, "BUYER"))
                .isInstanceOf(BusinessException.class)
                .extracting(ex -> ((BusinessException) ex).getErrorCode())
                .isEqualTo(ChatErrorCode.CHAT_PARTICIPANT_ROLE_INVALID);

        ConversationParticipant moderator = ConversationParticipant.create(
                convId, userId, ChatParticipantRole.MODERATOR, "Moderator Nexus", null, t0);
        assertThat(moderator.canViewComplaintHistoryBeforeJoin(ChatChannelType.COMPLAINT)).isTrue();
        assertThat(moderator.canViewComplaintHistoryBeforeJoin(ChatChannelType.COMMERCE)).isFalse();

        ConversationParticipant buyer = ConversationParticipant.create(
                convId, UUID.randomUUID(), ChatParticipantRole.BUYER, "Buyer", null, t0);
        assertThat(buyer.canViewComplaintHistoryBeforeJoin(ChatChannelType.COMPLAINT)).isFalse();

        buyer.incrementUnread(t0.plusSeconds(1));
        buyer.incrementUnread(t0.plusSeconds(2));
        assertThat(buyer.getUnreadCount()).isEqualTo(2);

        UUID m1 = UUID.randomUUID();
        UUID m2 = UUID.randomUUID();
        assertThat(buyer.advanceReadWatermark(t0.plusSeconds(5), m2, 0, t0.plusSeconds(6))).isTrue();
        assertThat(buyer.getLastReadAt()).isEqualTo(t0.plusSeconds(5));
        assertThat(buyer.getLastReadMessageId()).isEqualTo(m2);
        assertThat(buyer.getUnreadCount()).isZero();

        // Older late watermark must not roll back lastReadAt or lastReadMessageId
        assertThat(buyer.advanceReadWatermark(t0.plusSeconds(3), m1, 0, t0.plusSeconds(7))).isFalse();
        assertThat(buyer.getLastReadAt()).isEqualTo(t0.plusSeconds(5));
        assertThat(buyer.getLastReadMessageId()).isEqualTo(m2);
    }

    @Test
    void messageAndAttachment_validationRules() {
        UUID convId = UUID.randomUUID();
        UUID senderId = UUID.randomUUID();
        Instant now = Instant.parse("2026-11-17T10:00:00Z");

        assertThatThrownBy(() -> ChatMessage.createUserMessage(
                null, convId, senderId, ChatParticipantRole.BUYER, ChatMessageType.TEXT,
                "   ", "cli-1", null, List.of(), now))
                .isInstanceOf(BusinessException.class)
                .extracting(ex -> ((BusinessException) ex).getErrorCode())
                .isEqualTo(ChatErrorCode.CHAT_INVALID_MESSAGE_PAYLOAD);

        assertThatThrownBy(() -> ChatMessage.createUserMessage(
                null, convId, senderId, ChatParticipantRole.BUYER, ChatMessageType.SYSTEM,
                "spoof", "cli-2", null, List.of(), now))
                .isInstanceOf(BusinessException.class)
                .extracting(ex -> ((BusinessException) ex).getErrorCode())
                .isEqualTo(ChatErrorCode.CHAT_INVALID_MESSAGE_TYPE);

        String over4000 = "a".repeat(4001);
        assertThatThrownBy(() -> ChatMessage.createUserMessage(
                null, convId, senderId, ChatParticipantRole.BUYER, ChatMessageType.TEXT,
                over4000, "cli-3", null, List.of(), now))
                .isInstanceOf(BusinessException.class);

        UUID msgId = UUID.randomUUID();
        assertThatThrownBy(() -> ChatMessageAttachment.create(
                msgId, convId, "m1", "bad.pdf", "http://minio/bad.pdf", "application/pdf", 1024L, 0, now))
                .isInstanceOf(BusinessException.class)
                .extracting(ex -> ((BusinessException) ex).getErrorCode())
                .isEqualTo(ChatErrorCode.CHAT_INVALID_ATTACHMENT);

        assertThatThrownBy(() -> ChatMessageAttachment.create(
                msgId, convId, "m1", "big.jpg", "http://minio/big.jpg", "image/jpeg",
                ChatMessageAttachment.MAX_FILE_SIZE_BYTES + 1, 0, now))
                .isInstanceOf(BusinessException.class);

        ChatMessageAttachment validAtt = ChatMessageAttachment.create(
                msgId, convId, "m1", "photo.png", "http://minio/photo.png", "image/png", 2048L, 0, now);
        ChatMessage imgMessage = ChatMessage.createUserMessage(
                msgId, convId, senderId, ChatParticipantRole.BUYER, ChatMessageType.IMAGE,
                null, "cli-img-1", null, List.of(validAtt), now);
        assertThat(imgMessage.getAttachments()).hasSize(1);
        assertThat(imgMessage.getSenderRole()).isEqualTo(ChatSenderRole.BUYER);

        ChatMessage sysMsg = ChatMessage.createSystemMessage(convId, "Admin joined", "sys-1", now);
        assertThat(sysMsg.getSenderId()).isEqualTo(ChatMessage.SYSTEM_SENDER_ID);
        assertThat(sysMsg.getSenderRole()).isEqualTo(ChatSenderRole.SYSTEM);
    }

    @Test
    void conversationItem_nullableVariantNormalizationAndImmutableFirstSharedAt() {
        UUID convId = UUID.randomUUID();
        UUID user1 = UUID.randomUUID();
        UUID user2 = UUID.randomUUID();
        UUID productId = UUID.randomUUID();
        Instant t0 = Instant.parse("2026-11-17T10:00:00Z");

        AttachedItemSnapshot snap1 = new AttachedItemSnapshot(
                ChatItemType.PRODUCT, productId, null, "Iphone 15", "{\"itemType\":\"PRODUCT\"}");
        ConversationItem item = ConversationItem.create(convId, snap1, user1, t0);

        assertThat(item.getVariantId()).isNull();
        assertThat(item.getNormalizedVariantId()).isEqualTo(ConversationItem.ZERO_VARIANT_ID);
        assertThat(item.getFirstSharedAt()).isEqualTo(t0);
        assertThat(item.getShareCount()).isEqualTo(1);

        AttachedItemSnapshot snap2 = new AttachedItemSnapshot(
                ChatItemType.PRODUCT, productId, null, "Iphone 15 Pro", "{\"itemType\":\"PRODUCT\",\"updated\":true}");
        item.recordReshare(snap2, user2, t0.plusSeconds(300));

        assertThat(item.getFirstSharedAt()).isEqualTo(t0);
        assertThat(item.getFirstSharedBy()).isEqualTo(user1);
        assertThat(item.getLastSharedAt()).isEqualTo(t0.plusSeconds(300));
        assertThat(item.getLastSharedBy()).isEqualTo(user2);
        assertThat(item.getShareCount()).isEqualTo(2);
    }

    @Test
    void outboxEvent_leaseStateMachineTransitions() {
        UUID convId = UUID.randomUUID();
        UUID msgId = UUID.randomUUID();
        Instant t0 = Instant.parse("2026-11-17T10:00:00Z");

        ChatOutboxEvent event = ChatOutboxEvent.createPending(
                convId, msgId, ChatOutboxEventType.CHAT_MESSAGE_CREATED, "{\"event\":\"msg\"}", t0);
        assertThat(event.getStatus()).isEqualTo(ChatOutboxStatus.PENDING);

        // Cannot jump directly from PENDING to PUBLISHED without claiming
        assertThatThrownBy(() -> event.markPublished("worker-1", t0))
                .isInstanceOf(BusinessException.class)
                .extracting(ex -> ((BusinessException) ex).getErrorCode())
                .isEqualTo(ChatErrorCode.CHAT_INVALID_OUTBOX_TRANSITION);

        event.claim("worker-1", t0, Duration.ofSeconds(30));
        assertThat(event.getStatus()).isEqualTo(ChatOutboxStatus.PROCESSING);
        assertThat(event.getClaimOwner()).isEqualTo("worker-1");
        assertThat(event.getLeaseUntil()).isEqualTo(t0.plusSeconds(30));

        // Another worker cannot claim while lease is still active
        assertThat(event.isClaimableAt(t0.plusSeconds(10))).isFalse();
        assertThatThrownBy(() -> event.claim("worker-2", t0.plusSeconds(10), Duration.ofSeconds(30)))
                .isInstanceOf(BusinessException.class);

        // After lease expires (31s), worker-2 can reclaim
        assertThat(event.isClaimableAt(t0.plusSeconds(31))).isTrue();
        event.claim("worker-2", t0.plusSeconds(31), Duration.ofSeconds(30));
        assertThat(event.getClaimOwner()).isEqualTo("worker-2");

        // Wrong owner cannot mark published
        assertThatThrownBy(() -> event.markPublished("worker-1", t0.plusSeconds(32)))
                .isInstanceOf(BusinessException.class);

        // Failing increments retries until FAILED
        event.releaseForRetryOrFail("worker-2", "STOMP down", t0.plusSeconds(35));
        assertThat(event.getStatus()).isEqualTo(ChatOutboxStatus.PENDING);
        assertThat(event.getRetryCount()).isEqualTo(1);
        assertThat(event.getClaimOwner()).isNull();
        assertThat(event.getLeaseUntil()).isNull();

        Instant cursor = event.getNextRetryAt();
        for (int i = 2; i <= ChatOutboxEvent.MAX_RETRIES; i++) {
            event.claim("worker-2", cursor, Duration.ofSeconds(30));
            event.releaseForRetryOrFail("worker-2", "err-" + i, cursor);
            cursor = event.getNextRetryAt();
        }
        assertThat(event.getStatus()).isEqualTo(ChatOutboxStatus.FAILED);
        assertThat(event.getRetryCount()).isEqualTo(ChatOutboxEvent.MAX_RETRIES);
    }
}
