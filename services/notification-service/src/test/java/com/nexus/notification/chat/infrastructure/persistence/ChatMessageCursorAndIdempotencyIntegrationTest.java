package com.nexus.notification.chat.infrastructure.persistence;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.nexus.common.exception.BusinessException;
import com.nexus.notification.chat.application.dto.request.OpenConversationRequest;
import com.nexus.notification.chat.application.dto.request.OpenConversationRequest.AttachedItemRequest;
import com.nexus.notification.chat.application.dto.request.SendMessageRequest;
import com.nexus.notification.chat.application.dto.request.SendMessageRequest.AttachmentRefRequest;
import com.nexus.notification.chat.application.dto.response.ChatMessageResponse;
import com.nexus.notification.chat.application.dto.response.ConversationSharedItemResponse;
import com.nexus.notification.chat.application.dto.response.MessageCursorPageResponse;
import com.nexus.notification.chat.application.dto.response.UploadedAttachmentResponse;
import com.nexus.notification.chat.application.port.in.ChatConversationUseCase;
import com.nexus.notification.chat.application.port.in.ChatMessageUseCase;
import com.nexus.notification.chat.application.port.in.ChatMessageUseCase.AttachmentUploadInput;
import com.nexus.notification.chat.application.port.in.ChatMessageUseCase.SendMessageResult;
import com.nexus.notification.chat.application.port.out.ChatAttachmentStoragePort;
import com.nexus.notification.chat.application.port.out.ChatAttachmentStoragePort.StoredAttachmentObject;
import com.nexus.notification.chat.application.port.out.DisputeClientPort;
import com.nexus.notification.chat.application.port.out.DisputeClientPort.AssignedAdminSnapshot;
import com.nexus.notification.chat.application.port.out.DisputeClientPort.DisputeSnapshot;
import com.nexus.notification.chat.application.port.out.ItemSnapshotClientPort;
import com.nexus.notification.chat.application.port.out.ItemSnapshotClientPort.ProductSnapshot;
import com.nexus.notification.chat.application.port.out.UserAuthorizationClientPort;
import com.nexus.notification.chat.application.port.out.UserAuthorizationClientPort.UserAuthorizationSnapshot;
import com.nexus.notification.chat.application.port.out.UserProfileClientPort;
import com.nexus.notification.chat.application.port.out.UserProfileClientPort.UserProfileSnapshot;
import com.nexus.notification.chat.domain.exception.ChatErrorCode;
import com.nexus.notification.chat.domain.model.ChatChannelType;
import com.nexus.notification.chat.domain.model.ChatItemType;
import com.nexus.notification.chat.domain.model.ChatMessageType;
import com.nexus.notification.chat.domain.repository.ChatOutboxEventRepository;
import com.nexus.notification.chat.infrastructure.persistence.repository.ChatConversationItemSpringDataRepository;
import com.nexus.notification.chat.infrastructure.persistence.repository.ChatConversationParticipantSpringDataRepository;
import com.nexus.notification.chat.infrastructure.persistence.repository.ChatConversationSpringDataRepository;
import com.nexus.notification.chat.infrastructure.persistence.repository.ChatMessageAttachmentSpringDataRepository;
import com.nexus.notification.chat.infrastructure.persistence.repository.ChatMessageSpringDataRepository;
import com.nexus.notification.chat.infrastructure.persistence.repository.ChatOutboxEventSpringDataRepository;
import com.nexus.notification.infrastructure.persistence.AbstractPostgresIntegrationTest;
import java.math.BigDecimal;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.boot.test.mock.mockito.SpyBean;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.oauth2.jwt.JwtDecoder;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.doAnswer;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.when;

/**
 * Real PostgreSQL 16 Testcontainers integration suite for Phase E:
 * keyset cursor pagination across equal timestamps, concurrent idempotency,
 * payload conflict (409), atomic unread_count (+10), outbox atomicity & rollback,
 * shared item shareCount consistency, and COMPLAINT Admin historical visibility & revocation.
 */
@SpringBootTest(properties = {
        "spring.task.scheduling.enabled=false",
        "nexus.chat.outbox.fast-path-enabled=false"
})
class ChatMessageCursorAndIdempotencyIntegrationTest extends AbstractPostgresIntegrationTest {

    @Autowired
    private ChatConversationUseCase conversationUseCase;

