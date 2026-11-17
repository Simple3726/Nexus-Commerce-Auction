package com.nexus.notification.chat.infrastructure.persistence;

import com.nexus.common.exception.BusinessException;
import com.nexus.notification.chat.application.dto.event.ChatMessageWsEvent;
import com.nexus.notification.chat.application.dto.request.OpenConversationRequest;
import com.nexus.notification.chat.application.dto.request.SendMessageRequest;
import com.nexus.notification.chat.application.port.in.ChatConversationUseCase;
import com.nexus.notification.chat.application.port.in.ChatMessageUseCase;
import com.nexus.notification.chat.application.port.out.ChatAttachmentStoragePort;
import com.nexus.notification.chat.application.port.out.ChatRealtimePushPort;
import com.nexus.notification.chat.application.port.out.DisputeClientPort;
import com.nexus.notification.chat.application.port.out.DisputeClientPort.AssignedAdminSnapshot;
import com.nexus.notification.chat.application.port.out.DisputeClientPort.DisputeSnapshot;
import com.nexus.notification.chat.application.port.out.ItemSnapshotClientPort;
import com.nexus.notification.chat.application.port.out.UserAuthorizationClientPort;
import com.nexus.notification.chat.application.port.out.UserAuthorizationClientPort.UserAuthorizationSnapshot;
import com.nexus.notification.chat.application.port.out.UserProfileClientPort;
import com.nexus.notification.chat.application.port.out.UserProfileClientPort.UserProfileSnapshot;
import com.nexus.notification.chat.application.service.ChatOutboxDispatcherService;
import com.nexus.notification.chat.domain.exception.ChatErrorCode;
import com.nexus.notification.chat.domain.model.ChatChannelType;
import com.nexus.notification.chat.domain.model.ChatMessageType;
import com.nexus.notification.chat.domain.model.ChatOutboxEvent;
import com.nexus.notification.chat.domain.model.ChatOutboxEventType;
import com.nexus.notification.chat.domain.model.ChatOutboxStatus;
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
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.Mockito;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.oauth2.jwt.JwtDecoder;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doAnswer;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/**
 * PostgreSQL 16 Testcontainers integration suite for CRASH-01 .. CRASH-10 outbox semantics,
 * SKIP LOCKED mutual exclusion across concurrent workers, expired lease recovery,
 * max retries -> FAILED, malformed payload handling, and COMPLAINT revocation between persist/claim/publish.
 */
@SpringBootTest(properties = {
        "spring.task.scheduling.enabled=false",
        "nexus.chat.outbox.fast-path-enabled=false"
})
class ChatOutboxRecoveryPostgresIntegrationTest extends AbstractPostgresIntegrationTest {

    @Autowired
    private ChatConversationUseCase conversationUseCase;

    @Autowired
    private ChatMessageUseCase messageUseCase;

    @Autowired
    private ChatOutboxDispatcherService outboxDispatcher;

    @Autowired
    private ChatOutboxEventRepository outboxEventRepository;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @Autowired
    private ChatOutboxEventSpringDataRepository outboxJpaRepo;

    @Autowired
    private ChatMessageAttachmentSpringDataRepository attachmentJpaRepo;

    @Autowired
    private ChatMessageSpringDataRepository messageJpaRepo;

    @Autowired
    private ChatConversationItemSpringDataRepository itemJpaRepo;

    @Autowired
    private ChatConversationParticipantSpringDataRepository participantJpaRepo;

    @Autowired
    private ChatConversationSpringDataRepository conversationJpaRepo;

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
    private ChatRealtimePushPort realtimePushPort;

    @MockBean
    private JwtDecoder jwtDecoder;

    private UUID buyerId;
    private UUID sellerId;
    private UUID adminId;

