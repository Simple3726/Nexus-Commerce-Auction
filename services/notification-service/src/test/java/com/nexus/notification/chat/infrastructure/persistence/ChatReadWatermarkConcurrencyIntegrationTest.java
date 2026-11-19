package com.nexus.notification.chat.infrastructure.persistence;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.nexus.common.exception.BusinessException;
import com.nexus.notification.chat.application.dto.request.MarkConversationReadRequest;
import com.nexus.notification.chat.application.dto.request.OpenConversationRequest;
import com.nexus.notification.chat.application.dto.request.SendMessageRequest;
import com.nexus.notification.chat.application.dto.response.MarkConversationReadResponse;
import com.nexus.notification.chat.application.dto.response.MessageCursorPageResponse;
import com.nexus.notification.chat.application.port.in.ChatConversationUseCase;
import com.nexus.notification.chat.application.port.in.ChatMessageUseCase;
import com.nexus.notification.chat.application.port.in.ChatReadUseCase;
import com.nexus.notification.chat.application.port.out.ChatAttachmentStoragePort;
import com.nexus.notification.chat.application.port.out.DisputeClientPort;
import com.nexus.notification.chat.application.port.out.DisputeClientPort.AssignedAdminSnapshot;
import com.nexus.notification.chat.application.port.out.DisputeClientPort.DisputeSnapshot;
import com.nexus.notification.chat.application.port.out.ItemSnapshotClientPort;
import com.nexus.notification.chat.application.port.out.UserAuthorizationClientPort;
import com.nexus.notification.chat.application.port.out.UserAuthorizationClientPort.UserAuthorizationSnapshot;
import com.nexus.notification.chat.application.port.out.UserProfileClientPort;
import com.nexus.notification.chat.application.port.out.UserProfileClientPort.UserProfileSnapshot;
import com.nexus.notification.chat.domain.exception.ChatErrorCode;
import com.nexus.notification.chat.domain.model.ChatChannelType;
import com.nexus.notification.chat.domain.model.ChatMessageType;
import com.nexus.notification.chat.domain.repository.ChatOutboxEventRepository;
import com.nexus.notification.chat.infrastructure.persistence.repository.ChatConversationItemSpringDataRepository;
import com.nexus.notification.chat.infrastructure.persistence.repository.ChatConversationParticipantSpringDataRepository;
import com.nexus.notification.chat.infrastructure.persistence.repository.ChatConversationSpringDataRepository;
import com.nexus.notification.chat.infrastructure.persistence.repository.ChatMessageAttachmentSpringDataRepository;
import com.nexus.notification.chat.infrastructure.persistence.repository.ChatMessageSpringDataRepository;
import com.nexus.notification.chat.infrastructure.persistence.repository.ChatOutboxEventSpringDataRepository;
import com.nexus.notification.infrastructure.persistence.AbstractPostgresIntegrationTest;
import java.sql.Timestamp;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.Mockito;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.boot.test.mock.mockito.SpyBean;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.oauth2.jwt.JwtDecoder;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.when;

/**
 * Real PostgreSQL 16 Testcontainers integration suite for Phase F (API 6: PATCH /read):
 * monotonic keyset watermark (created_at, message_id), exact unread_count under equal timestamps,
 * concurrent SEND + PATCH and concurrent PATCH + PATCH safety, outbox atomicity/rollback,
 * and COMPLAINT Staff historical visibility vs unread count & revocation.
 */
@SpringBootTest(properties = {
        "spring.task.scheduling.enabled=false",
        "nexus.chat.outbox.fast-path-enabled=false"
})
class ChatReadWatermarkConcurrencyIntegrationTest extends AbstractPostgresIntegrationTest {

    @Autowired
    private ChatConversationUseCase conversationUseCase;

    @Autowired
    private ChatMessageUseCase messageUseCase;

    @Autowired
    private ChatReadUseCase readUseCase;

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

    @BeforeEach
    void setUp() {
        cleanAllTables();
        Mockito.reset(outboxEventRepository);
        buyerId = UUID.randomUUID();
        sellerId = UUID.randomUUID();
        adminId = UUID.randomUUID();
        outsiderId = UUID.randomUUID();

        when(userProfileClient.getUserProfile(buyerId))
                .thenReturn(Optional.of(new UserProfileSnapshot(buyerId, "Minh Buyer", null, null, "BUYER")));
        when(userProfileClient.getUserProfile(sellerId))
                .thenReturn(Optional.of(new UserProfileSnapshot(sellerId, "Shop Owner", "Nexus Store", null, "SELLER")));
        when(userProfileClient.getUserProfile(adminId))
                .thenReturn(Optional.of(new UserProfileSnapshot(adminId, "Admin Mod", null, null, "ADMIN")));
        when(userAuthorizationClient.getUserAuthorization(adminId))
                .thenReturn(Optional.of(new UserAuthorizationSnapshot(
                        adminId, "ADMIN", "ACTIVE", true, false, true, List.of(), Instant.now())));
    }