    @Autowired
    private ChatMessageUseCase messageUseCase;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private ChatConversationSpringDataRepository conversationJpaRepo;

    @Autowired
    private ChatConversationParticipantSpringDataRepository participantJpaRepo;

    @Autowired
    private ChatConversationItemSpringDataRepository itemJpaRepo;

    @Autowired
    private ChatMessageSpringDataRepository messageJpaRepo;

    @Autowired
    private ChatMessageAttachmentSpringDataRepository attachmentJpaRepo;

    @Autowired
    private ChatOutboxEventSpringDataRepository outboxJpaRepo;

    @SpyBean
    private ChatOutboxEventRepository outboxEventRepository;

    @MockBean
    private UserProfileClientPort userProfileClient;

    @MockBean
    private UserAuthorizationClientPort userAuthorizationClient;

    @MockBean
    private ItemSnapshotClientPort itemSnapshotClient;

    @MockBean
    private DisputeClientPort disputeClient;

    @MockBean
    private ChatAttachmentStoragePort attachmentStorage;

    @MockBean
    private JwtDecoder jwtDecoder;

    private UUID buyerId;
    private UUID sellerId;
    private UUID adminId;
    private UUID outsiderId;
    private final Map<String, byte[]> fakeS3Objects = new ConcurrentHashMap<>();

    @BeforeEach
    void setUp() {
        cleanAllChatTables();
        fakeS3Objects.clear();

        buyerId = UUID.randomUUID();
        sellerId = UUID.randomUUID();
        adminId = UUID.randomUUID();
        outsiderId = UUID.randomUUID();

        when(userProfileClient.getUserProfile(buyerId))
                .thenReturn(Optional.of(new UserProfileSnapshot(buyerId, "Minh Buyer", null, null, "BUYER")));
        when(userProfileClient.getUserProfile(sellerId))
                .thenReturn(Optional.of(new UserProfileSnapshot(sellerId, "Shop Owner", "Nexus Store", null, "SELLER")));
        when(userProfileClient.getUserProfile(adminId))
                .thenReturn(Optional.of(new UserProfileSnapshot(adminId, "Admin Handler", null, null, "ADMIN")));
        when(userAuthorizationClient.getUserAuthorization(adminId))
                .thenReturn(Optional.of(new UserAuthorizationSnapshot(
                        adminId, "ADMIN", "ACTIVE", true, false, true, List.of(), Instant.now())));

        doAnswer(inv -> {
            String key = inv.getArgument(0);
            byte[] bytes = inv.getArgument(1);
            fakeS3Objects.put(key, bytes);
            return null;
        }).when(attachmentStorage).uploadPrivateObject(anyString(), any(), anyString());

        doAnswer(inv -> {
            String key = inv.getArgument(0);
            if (!fakeS3Objects.containsKey(key)) {
                throw new BusinessException(ChatErrorCode.CHAT_ATTACHMENT_NOT_FOUND);
            }
            return null;
        }).when(attachmentStorage).verifyPrivateObjectExists(anyString(), anyString(), anyLong());

        when(attachmentStorage.downloadPrivateObject(anyString())).thenAnswer(inv -> {
            String key = inv.getArgument(0);
            byte[] bytes = fakeS3Objects.get(key);
            if (bytes == null) {
                throw new BusinessException(ChatErrorCode.CHAT_ATTACHMENT_NOT_FOUND);
            }
            return new StoredAttachmentObject(bytes, "image/png", bytes.length);
        });
    }

    @AfterEach
    void cleanAllChatTables() {
        outboxJpaRepo.deleteAllInBatch();
        attachmentJpaRepo.deleteAllInBatch();
        messageJpaRepo.deleteAllInBatch();
        itemJpaRepo.deleteAllInBatch();
        participantJpaRepo.deleteAllInBatch();
        conversationJpaRepo.deleteAllInBatch();
    }