    @BeforeEach
    void setUp() {
        cleanAllTables();
        Mockito.reset(realtimePushPort);
        buyerId = UUID.randomUUID();
        sellerId = UUID.randomUUID();
        adminId = UUID.randomUUID();

        when(userProfileClient.getUserProfile(buyerId))
                .thenReturn(Optional.of(new UserProfileSnapshot(buyerId, "Buyer", null, null, "BUYER")));
        when(userProfileClient.getUserProfile(sellerId))
                .thenReturn(Optional.of(new UserProfileSnapshot(sellerId, "Seller", "Shop", null, "SELLER")));
        when(userProfileClient.getUserProfile(adminId))
                .thenReturn(Optional.of(new UserProfileSnapshot(adminId, "Admin", null, null, "ADMIN")));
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
    void crashScenarios_skipLockedConcurrency_expiredLeaseRecovery_maxRetriesAndMalformed() throws Exception {
        UUID convId = conversationUseCase.openOrGetConversation(
                buyerId, false, new OpenConversationRequest(ChatChannelType.COMMERCE, sellerId, null, null))
                .conversation().conversationId();

        // 1. Insert 8 messages (creates 8 PENDING outbox rows). Simulate CRASH-02 / CRASH-05:
        // Move event #1 to PROCESSING with EXPIRED lease (-10s) -> must be reclaimed!
        // Move event #2 to PROCESSING with ACTIVE valid lease (+60s) -> must NOT be touched!
        List<UUID> msgIds = new java.util.ArrayList<>();
        for (int i = 0; i < 8; i++) {
            msgIds.add(messageUseCase.sendMessage(
                    buyerId, convId, new SendMessageRequest(ChatMessageType.TEXT, "M-" + i, null, null, "g-" + i))
                    .message().messageId());
        }
        UUID expiredEventId = jdbcTemplate.queryForObject(
                "SELECT event_id FROM notification_svc.chat_outbox_events WHERE message_id = ?",
                UUID.class, msgIds.get(0));
        UUID activeLeasedEventId = jdbcTemplate.queryForObject(
                "SELECT event_id FROM notification_svc.chat_outbox_events WHERE message_id = ?",
                UUID.class, msgIds.get(1));

        Instant jvmNow = Instant.now();
        jdbcTemplate.update(
                "UPDATE notification_svc.chat_outbox_events SET status = 'PROCESSING', claim_owner = 'crashed-pod', lease_until = ? WHERE event_id = ?",
                Timestamp.from(jvmNow.minusSeconds(10)), expiredEventId);
        jdbcTemplate.update(
                "UPDATE notification_svc.chat_outbox_events SET status = 'PROCESSING', claim_owner = 'live-pod', lease_until = ? WHERE event_id = ?",
                Timestamp.from(jvmNow.plusSeconds(60)), activeLeasedEventId);

        // CRASH-06: Two workers run pollAndDispatchBatch concurrently
        List<UUID> deliveredMessageIdsToSeller = new CopyOnWriteArrayList<>();
        doAnswer(inv -> {
            ChatMessageWsEvent ev = inv.getArgument(1);
            deliveredMessageIdsToSeller.add(ev.messageId());
            return null;
        }).when(realtimePushPort).pushChatMessage(eq(sellerId), any());

        ExecutorService pool = Executors.newFixedThreadPool(2);
        CountDownLatch gate = new CountDownLatch(1);
        AtomicInteger totalClaimedCount = new AtomicInteger(0);
        try {
            Future<Integer> f1 = pool.submit(() -> {
                gate.await(5, TimeUnit.SECONDS);
                return outboxDispatcher.pollAndDispatchBatch();
            });
            Future<Integer> f2 = pool.submit(() -> {
                gate.await(5, TimeUnit.SECONDS);
                return outboxDispatcher.pollAndDispatchBatch();
            });
            gate.countDown();
            totalClaimedCount.addAndGet(f1.get(15, TimeUnit.SECONDS));
            totalClaimedCount.addAndGet(f2.get(15, TimeUnit.SECONDS));
        } finally {
            pool.shutdownNow();
        }

        // 7 eligible events (6 PENDING + 1 expired PROCESSING) dispatched strictly once across both workers;
        // activeLeasedEventId stayed PROCESSING untouched!
        assertThat(totalClaimedCount.get()).isEqualTo(7);
        assertThat(deliveredMessageIdsToSeller).hasSize(7);
        assertThat(deliveredMessageIdsToSeller).contains(msgIds.get(0));
        assertThat(deliveredMessageIdsToSeller).doesNotContain(msgIds.get(1));

        // CRASH-04: Calling poll again does NOT re-dispatch PUBLISHED events
        assertThat(outboxDispatcher.pollAndDispatchBatch()).isZero();
        assertThat(jdbcTemplate.queryForObject(
                "SELECT status FROM notification_svc.chat_outbox_events WHERE event_id = ?",
                String.class, expiredEventId)).isEqualTo("PUBLISHED");

        // CRASH-03 (Publish succeeded before worker crashed prior to markPublished): expire lease -> next worker replays & acks cleanly
        jdbcTemplate.update(
                "UPDATE notification_svc.chat_outbox_events SET lease_until = ? WHERE event_id = ?",
                Timestamp.from(Instant.now().minusSeconds(5)), activeLeasedEventId);
        assertThat(outboxDispatcher.pollAndDispatchBatch()).isEqualTo(1);
        assertThat(deliveredMessageIdsToSeller).contains(msgIds.get(1));
        assertThat(messageJpaRepo.count()).isEqualTo(8L); // zero duplicate persisted messages!

        // CRASH-07 & CRASH-09: Broker exception increments retry_count, backs off, and transitions to FAILED at MAX_RETRIES=10
        UUID failMsgId = messageUseCase.sendMessage(
                buyerId, convId, new SendMessageRequest(ChatMessageType.TEXT, "Broker fail", null, null, "g-fail"))
                .message().messageId();
        UUID failEventId = jdbcTemplate.queryForObject(
                "SELECT event_id FROM notification_svc.chat_outbox_events WHERE message_id = ?",
                UUID.class, failMsgId);
        doThrow(new RuntimeException("Simulated broker failure")).when(realtimePushPort).pushChatMessage(any(), any());

        // Attempt 1 -> stays PENDING with retry_count=1 and next_retry_at > NOW()
        outboxDispatcher.pollAndDispatchBatch();
        Map<String, Object> afterAttempt1 = jdbcTemplate.queryForMap(
                "SELECT status, retry_count FROM notification_svc.chat_outbox_events WHERE event_id = ?", failEventId);
        assertThat(afterAttempt1.get("status")).isEqualTo("PENDING");
        assertThat(((Number) afterAttempt1.get("retry_count")).intValue()).isEqualTo(1);

        // Immediate poll skips retry due to backoff next_retry_at > NOW()
        assertThat(outboxDispatcher.pollAndDispatchBatch()).isZero();

        // Advance retry_count to 9 and reset next_retry_at -> 10th failure marks FAILED
        jdbcTemplate.update(
                "UPDATE notification_svc.chat_outbox_events SET retry_count = 9, next_retry_at = ? WHERE event_id = ?",
                Timestamp.from(Instant.now().minusSeconds(5)), failEventId);
        outboxDispatcher.pollAndDispatchBatch();
        assertThat(jdbcTemplate.queryForObject(
                "SELECT status FROM notification_svc.chat_outbox_events WHERE event_id = ?",
                String.class, failEventId)).isEqualTo("FAILED");

        // CRASH-10: Corrupt/malformed outbox JSONB payload immediately transitions to FAILED
        ChatOutboxEvent corrupt = ChatOutboxEvent.createPending(
                convId, UUID.randomUUID(), ChatOutboxEventType.CHAT_MESSAGE_CREATED,
                "{\"broken\":\"missing-required-fields\"}", Instant.now().minusSeconds(1));
        outboxEventRepository.save(corrupt);
        outboxDispatcher.pollAndDispatchBatch();
        assertThat(jdbcTemplate.queryForObject(
                "SELECT status FROM notification_svc.chat_outbox_events WHERE event_id = ?",
                String.class, corrupt.getEventId())).isEqualTo("FAILED");
    }

    @Test
    void complaintRevocationBetweenPersistAndWorkerPublish_andCommerceOutageFailClosed() {
        UUID disputeId = UUID.randomUUID();
        when(disputeClient.getDispute("DSP-G-REV")).thenReturn(new DisputeSnapshot(
                disputeId, "DSP-G-REV", UUID.randomUUID(), buyerId, "Buyer", sellerId, "Shop",
                "Phone", "Defect", "UNDER_REVIEW", true,
                List.of(new AssignedAdminSnapshot(adminId, "ADMIN", Instant.now(), UUID.randomUUID())), 1L));

        UUID convId = conversationUseCase.openOrGetConversation(
                adminId, true, new OpenConversationRequest(ChatChannelType.COMPLAINT, null, "DSP-G-REV", null))
                .conversation().conversationId();

        // Buyer sends message while adminId STILL has local is_active = TRUE
        messageUseCase.sendMessage(
                buyerId, convId, new SendMessageRequest(ChatMessageType.TEXT, "Sensitive dispute info", null, null, "g-rev-1"));

        // 1. Commerce unavailable when worker wakes up -> fail-closed: 0 STOMP sends, retries left PENDING
        when(disputeClient.getDispute("DSP-G-REV"))
                .thenThrow(new BusinessException(ChatErrorCode.CHAT_DOWNSTREAM_UNAVAILABLE));
        outboxDispatcher.pollAndDispatchBatch();
        verify(realtimePushPort, never()).pushChatMessage(any(), any());

        String outboxStatusOn503 = jdbcTemplate.queryForObject(
                "SELECT status FROM notification_svc.chat_outbox_events WHERE conversation_id = ?",
                String.class, convId);
        assertThat(outboxStatusOn503).isEqualTo("PENDING");

        // 2. Commerce recovers BEFORE next poll, BUT adminId was REVOKED in the meantime!
        jdbcTemplate.update(
                "UPDATE notification_svc.chat_outbox_events SET next_retry_at = ? WHERE conversation_id = ?",
                Timestamp.from(Instant.now().minusSeconds(5)), convId);
        org.mockito.Mockito.doReturn(new DisputeSnapshot(
                disputeId, "DSP-G-REV", UUID.randomUUID(), buyerId, "Buyer", sellerId, "Shop",
                "Phone", "Defect", "UNDER_REVIEW", true, List.of(), 2L))
                .when(disputeClient).getDispute("DSP-G-REV");

        outboxDispatcher.pollAndDispatchBatch();

        // Buyer and Seller receive message, while REVOKED admin receives NOTHING & gets deactivated!
        verify(realtimePushPort, times(1)).pushChatMessage(eq(buyerId), any());
        verify(realtimePushPort, times(1)).pushChatMessage(eq(sellerId), any());
        verify(realtimePushPort, never()).pushChatMessage(eq(adminId), any());
        Boolean adminActiveInDb = jdbcTemplate.queryForObject(
                "SELECT is_active FROM notification_svc.chat_conversation_participants WHERE conversation_id = ? AND user_id = ?",
                Boolean.class, convId, adminId);
        assertThat(adminActiveInDb).isFalse();
    }
}