    @AfterEach
    void cleanAllTables() {
        outboxJpaRepo.deleteAllInBatch();
        attachmentJpaRepo.deleteAllInBatch();
        messageJpaRepo.deleteAllInBatch();
        itemJpaRepo.deleteAllInBatch();
        participantJpaRepo.deleteAllInBatch();
        conversationJpaRepo.deleteAllInBatch();
    }

    @Test
    void monotonicWatermark_equalTimestampsPartialAndIdempotentReadAndForeignMessageRejection() throws Exception {
        UUID c1 = conversationUseCase.openOrGetConversation(
                buyerId, false, new OpenConversationRequest(ChatChannelType.COMMERCE, sellerId, null, null))
                .conversation().conversationId();
        UUID c2 = conversationUseCase.openOrGetConversation(
                buyerId, false, new OpenConversationRequest(ChatChannelType.AUCTION, sellerId, null, null))
                .conversation().conversationId();

        UUID foreignMsgId = messageUseCase.sendMessage(
                buyerId, c2, new SendMessageRequest(ChatMessageType.TEXT, "Foreign msg", null, null, "f-1"))
                .message().messageId();

        // Buyer sends 4 messages, plus Seller sends 1 reply (Seller's own reply must NOT be counted in Seller's unread!)
        UUID m1 = messageUseCase.sendMessage(buyerId, c1, new SendMessageRequest(ChatMessageType.TEXT, "M1", null, null, "m1")).message().messageId();
        UUID m2 = messageUseCase.sendMessage(buyerId, c1, new SendMessageRequest(ChatMessageType.TEXT, "M2", null, null, "m2")).message().messageId();
        UUID m3 = messageUseCase.sendMessage(buyerId, c1, new SendMessageRequest(ChatMessageType.TEXT, "M3", null, null, "m3")).message().messageId();
        UUID m4 = messageUseCase.sendMessage(buyerId, c1, new SendMessageRequest(ChatMessageType.TEXT, "M4", null, null, "m4")).message().messageId();
        UUID ms1 = messageUseCase.sendMessage(sellerId, c1, new SendMessageRequest(ChatMessageType.TEXT, "Seller self", null, null, "ms1")).message().messageId();

        // Force M2 and M3 to have identical microsecond timestamp, preserving realistic joined_at <= M1 and placing ms1 between M3 and M4
        Instant baseTs = Instant.now().minusSeconds(600).truncatedTo(ChronoUnit.MICROS);
        jdbcTemplate.update(
                "UPDATE notification_svc.chat_conversations SET created_at = ? WHERE conversation_id = ?",
                Timestamp.from(baseTs.minusSeconds(60)), c1);
        jdbcTemplate.update(
                "UPDATE notification_svc.chat_conversation_participants SET joined_at = ? WHERE conversation_id = ?",
                Timestamp.from(baseTs.minusSeconds(60)), c1);
        jdbcTemplate.update("UPDATE notification_svc.chat_messages SET created_at = ? WHERE message_id = ?", Timestamp.from(baseTs), m1);
        jdbcTemplate.update("UPDATE notification_svc.chat_messages SET created_at = ? WHERE message_id IN (?, ?)",
                Timestamp.from(baseTs.plusSeconds(10)), m2, m3);
        jdbcTemplate.update("UPDATE notification_svc.chat_messages SET created_at = ? WHERE message_id = ?",
                Timestamp.from(baseTs.plusSeconds(15)), ms1);
        jdbcTemplate.update("UPDATE notification_svc.chat_messages SET created_at = ? WHERE message_id = ?",
                Timestamp.from(baseTs.plusSeconds(20)), m4);

        // Identify exact lower vs higher UUID according to PostgreSQL unsigned UUID order
        List<UUID> equalPairOrdered = jdbcTemplate.queryForList(
                "SELECT message_id FROM notification_svc.chat_messages WHERE message_id IN (?, ?) ORDER BY message_id ASC",
                UUID.class, m2, m3);
        UUID mLower = equalPairOrdered.get(0);
        UUID mHigher = equalPairOrdered.get(1);

        // 1. Mark read only up to mLower (same created_at as mHigher!) -> mHigher and m4 remain unread (= 2)
        MarkConversationReadResponse r1 = readUseCase.markConversationAsRead(
                sellerId, c1, new MarkConversationReadRequest(mLower));
        assertThat(r1.lastReadMessageId()).isEqualTo(mLower);
        assertThat(r1.unreadCount()).isEqualTo(2);

        // Buyer's unread count untouched by Seller reading (still 1 for Seller's reply)
        Integer buyerUnread = jdbcTemplate.queryForObject(
                "SELECT unread_count FROM notification_svc.chat_conversation_participants WHERE conversation_id = ? AND user_id = ?",
                Integer.class, c1, buyerId);
        assertThat(buyerUnread).isEqualTo(1);

        // 2. Advance from mLower to mHigher (same created_at, higher message_id) -> m4 remains unread (= 1), emits read outbox #2
        MarkConversationReadResponse r2 = readUseCase.markConversationAsRead(
                sellerId, c1, new MarkConversationReadRequest(mHigher));
        assertThat(r2.lastReadMessageId()).isEqualTo(mHigher);
        assertThat(r2.unreadCount()).isEqualTo(1);

        // 3. Stale request trying to move backwards to m1 (or mLower!) must NOT overwrite mHigher or emit duplicate outbox
        Integer readOutboxCountBeforeStale = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM notification_svc.chat_outbox_events WHERE conversation_id = ? AND event_type = 'CHAT_CONVERSATION_READ'",
                Integer.class, c1);
        assertThat(readOutboxCountBeforeStale).isEqualTo(2);