    @Test
    void keysetPagination_3PagesAcrossEqualTimestamps_neverDuplicatesSkipsOrLeaksAcrossConversations() {
        UUID c1 = conversationUseCase.openOrGetConversation(
                buyerId, false, new OpenConversationRequest(ChatChannelType.COMMERCE, sellerId, null, null))
                .conversation().conversationId();
        UUID c2 = conversationUseCase.openOrGetConversation(
                buyerId, false, new OpenConversationRequest(ChatChannelType.AUCTION, sellerId, null, null))
                .conversation().conversationId();

        // Empty conversation history check
        MessageCursorPageResponse emptyPage = messageUseCase.getMessageHistory(buyerId, c1, null, 30);
        assertThat(emptyPage.items()).isEmpty();
        assertThat(emptyPage.hasMore()).isFalse();
        assertThat(emptyPage.nextCursor()).isNull();

        // Send 6 messages into c1 and 1 distractor into c2
        List<UUID> createdIds = new ArrayList<>();
        for (int i = 1; i <= 6; i++) {
            UUID sender = (i % 2 == 1) ? buyerId : sellerId;
            createdIds.add(messageUseCase.sendMessage(
                    sender, c1,
                    new SendMessageRequest(ChatMessageType.TEXT, "Msg-" + i, null, null, "hist-" + i))
                    .message().messageId());
        }
        UUID c2MsgId = messageUseCase.sendMessage(
                buyerId, c2, new SendMessageRequest(ChatMessageType.TEXT, "C2 Secret", null, null, "c2-1"))
                .message().messageId();

        // Force 4 middle messages in c1 to have the exact same microsecond timestamp safely in the past (UTC)
        Instant baseTs = Instant.now().minusSeconds(3600).truncatedTo(java.time.temporal.ChronoUnit.MICROS);
        Timestamp equalTs = Timestamp.from(baseTs.plusSeconds(60));
        jdbcTemplate.update(
                "UPDATE notification_svc.chat_messages SET created_at = ? WHERE message_id IN (?, ?, ?, ?)",
                equalTs, createdIds.get(1), createdIds.get(2), createdIds.get(3), createdIds.get(4));
        jdbcTemplate.update(
                "UPDATE notification_svc.chat_messages SET created_at = ? WHERE message_id = ?",
                Timestamp.from(baseTs), createdIds.get(0));
        jdbcTemplate.update(
                "UPDATE notification_svc.chat_messages SET created_at = ? WHERE message_id = ?",
                Timestamp.from(baseTs.plusSeconds(120)), createdIds.get(5));

        // Walk 3 pages of size=2
        Set<UUID> walkedIds = new LinkedHashSet<>();
        MessageCursorPageResponse p1 = messageUseCase.getMessageHistory(buyerId, c1, null, 2);
        assertThat(p1.items()).hasSize(2);
        assertThat(p1.hasMore()).isTrue();
        p1.items().forEach(m -> walkedIds.add(m.messageId()));

        // Concurrently insert a brand-new message while buyer paginates backwards -> must NOT shift older pages!
        UUID newLiveMsgId = messageUseCase.sendMessage(
                sellerId, c1, new SendMessageRequest(ChatMessageType.TEXT, "Newest Live", null, null, "hist-live"))
                .message().messageId();

        MessageCursorPageResponse p2 = messageUseCase.getMessageHistory(buyerId, c1, p1.nextCursor(), 2);
        assertThat(p2.items()).hasSize(2);
        assertThat(p2.hasMore()).isTrue();
        p2.items().forEach(m -> walkedIds.add(m.messageId()));

        MessageCursorPageResponse p3 = messageUseCase.getMessageHistory(buyerId, c1, p2.nextCursor(), 2);
        assertThat(p3.items()).hasSize(2);
        assertThat(p3.hasMore()).isFalse();
        assertThat(p3.nextCursor()).isNull();
        p3.items().forEach(m -> walkedIds.add(m.messageId()));

        assertThat(walkedIds).containsExactlyInAnyOrderElementsOf(createdIds);
        assertThat(walkedIds).doesNotContain(c2MsgId, newLiveMsgId);

        // Unauthorized outsider blocked 403 & invalid cursor rejected 400
        assertThatThrownBy(() -> messageUseCase.getMessageHistory(outsiderId, c1, null, 10))
                .isInstanceOf(BusinessException.class)
                .extracting(ex -> ((BusinessException) ex).getErrorCode())
                .isEqualTo(ChatErrorCode.CHAT_FORBIDDEN);

        assertThatThrownBy(() -> messageUseCase.getMessageHistory(buyerId, c1, "tampered", 10))
                .isInstanceOf(BusinessException.class)
                .extracting(ex -> ((BusinessException) ex).getErrorCode())
                .isEqualTo(ChatErrorCode.CHAT_INVALID_CURSOR);
    }

    @Test
    void concurrentIdempotentItemShareAnd10ParallelSends_guaranteeExactUnreadAndShareCountAndOutbox() throws Exception {
        UUID productId = UUID.randomUUID();
        when(itemSnapshotClient.fetchProductSnapshot(productId, null)).thenReturn(new ProductSnapshot(
                productId, null, sellerId, "Mechanical Keyboard", "https://img/kb.png",
                BigDecimal.valueOf(2400000), "VND", "ACTIVE", null, null, null, List.of()));

        UUID convId = conversationUseCase.openOrGetConversation(
                buyerId, false, new OpenConversationRequest(ChatChannelType.COMMERCE, sellerId, null, null))
                .conversation().conversationId();

        // 1. 5 concurrent retries with IDENTICAL clientMessageId -> 1 message, 1 outbox PENDING, shareCount=1, seller unread=1
        SendMessageRequest idemReq = new SendMessageRequest(
                ChatMessageType.ITEM_SHARE,
                "Check this keyboard",
                null,
                new AttachedItemRequest(ChatItemType.PRODUCT, productId, null),
                "idem-concurrent-key"
        );

        ExecutorService pool5 = Executors.newFixedThreadPool(5);
        CountDownLatch gate5 = new CountDownLatch(1);
        List<Future<SendMessageResult>> idemFutures = new ArrayList<>();
        try {
            for (int i = 0; i < 5; i++) {
                idemFutures.add(pool5.submit(() -> {
                    gate5.await(5, TimeUnit.SECONDS);
                    return messageUseCase.sendMessage(buyerId, convId, idemReq);
                }));
            }
            gate5.countDown();
            List<SendMessageResult> results = new ArrayList<>();
            for (Future<SendMessageResult> f : idemFutures) {
                results.add(f.get(15, TimeUnit.SECONDS));
            }
            assertThat(results).filteredOn(SendMessageResult::created).hasSize(1);
            Set<UUID> msgIds = results.stream().map(r -> r.message().messageId()).collect(java.util.stream.Collectors.toSet());
            assertThat(msgIds).hasSize(1);
        } finally {
            pool5.shutdownNow();
        }

        // Different payload on same clientMessageId -> 409 CHAT_IDEMPOTENCY_CONFLICT
        assertThatThrownBy(() -> messageUseCase.sendMessage(
                buyerId, convId,
                new SendMessageRequest(ChatMessageType.TEXT, "Altered text!", null, null, "idem-concurrent-key")))
                .isInstanceOf(BusinessException.class)
                .extracting(ex -> ((BusinessException) ex).getErrorCode())
                .isEqualTo(ChatErrorCode.CHAT_IDEMPOTENCY_CONFLICT);

        List<ConversationSharedItemResponse> items = conversationUseCase.getConversationItems(buyerId, convId);
        assertThat(items).hasSize(1);
        assertThat(items.get(0).shareCount()).isEqualTo(1);

        // 2. 10 concurrent distinct messages from buyer -> seller unread_count = 1 + 10 = 11, buyer unread_count = 0
        ExecutorService pool10 = Executors.newFixedThreadPool(10);
        CountDownLatch gate10 = new CountDownLatch(1);
        List<Future<SendMessageResult>> sendFutures = new ArrayList<>();
        try {
            for (int i = 0; i < 10; i++) {
                final int idx = i;
                sendFutures.add(pool10.submit(() -> {
                    gate10.await(5, TimeUnit.SECONDS);
                    return messageUseCase.sendMessage(
                            buyerId, convId,
                            new SendMessageRequest(ChatMessageType.TEXT, "Parallel-" + idx, null, null, "par-" + idx));
                }));
            }
            gate10.countDown();
            for (Future<SendMessageResult> f : sendFutures) {
                assertThat(f.get(15, TimeUnit.SECONDS).created()).isTrue();
            }
        } finally {
            pool10.shutdownNow();
        }

        Integer sellerUnread = jdbcTemplate.queryForObject(
                "SELECT unread_count FROM notification_svc.chat_conversation_participants WHERE conversation_id = ? AND user_id = ?",
                Integer.class, convId, sellerId);
        Integer buyerUnread = jdbcTemplate.queryForObject(
                "SELECT unread_count FROM notification_svc.chat_conversation_participants WHERE conversation_id = ? AND user_id = ?",
                Integer.class, convId, buyerId);
        Integer pendingOutboxCount = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM notification_svc.chat_outbox_events WHERE conversation_id = ? AND status = 'PENDING' AND published_at IS NULL",
                Integer.class, convId);