        MarkConversationReadResponse staleResp = readUseCase.markConversationAsRead(
                sellerId, c1, new MarkConversationReadRequest(m1));
        assertThat(staleResp.lastReadMessageId()).isEqualTo(mHigher);
        assertThat(staleResp.unreadCount()).isEqualTo(1);

        // Repeated identical read on mHigher also produces 0 extra outbox events
        MarkConversationReadResponse repeatResp = readUseCase.markConversationAsRead(
                sellerId, c1, new MarkConversationReadRequest(mHigher));
        assertThat(repeatResp.lastReadMessageId()).isEqualTo(mHigher);
        assertThat(repeatResp.unreadCount()).isEqualTo(1);

        Integer readOutboxCountAfterRepeat = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM notification_svc.chat_outbox_events WHERE conversation_id = ? AND event_type = 'CHAT_CONVERSATION_READ'",
                Integer.class, c1);
        assertThat(readOutboxCountAfterRepeat).isEqualTo(2);

        // 4. Foreign conversation messageId rejected 400
        assertThatThrownBy(() -> readUseCase.markConversationAsRead(
                sellerId, c1, new MarkConversationReadRequest(foreignMsgId)))
                .isInstanceOf(BusinessException.class)
                .extracting(ex -> ((BusinessException) ex).getErrorCode())
                .isEqualTo(ChatErrorCode.CHAT_INVALID_DOMAIN_STATE);

        // 5. Mark latest with null body -> unread_count becomes 0, outbox payload verified
        MarkConversationReadResponse allRead = readUseCase.markConversationAsRead(sellerId, c1, null);
        assertThat(allRead.lastReadMessageId()).isEqualTo(m4);
        assertThat(allRead.unreadCount()).isZero();

        String latestReadOutboxJson = jdbcTemplate.queryForObject("""
                SELECT payload::text
                FROM notification_svc.chat_outbox_events
                WHERE conversation_id = ? AND event_type = 'CHAT_CONVERSATION_READ'
                ORDER BY created_at DESC, event_id DESC
                LIMIT 1
                """, String.class, c1);
        JsonNode node = objectMapper.readTree(latestReadOutboxJson);
        assertThat(node.get("eventType").asText()).isEqualTo("CHAT_CONVERSATION_READ");
        assertThat(node.get("userId").asText()).isEqualTo(sellerId.toString());
        assertThat(node.get("participantRole").asText()).isEqualTo("SELLER");
        assertThat(node.get("lastReadMessageId").asText()).isEqualTo(m4.toString());
    }

    @Test
    void concurrentSendAndConcurrentPatchRead_preserveExactUnreadCountAndMonotonicWatermark() throws Exception {
        UUID convId = conversationUseCase.openOrGetConversation(
                buyerId, false, new OpenConversationRequest(ChatChannelType.COMMERCE, sellerId, null, null))
                .conversation().conversationId();

        UUID m1 = messageUseCase.sendMessage(
                buyerId, convId, new SendMessageRequest(ChatMessageType.TEXT, "Anchor", null, null, "anc-1"))
                .message().messageId();

        // Concurrently:
        // - 5 threads send new messages from Buyer
        // - 5 threads execute PATCH /read for Seller targeting old anchor m1 (mixing with NULL / concurrent updates)
        // Expected invariant after all 10 finish:
        //   lastReadMessageId == m1 (never regresses, and newly arriving 5 messages are NOT wiped as read!)
        //   Seller's final unread_count == 5 (exact number of messages newer than m1!)
        ExecutorService pool = Executors.newFixedThreadPool(10);
        CountDownLatch gate = new CountDownLatch(1);
        List<Future<?>> futures = new ArrayList<>();
        try {
            for (int i = 0; i < 5; i++) {
                final int idx = i;
                futures.add(pool.submit(() -> {
                    gate.await(5, TimeUnit.SECONDS);
                    messageUseCase.sendMessage(
                            buyerId, convId,
                            new SendMessageRequest(ChatMessageType.TEXT, "Concurrent-" + idx, null, null, "conc-s-" + idx));
                    return null;
                }));
            }
            for (int i = 0; i < 5; i++) {
                futures.add(pool.submit(() -> {
                    gate.await(5, TimeUnit.SECONDS);
                    MarkConversationReadResponse r = readUseCase.markConversationAsRead(
                            sellerId, convId, new MarkConversationReadRequest(m1));
                    assertThat(r.unreadCount()).isGreaterThanOrEqualTo(0);
                    return null;
                }));
            }
            gate.countDown();
            for (Future<?> f : futures) {
                f.get(20, TimeUnit.SECONDS);
            }
        } finally {
            pool.shutdownNow();
        }

        UUID finalLastReadMsgId = jdbcTemplate.queryForObject(
                "SELECT last_read_message_id FROM notification_svc.chat_conversation_participants WHERE conversation_id = ? AND user_id = ?",
                UUID.class, convId, sellerId);
        Integer finalUnread = jdbcTemplate.queryForObject(
                "SELECT unread_count FROM notification_svc.chat_conversation_participants WHERE conversation_id = ? AND user_id = ?",
                Integer.class, convId, sellerId);
        Integer readOutboxEvents = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM notification_svc.chat_outbox_events WHERE conversation_id = ? AND event_type = 'CHAT_CONVERSATION_READ'",
                Integer.class, convId);

        assertThat(finalLastReadMsgId).isEqualTo(m1);
        assertThat(finalUnread).isEqualTo(5);
        assertThat(readOutboxEvents).isEqualTo(1);
    }

    @Test
    void complaintAdminHistoricalVisibilityVsUnreadCount_outboxRollback_andRevocation() {
        UUID disputeId = UUID.randomUUID();
        when(disputeClient.getDispute("DSP-F-HIST")).thenReturn(new DisputeSnapshot(
                disputeId, "DSP-F-HIST", UUID.randomUUID(), buyerId, "Minh Buyer", sellerId, "Nexus Store",
                "Laptop", "Display flicker", "UNDER_REVIEW", true, List.of(), 1L));

        UUID convId = conversationUseCase.openOrGetConversation(
                buyerId, false, new OpenConversationRequest(ChatChannelType.COMPLAINT, null, "DSP-F-HIST", null))
                .conversation().conversationId();

        // Buyer & Seller send 2 historical messages BEFORE Admin joins
        UUID pre1 = messageUseCase.sendMessage(
                buyerId, convId, new SendMessageRequest(ChatMessageType.TEXT, "Before join 1", null, null, "pre-1"))
                .message().messageId();
        messageUseCase.sendMessage(
                sellerId, convId, new SendMessageRequest(ChatMessageType.TEXT, "Before join 2", null, null, "pre-2"));
        jdbcTemplate.update(
                "UPDATE notification_svc.chat_messages SET created_at = NOW() - INTERVAL '5 minutes' WHERE conversation_id = ?",
                convId);

        // Assign adminId and join -> unread_count initialized to 0, yet API 3 sees full historical messages
        when(disputeClient.getDispute("DSP-F-HIST")).thenReturn(new DisputeSnapshot(
                disputeId, "DSP-F-HIST", UUID.randomUUID(), buyerId, "Minh Buyer", sellerId, "Nexus Store",
                "Laptop", "Display flicker", "UNDER_REVIEW", true,
                List.of(new AssignedAdminSnapshot(adminId, "MODERATOR", Instant.now(), UUID.randomUUID())), 2L));
        conversationUseCase.openOrGetConversation(
                adminId, true, new OpenConversationRequest(ChatChannelType.COMPLAINT, null, "DSP-F-HIST", null));

        MessageCursorPageResponse history = messageUseCase.getMessageHistory(adminId, convId, null, 20);
        assertThat(history.items()).hasSize(2);

        // Marking pre1 read must NOT falsely count pre-join message pre2 as unread for the newly joined Admin
        MarkConversationReadResponse preJoinRead = readUseCase.markConversationAsRead(
                adminId, convId, new MarkConversationReadRequest(pre1));
        assertThat(preJoinRead.unreadCount()).isZero();

        // New message sent AFTER admin joined increments admin unread_count = 1
        UUID postJoinMsg = messageUseCase.sendMessage(
                buyerId, convId, new SendMessageRequest(ChatMessageType.TEXT, "After join", null, null, "post-1"))
                .message().messageId();
        Integer adminUnreadBeforeRead = jdbcTemplate.queryForObject(
                "SELECT unread_count FROM notification_svc.chat_conversation_participants WHERE conversation_id = ? AND user_id = ?",
                Integer.class, convId, adminId);
        assertThat(adminUnreadBeforeRead).isEqualTo(1);

        // Simulate outbox persistence failure -> watermark AND unread_count must rollback atomically
        doThrow(new RuntimeException("Outbox DB crash")).when(outboxEventRepository).save(any());
        assertThatThrownBy(() -> readUseCase.markConversationAsRead(
                adminId, convId, new MarkConversationReadRequest(postJoinMsg)))
                .isInstanceOf(RuntimeException.class);

        UUID adminWatermarkAfterRollback = jdbcTemplate.queryForObject(
                "SELECT last_read_message_id FROM notification_svc.chat_conversation_participants WHERE conversation_id = ? AND user_id = ?",
                UUID.class, convId, adminId);
        Integer adminUnreadAfterRollback = jdbcTemplate.queryForObject(
                "SELECT unread_count FROM notification_svc.chat_conversation_participants WHERE conversation_id = ? AND user_id = ?",
                Integer.class, convId, adminId);
        assertThat(adminWatermarkAfterRollback).isEqualTo(pre1);
        assertThat(adminUnreadAfterRollback).isEqualTo(1);

        Mockito.reset(outboxEventRepository);
        MarkConversationReadResponse postRead = readUseCase.markConversationAsRead(adminId, convId, null);
        assertThat(postRead.lastReadMessageId()).isEqualTo(postJoinMsg);
        assertThat(postRead.unreadCount()).isZero();

        // Revoke Admin in Commerce -> PATCH /read blocked 403, local row deactivated, Buyer unaffected
        when(disputeClient.getDispute("DSP-F-HIST")).thenReturn(new DisputeSnapshot(
                disputeId, "DSP-F-HIST", UUID.randomUUID(), buyerId, "Minh Buyer", sellerId, "Nexus Store",
                "Laptop", "Display flicker", "UNDER_REVIEW", true, List.of(), 3L));

        assertThatThrownBy(() -> readUseCase.markConversationAsRead(adminId, convId, null))
                .isInstanceOf(BusinessException.class)
                .extracting(ex -> ((BusinessException) ex).getErrorCode())
                .isEqualTo(ChatErrorCode.CHAT_COMPLAINT_ACCESS_DENIED);

        Boolean adminStillActive = jdbcTemplate.queryForObject(
                "SELECT is_active FROM notification_svc.chat_conversation_participants WHERE conversation_id = ? AND user_id = ?",
                Boolean.class, convId, adminId);
        assertThat(adminStillActive).isFalse();

        // Outsider blocked 403 while Buyer still marks read normally
        assertThatThrownBy(() -> readUseCase.markConversationAsRead(outsiderId, convId, null))
                .isInstanceOf(BusinessException.class)
                .extracting(ex -> ((BusinessException) ex).getErrorCode())
                .isEqualTo(ChatErrorCode.CHAT_FORBIDDEN);

        MarkConversationReadResponse buyerOk = readUseCase.markConversationAsRead(buyerId, convId, null);
        assertThat(buyerOk.unreadCount()).isZero();
    }
}