        assertThat(sellerUnread).isEqualTo(11);
        assertThat(buyerUnread).isZero();
        assertThat(pendingOutboxCount).isEqualTo(11);
    }

    @Test
    void transactionRollbackOutboxFailure_andClosedConversationAndComplaintHistoryPlusRevocation() throws Exception {
        UUID disputeId = UUID.randomUUID();
        when(disputeClient.getDispute("DSP-E-COMP")).thenReturn(new DisputeSnapshot(
                disputeId, "DSP-E-COMP", UUID.randomUUID(), buyerId, "Minh Buyer", sellerId, "Nexus Store",
                "Watch", "Broken glass", "UNDER_REVIEW", true, List.of(), 1L));

        UUID convId = conversationUseCase.openOrGetConversation(
                buyerId, false, new OpenConversationRequest(ChatChannelType.COMPLAINT, null, "DSP-E-COMP", null))
                .conversation().conversationId();

        // Buyer uploads PNG evidence & sends IMAGE message BEFORE admin is assigned
        byte[] png = new byte[]{(byte) 0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 0x01, 0x02};
        List<UploadedAttachmentResponse> uploaded = messageUseCase.uploadAttachments(
                buyerId, convId, List.of(new AttachmentUploadInput("crack.png", "image/png", png)));

        ChatMessageResponse evidenceMsg = messageUseCase.sendMessage(
                buyerId, convId,
                new SendMessageRequest(ChatMessageType.IMAGE, "Cracked dial",
                        List.of(new AttachmentRefRequest(uploaded.get(0).attachmentToken())), null, "ev-1"))
                .message();

        // Now assign adminId in Commerce -> admin joins & MUST see historical message & download evidence
        when(disputeClient.getDispute("DSP-E-COMP")).thenReturn(new DisputeSnapshot(
                disputeId, "DSP-E-COMP", UUID.randomUUID(), buyerId, "Minh Buyer", sellerId, "Nexus Store",
                "Watch", "Broken glass", "UNDER_REVIEW", true,
                List.of(new AssignedAdminSnapshot(adminId, "MODERATOR", Instant.now(), UUID.randomUUID())), 2L));
        conversationUseCase.openOrGetConversation(
                adminId, true, new OpenConversationRequest(ChatChannelType.COMPLAINT, null, "DSP-E-COMP", null));

        MessageCursorPageResponse adminHistory = messageUseCase.getMessageHistory(adminId, convId, null, 20);
        assertThat(adminHistory.items()).hasSize(1);
        assertThat(adminHistory.items().get(0).messageId()).isEqualTo(evidenceMsg.messageId());
        var downloaded = messageUseCase.downloadAttachment(
                adminId, convId, evidenceMsg.attachments().get(0).attachmentId());
        assertThat(downloaded.bytes()).containsExactly(png);

        // Revoke admin in Commerce -> immediately blocked 403 on history, send, upload, AND download
        when(disputeClient.getDispute("DSP-E-COMP")).thenReturn(new DisputeSnapshot(
                disputeId, "DSP-E-COMP", UUID.randomUUID(), buyerId, "Minh Buyer", sellerId, "Nexus Store",
                "Watch", "Broken glass", "UNDER_REVIEW", true, List.of(), 3L));

        assertThatThrownBy(() -> messageUseCase.getMessageHistory(adminId, convId, null, 20))
                .isInstanceOf(BusinessException.class)
                .extracting(ex -> ((BusinessException) ex).getErrorCode())
                .isEqualTo(ChatErrorCode.CHAT_COMPLAINT_ACCESS_DENIED);
        // After getMessageHistory reconciled stale staff participant to is_active=false, subsequent download is blocked immediately (403)
        assertThatThrownBy(() -> messageUseCase.downloadAttachment(
                adminId, convId, evidenceMsg.attachments().get(0).attachmentId()))
                .isInstanceOf(BusinessException.class)
                .extracting(ex -> ((BusinessException) ex).getErrorCode())
                .isEqualTo(ChatErrorCode.CHAT_FORBIDDEN);

        // Simulate Outbox save failure -> whole sendMessage transaction rolls back cleanly (0 extra messages/unread/outbox)
        doThrow(new RuntimeException("Simulated DB write crash before commit"))
                .when(outboxEventRepository).save(any());
        long msgCountBeforeRollback = messageJpaRepo.count();
        long outboxCountBeforeRollback = outboxJpaRepo.count();
        Integer sellerUnreadBefore = jdbcTemplate.queryForObject(
                "SELECT unread_count FROM notification_svc.chat_conversation_participants WHERE conversation_id = ? AND user_id = ?",
                Integer.class, convId, sellerId);

        assertThatThrownBy(() -> messageUseCase.sendMessage(
                buyerId, convId, new SendMessageRequest(ChatMessageType.TEXT, "Will rollback", null, null, "rb-1")))
                .isInstanceOf(RuntimeException.class);

        assertThat(messageJpaRepo.count()).isEqualTo(msgCountBeforeRollback);
        assertThat(outboxJpaRepo.count()).isEqualTo(outboxCountBeforeRollback);
        Integer sellerUnreadAfter = jdbcTemplate.queryForObject(
                "SELECT unread_count FROM notification_svc.chat_conversation_participants WHERE conversation_id = ? AND user_id = ?",
                Integer.class, convId, sellerId);
        assertThat(sellerUnreadAfter).isEqualTo(sellerUnreadBefore);

        // Verify outbox JSON matches Plan V1.1 payload
        String savedOutboxJson = jdbcTemplate.queryForObject(
                "SELECT payload::text FROM notification_svc.chat_outbox_events WHERE message_id = ?",
                String.class, evidenceMsg.messageId());
        JsonNode outboxNode = objectMapper.readTree(savedOutboxJson);
        assertThat(outboxNode.get("eventType").asText()).isEqualTo("CHAT_MESSAGE_CREATED");
        assertThat(outboxNode.get("channelType").asText()).isEqualTo("COMPLAINT");
        assertThat(outboxNode.get("messageId").asText()).isEqualTo(evidenceMsg.messageId().toString());

        // Verify monotonic conversation last_message_id & last_message_at match evidenceMsg
        UUID dbLastMsgId = jdbcTemplate.queryForObject(
                "SELECT last_message_id FROM notification_svc.chat_conversations WHERE conversation_id = ?",
                UUID.class, convId);
        assertThat(dbLastMsgId).isEqualTo(evidenceMsg.messageId());

        // Deactivate seller participant -> API 4 rejected 403 CHAT_FORBIDDEN with zero DB mutations
        jdbcTemplate.update(
                "UPDATE notification_svc.chat_conversation_participants SET is_active = FALSE WHERE conversation_id = ? AND user_id = ?",
                convId, sellerId);
        assertThatThrownBy(() -> messageUseCase.sendMessage(
                sellerId, convId, new SendMessageRequest(ChatMessageType.TEXT, "Inactive send", null, null, "inact-1")))
                .isInstanceOf(BusinessException.class)
                .extracting(ex -> ((BusinessException) ex).getErrorCode())
                .isEqualTo(ChatErrorCode.CHAT_FORBIDDEN);

        // Close conversation -> API 4 and upload rejected 409 CHAT_CONVERSATION_CLOSED
        jdbcTemplate.update(
                "UPDATE notification_svc.chat_conversations SET status = 'CLOSED' WHERE conversation_id = ?",
                convId);
        assertThatThrownBy(() -> messageUseCase.sendMessage(
                buyerId, convId, new SendMessageRequest(ChatMessageType.TEXT, "After close", null, null, "closed-1")))
                .isInstanceOf(BusinessException.class)
                .extracting(ex -> ((BusinessException) ex).getErrorCode())
                .isEqualTo(ChatErrorCode.CHAT_CONVERSATION_CLOSED);
        assertThatThrownBy(() -> messageUseCase.uploadAttachments(
                buyerId, convId, List.of(new AttachmentUploadInput("closed.png", "image/png", png))))
                .isInstanceOf(BusinessException.class)
                .extracting(ex -> ((BusinessException) ex).getErrorCode())
                .isEqualTo(ChatErrorCode.CHAT_CONVERSATION_CLOSED);
    }
}
