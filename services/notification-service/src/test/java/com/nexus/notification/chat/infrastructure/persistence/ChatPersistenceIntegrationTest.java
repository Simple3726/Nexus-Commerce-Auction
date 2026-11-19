package com.nexus.notification.chat.infrastructure.persistence;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.nexus.notification.chat.domain.model.AttachedItemSnapshot;
import com.nexus.notification.chat.domain.model.ChatChannelType;
import com.nexus.notification.chat.domain.model.ChatItemType;
import com.nexus.notification.chat.domain.model.ChatMessage;
import com.nexus.notification.chat.domain.model.ChatMessageAttachment;
import com.nexus.notification.chat.domain.model.ChatMessageType;
import com.nexus.notification.chat.domain.model.ChatOutboxEvent;
import com.nexus.notification.chat.domain.model.ChatOutboxEventType;
import com.nexus.notification.chat.domain.model.ChatOutboxStatus;
import com.nexus.notification.chat.domain.model.ChatParticipantRole;
import com.nexus.notification.chat.domain.model.Conversation;
import com.nexus.notification.chat.domain.model.ConversationItem;
import com.nexus.notification.chat.domain.model.ConversationParticipant;
import com.nexus.notification.chat.domain.repository.ChatMessageRepository;
import com.nexus.notification.chat.domain.repository.ChatOutboxEventRepository;
import com.nexus.notification.chat.domain.repository.ConversationItemRepository;
import com.nexus.notification.chat.domain.repository.ConversationParticipantRepository;
import com.nexus.notification.chat.domain.repository.ConversationRepository;
import com.nexus.notification.chat.infrastructure.persistence.adapter.ChatMessageRepositoryAdapter;
import com.nexus.notification.chat.infrastructure.persistence.adapter.ChatOutboxEventRepositoryAdapter;
import com.nexus.notification.chat.infrastructure.persistence.adapter.ConversationItemRepositoryAdapter;
import com.nexus.notification.chat.infrastructure.persistence.adapter.ConversationParticipantRepositoryAdapter;
import com.nexus.notification.chat.infrastructure.persistence.adapter.ConversationRepositoryAdapter;
import com.nexus.notification.domain.model.Notification;
import com.nexus.notification.domain.model.NotificationAudience;
import com.nexus.notification.domain.model.NotificationType;
import com.nexus.notification.domain.repository.NotificationRepository;
import com.nexus.notification.infrastructure.persistence.AbstractPostgresIntegrationTest;
import com.nexus.notification.infrastructure.persistence.adapter.NotificationRepositoryAdapter;
import java.time.Duration;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.atomic.AtomicInteger;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.jdbc.AutoConfigureTestDatabase;
import org.springframework.boot.test.autoconfigure.orm.jpa.DataJpaTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * Real PostgreSQL 16 persistence integration tests for Phase A Chat adapters & repositories,
 * plus regression check on existing Notification persistence.
 */
@DataJpaTest
@AutoConfigureTestDatabase(replace = AutoConfigureTestDatabase.Replace.NONE)
@Transactional(propagation = Propagation.NOT_SUPPORTED)
@Import({
        ConversationRepositoryAdapter.class,
        ConversationParticipantRepositoryAdapter.class,
        ChatMessageRepositoryAdapter.class,
        ConversationItemRepositoryAdapter.class,
        ChatOutboxEventRepositoryAdapter.class,
        NotificationRepositoryAdapter.class,
        ChatPersistenceIntegrationTest.TestConfig.class
})
class ChatPersistenceIntegrationTest extends AbstractPostgresIntegrationTest {

    @TestConfiguration
    static class TestConfig {
        @Bean
        ObjectMapper objectMapper() {
            return new ObjectMapper();
        }
    }

    @Autowired
    private ConversationRepository conversationRepository;

    @Autowired
    private ConversationParticipantRepository participantRepository;

    @Autowired
    private ChatMessageRepository messageRepository;

    @Autowired
    private ConversationItemRepository itemRepository;

    @Autowired
    private ChatOutboxEventRepository outboxEventRepository;

    @Autowired
    private NotificationRepository notificationRepository;

    @Autowired
    private PlatformTransactionManager transactionManager;

    @Autowired
    private ObjectMapper objectMapper;

    @Test
    void saveAndLoadConversationParticipantsMessagesAttachmentsItemsAndJsonbRoundTrip() throws Exception {
        UUID buyerId = UUID.randomUUID();
        UUID sellerId = UUID.randomUUID();
        UUID productId = UUID.randomUUID();
        Instant t0 = Instant.now().truncatedTo(ChronoUnit.MICROS);

        // 1. Conversation
        Conversation conv = Conversation.openDirect(ChatChannelType.COMMERCE, buyerId, sellerId, t0);
        Conversation savedConv = conversationRepository.save(conv);
        assertThat(conversationRepository.findDirectConversation(ChatChannelType.COMMERCE, buyerId, sellerId))
                .isPresent()
                .get()
                .extracting(Conversation::getConversationId)
                .isEqualTo(savedConv.getConversationId());

        // 2. Participants
        ConversationParticipant buyerPart = ConversationParticipant.create(
                savedConv.getConversationId(), buyerId, ChatParticipantRole.BUYER, "Buyer An", null, t0);
        ConversationParticipant sellerPart = ConversationParticipant.create(
                savedConv.getConversationId(), sellerId, ChatParticipantRole.SELLER, "Shop Minh", "http://img/s.png", t0);
        participantRepository.saveAll(List.of(buyerPart, sellerPart));

        List<ConversationParticipant> loadedParts = participantRepository.findByConversationIds(List.of(savedConv.getConversationId()));
        assertThat(loadedParts).hasSize(2);

        // 3. Message with JSONB snapshot + attachment metadata
        String snapshotJson = """
                {"itemType":"PRODUCT","itemId":"%s","name":"Iphone 15 Pro","displayPrice":28990000,"currency":"VND"}
                """.formatted(productId).trim();
        AttachedItemSnapshot snapshot = new AttachedItemSnapshot(
                ChatItemType.PRODUCT, productId, null, "Iphone 15 Pro", snapshotJson);

        UUID msgId = UUID.randomUUID();
        ChatMessageAttachment att = ChatMessageAttachment.create(
                msgId, savedConv.getConversationId(), "chat_media_1", "proof.jpg",
                "http://localhost:9000/nexus-product-images/chat/proof.jpg", "image/jpeg", 123456L, 0, t0);
        ChatMessage msg = ChatMessage.createUserMessage(
                msgId, savedConv.getConversationId(), buyerId, ChatParticipantRole.BUYER,
                ChatMessageType.ITEM_SHARE, "Check this product", "cli-jsonb-1", snapshot, List.of(att), t0);
        messageRepository.save(msg);

        Optional<ChatMessage> reloadedMsg = messageRepository.findById(msgId);
        assertThat(reloadedMsg).isPresent();
        assertThat(reloadedMsg.get().getAttachments()).hasSize(1);
        assertThat(reloadedMsg.get().getAttachments().get(0).getFileName()).isEqualTo("proof.jpg");
        JsonNode parsedSnapshot = objectMapper.readTree(reloadedMsg.get().getAttachedItemSnapshot().snapshotJson());
        assertThat(parsedSnapshot.get("name").asText()).isEqualTo("Iphone 15 Pro");
        assertThat(parsedSnapshot.get("displayPrice").asLong()).isEqualTo(28990000L);

        // 4. Unique clientMessageId rejection
        ChatMessage duplicateClientMsg = ChatMessage.createUserMessage(
                UUID.randomUUID(), savedConv.getConversationId(), buyerId, ChatParticipantRole.BUYER,
                ChatMessageType.TEXT, "Retry dup", "cli-jsonb-1", null, List.of(), t0.plusSeconds(1));
        assertThatThrownBy(() -> messageRepository.save(duplicateClientMsg))
                .isInstanceOf(DataIntegrityViolationException.class);

        // 5. Item snapshot upsert with nullable variantId preserving first_shared_at
        Instant t1 = t0.plusSeconds(120);
        ConversationItem firstUpsert = itemRepository.upsertSharedItem(savedConv.getConversationId(), snapshot, buyerId, t0);
        assertThat(firstUpsert.getShareCount()).isEqualTo(1);
        assertThat(firstUpsert.getFirstSharedAt()).isEqualTo(t0);

        AttachedItemSnapshot updatedSnap = new AttachedItemSnapshot(
                ChatItemType.PRODUCT, productId, null, "Iphone 15 Pro Max",
                "{\"itemType\":\"PRODUCT\",\"name\":\"Iphone 15 Pro Max\",\"displayPrice\":30990000}");
        ConversationItem secondUpsert = itemRepository.upsertSharedItem(savedConv.getConversationId(), updatedSnap, sellerId, t1);
        assertThat(secondUpsert.getId()).isEqualTo(firstUpsert.getId());
        assertThat(secondUpsert.getShareCount()).isEqualTo(2);
        assertThat(secondUpsert.getFirstSharedAt()).isEqualTo(t0);
        assertThat(secondUpsert.getLastSharedAt()).isEqualTo(t1);
        assertThat(secondUpsert.getFirstSharedBy()).isEqualTo(buyerId);
        assertThat(secondUpsert.getLastSharedBy()).isEqualTo(sellerId);
    }

    @Test
    void outboxLeaseClaimMutualExclusionExpirationAndRetry() {
        UUID convId = UUID.randomUUID();
        UUID msgId = UUID.randomUUID();
        Instant t0 = Instant.now().truncatedTo(ChronoUnit.MICROS);

        ChatOutboxEvent pending = ChatOutboxEvent.createPending(
                convId, msgId, ChatOutboxEventType.CHAT_MESSAGE_CREATED,
                "{\"eventType\":\"CHAT_MESSAGE_CREATED\",\"messageId\":\"" + msgId + "\"}", t0);
        outboxEventRepository.save(pending);

        // Worker-1 claims for 30s lease
        Optional<ChatOutboxEvent> claimed1 = outboxEventRepository.claimForProcessing(
                pending.getEventId(), "worker-1", t0.plusSeconds(1), Duration.ofSeconds(30));
        assertThat(claimed1).isPresent();
        assertThat(claimed1.get().getStatus()).isEqualTo(ChatOutboxStatus.PROCESSING);

        // Worker-2 tries inside active lease -> rejected (empty)
        Optional<ChatOutboxEvent> claimedInsideLease = outboxEventRepository.claimForProcessing(
                pending.getEventId(), "worker-2", t0.plusSeconds(10), Duration.ofSeconds(30));
        assertThat(claimedInsideLease).isEmpty();

        // Worker-2 tries after lease expires (t0 + 40s) -> reclaims successfully
        Optional<ChatOutboxEvent> reclaimed = outboxEventRepository.claimForProcessing(
                pending.getEventId(), "worker-2", t0.plusSeconds(40), Duration.ofSeconds(30));
        assertThat(reclaimed).isPresent();
        assertThat(reclaimed.get().getClaimOwner()).isEqualTo("worker-2");

        // Release on STOMP failure -> back to PENDING with retry_count=1
        boolean released = outboxEventRepository.releaseForRetryOrFail(
                pending.getEventId(), "worker-2", "Temporary STOMP failure", t0.plusSeconds(41));
        assertThat(released).isTrue();
        ChatOutboxEvent afterRelease = outboxEventRepository.findById(pending.getEventId()).orElseThrow();
        assertThat(afterRelease.getStatus()).isEqualTo(ChatOutboxStatus.PENDING);
        assertThat(afterRelease.getRetryCount()).isEqualTo(1);
        assertThat(afterRelease.getClaimOwner()).isNull();

        // Batch claim after backoff window, then mark PUBLISHED
        List<ChatOutboxEvent> batch = outboxEventRepository.claimBatchForProcessing(
                "worker-3", t0.plusSeconds(60), Duration.ofSeconds(30), 10);
        assertThat(batch).extracting(ChatOutboxEvent::getEventId).contains(pending.getEventId());

        assertThat(outboxEventRepository.markPublished(pending.getEventId(), "worker-3", t0.plusSeconds(61))).isTrue();
        ChatOutboxEvent published = outboxEventRepository.findById(pending.getEventId()).orElseThrow();
        assertThat(published.getStatus()).isEqualTo(ChatOutboxStatus.PUBLISHED);
        assertThat(published.getPublishedAt()).isNotNull();
    }

    @Test
    void outboxConcurrentClaimStaleOwnerRejectionAndFailedTerminalState() throws Exception {
        UUID convId = UUID.randomUUID();
        UUID msgId = UUID.randomUUID();
        Instant t0 = Instant.now().truncatedTo(ChronoUnit.MICROS);

        ChatOutboxEvent event = ChatOutboxEvent.createPending(
                convId, msgId, ChatOutboxEventType.CHAT_MESSAGE_CREATED, "{\"event\":\"concurrent\"}", t0);
        outboxEventRepository.save(event);

        // 1. 4 concurrent workers try to claim the same pending event simultaneously
        int workers = 4;
        ExecutorService executor = Executors.newFixedThreadPool(workers);
        CountDownLatch ready = new CountDownLatch(workers);
        CountDownLatch start = new CountDownLatch(1);
        AtomicInteger claimedCount = new AtomicInteger();
        java.util.concurrent.atomic.AtomicReference<String> winningOwner = new java.util.concurrent.atomic.AtomicReference<>();

        try {
            List<Future<?>> futures = new java.util.ArrayList<>();
            for (int i = 0; i < workers; i++) {
                final String workerId = "worker-" + i;
                futures.add(executor.submit(() -> {
                    ready.countDown();
                    start.await();
                    Optional<ChatOutboxEvent> claimed = outboxEventRepository.claimForProcessing(
                            event.getEventId(), workerId, t0.plusSeconds(1), Duration.ofSeconds(30));
                    if (claimed.isPresent()) {
                        claimedCount.incrementAndGet();
                        winningOwner.set(workerId);
                    }
                    return null;
                }));
            }
            ready.await();
            start.countDown();
            for (Future<?> f : futures) {
                f.get();
            }
        } finally {
            executor.shutdownNow();
        }

        assertThat(claimedCount.get()).isEqualTo(1);
        String staleOwner = winningOwner.get();

        // 2. Lease expires at t0 + 35s -> reclaim-worker steals lease cleanly
        Optional<ChatOutboxEvent> reclaimed = outboxEventRepository.claimForProcessing(
                event.getEventId(), "reclaim-worker", t0.plusSeconds(35), Duration.ofSeconds(30));
        assertThat(reclaimed).isPresent();
        assertThat(reclaimed.get().getClaimOwner()).isEqualTo("reclaim-worker");

        // 3. Stale worker MUST NOT be able to markPublished OR release lease now owned by reclaim-worker
        assertThat(outboxEventRepository.markPublished(event.getEventId(), staleOwner, t0.plusSeconds(36))).isFalse();
        assertThat(outboxEventRepository.releaseForRetryOrFail(event.getEventId(), staleOwner, "stale error", t0.plusSeconds(36))).isFalse();

        ChatOutboxEvent stillOwnedByReclaimer = outboxEventRepository.findById(event.getEventId()).orElseThrow();
        assertThat(stillOwnedByReclaimer.getStatus()).isEqualTo(ChatOutboxStatus.PROCESSING);
        assertThat(stillOwnedByReclaimer.getClaimOwner()).isEqualTo("reclaim-worker");

        // 4. Exhaust retries -> reaches FAILED and cannot be reclaimed automatically
        Instant cursor = t0.plusSeconds(37);
        String currentOwner = "reclaim-worker";
        for (int attempt = 1; attempt <= ChatOutboxEvent.MAX_RETRIES; attempt++) {
            assertThat(outboxEventRepository.releaseForRetryOrFail(event.getEventId(), currentOwner, "err-" + attempt, cursor)).isTrue();
            ChatOutboxEvent reloaded = outboxEventRepository.findById(event.getEventId()).orElseThrow();
            if (attempt < ChatOutboxEvent.MAX_RETRIES) {
                assertThat(reloaded.getStatus()).isEqualTo(ChatOutboxStatus.PENDING);
                // Cannot be claimed before nextRetryAt backoff expires
                assertThat(outboxEventRepository.claimForProcessing(
                        event.getEventId(), "eager-worker", cursor, Duration.ofSeconds(30))).isEmpty();
                cursor = reloaded.getNextRetryAt().plusSeconds(1);
                currentOwner = "retry-worker-" + attempt;
                assertThat(outboxEventRepository.claimForProcessing(
                        event.getEventId(), currentOwner, cursor, Duration.ofSeconds(30))).isPresent();
            } else {
                assertThat(reloaded.getStatus()).isEqualTo(ChatOutboxStatus.FAILED);
                assertThat(reloaded.getRetryCount()).isEqualTo(ChatOutboxEvent.MAX_RETRIES);
            }
        }

        // FAILED event must never be claimed automatically
        assertThat(outboxEventRepository.claimForProcessing(
                event.getEventId(), "post-fail-worker", cursor.plusSeconds(3600), Duration.ofSeconds(30))).isEmpty();
        assertThat(outboxEventRepository.claimBatchForProcessing(
                "post-fail-worker", cursor.plusSeconds(3600), Duration.ofSeconds(30), 20))
                .extracting(ChatOutboxEvent::getEventId)
                .doesNotContain(event.getEventId());
    }

    @Test
    void sharedItems_nonNullVariantsDistinctnessAndConcurrentUpsertConsistency() throws Exception {
        UUID buyerId = UUID.randomUUID();
        UUID sellerId = UUID.randomUUID();
        UUID productId = UUID.randomUUID();
        UUID variantA = UUID.randomUUID();
        UUID variantB = UUID.randomUUID();
        Instant t0 = Instant.now().truncatedTo(ChronoUnit.MICROS);

        Conversation conv = conversationRepository.save(Conversation.openDirect(ChatChannelType.COMMERCE, buyerId, sellerId, t0));

        // 1. Same productId with null variant, variantA, and variantB produce 3 distinct rows
        AttachedItemSnapshot baseSnap = new AttachedItemSnapshot(
                ChatItemType.PRODUCT, productId, null, "Camera Body", "{\"variant\":null}");
        AttachedItemSnapshot varASnap = new AttachedItemSnapshot(
                ChatItemType.PRODUCT, productId, variantA, "Camera Body - Black", "{\"variant\":\"Black\"}");
        AttachedItemSnapshot varBSnap = new AttachedItemSnapshot(
                ChatItemType.PRODUCT, productId, variantB, "Camera Body - Silver", "{\"variant\":\"Silver\"}");

        itemRepository.upsertSharedItem(conv.getConversationId(), baseSnap, buyerId, t0);
        itemRepository.upsertSharedItem(conv.getConversationId(), varASnap, buyerId, t0.plusSeconds(1));
        itemRepository.upsertSharedItem(conv.getConversationId(), varBSnap, buyerId, t0.plusSeconds(2));

        List<ConversationItem> allDistinct = itemRepository.findByConversationIdOrderByLastSharedAtDesc(conv.getConversationId());
        assertThat(allDistinct).hasSize(3);

        // 2. Concurrent upsert on variantA across 4 threads preserves firstSharedAt and increments shareCount accurately
        int threads = 4;
        ExecutorService executor = Executors.newFixedThreadPool(threads);
        CountDownLatch ready = new CountDownLatch(threads);
        CountDownLatch start = new CountDownLatch(1);
        Instant tConcurrent = t0.plusSeconds(60);

        try {
            List<Future<?>> futures = new java.util.ArrayList<>();
            for (int i = 0; i < threads; i++) {
                final Instant sharedTs = tConcurrent.plusSeconds(i);
                final UUID sharer = (i % 2 == 0) ? buyerId : sellerId;
                futures.add(executor.submit(() -> {
                    ready.countDown();
                    start.await();
                    AttachedItemSnapshot reshare = new AttachedItemSnapshot(
                            ChatItemType.PRODUCT, productId, variantA, "Camera Body - Black v2", "{\"variant\":\"Black\",\"v\":2}");
                    itemRepository.upsertSharedItem(conv.getConversationId(), reshare, sharer, sharedTs);
                    return null;
                }));
            }
            ready.await();
            start.countDown();
            for (Future<?> f : futures) {
                f.get();
            }
        } finally {
            executor.shutdownNow();
        }

        List<ConversationItem> afterConcurrent = itemRepository.findByConversationIdOrderByLastSharedAtDesc(conv.getConversationId());
        assertThat(afterConcurrent).hasSize(3);
        ConversationItem updatedVariantA = afterConcurrent.stream()
                .filter(it -> variantA.equals(it.getVariantId()))
                .findFirst()
                .orElseThrow();
        assertThat(updatedVariantA.getNormalizedVariantId()).isEqualTo(variantA);
        assertThat(updatedVariantA.getShareCount()).isEqualTo(1 + threads);
        assertThat(updatedVariantA.getFirstSharedAt()).isEqualTo(t0.plusSeconds(1));
        assertThat(updatedVariantA.getLastSharedAt()).isEqualTo(tConcurrent.plusSeconds(threads - 1));
    }

    @Test
    void concurrentDuplicateConversationCreation_onlyOneRowPersisted() throws Exception {
        UUID buyerId = UUID.randomUUID();
        UUID sellerId = UUID.randomUUID();
        int threads = 4;
        ExecutorService executor = Executors.newFixedThreadPool(threads);
        CountDownLatch ready = new CountDownLatch(threads);
        CountDownLatch start = new CountDownLatch(1);
        AtomicInteger successCount = new AtomicInteger();
        AtomicInteger duplicateViolationCount = new AtomicInteger();

        try {
            List<Future<?>> futures = new java.util.ArrayList<>();
            for (int i = 0; i < threads; i++) {
                futures.add(executor.submit(() -> {
                    ready.countDown();
                    start.await();
                    TransactionTemplate tx = new TransactionTemplate(transactionManager);
                    tx.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
                    try {
                        tx.executeWithoutResult(status -> conversationRepository.save(
                                Conversation.openDirect(ChatChannelType.AUCTION, buyerId, sellerId, Instant.now())));
                        successCount.incrementAndGet();
                    } catch (DataIntegrityViolationException ex) {
                        duplicateViolationCount.incrementAndGet();
                    }
                    return null;
                }));
            }
            ready.await();
            start.countDown();
            for (Future<?> f : futures) {
                f.get();
            }
        } finally {
            executor.shutdownNow();
        }

        assertThat(successCount.get()).isEqualTo(1);
        assertThat(duplicateViolationCount.get()).isEqualTo(threads - 1);
        assertThat(conversationRepository.findDirectConversation(ChatChannelType.AUCTION, buyerId, sellerId)).isPresent();
    }

    @Test
    void transactionRollback_rollsBackBothMessageAndOutboxAndPreservesNotificationPersistence() {
        UUID buyerId = UUID.randomUUID();
        UUID sellerId = UUID.randomUUID();
        Instant now = Instant.now().truncatedTo(ChronoUnit.MICROS);
        Conversation conv = conversationRepository.save(Conversation.openDirect(ChatChannelType.COMMERCE, buyerId, sellerId, now));

        UUID rolledBackMsgId = UUID.randomUUID();
        UUID rolledBackEventId;
        ChatOutboxEvent outbox = ChatOutboxEvent.createPending(
                conv.getConversationId(), rolledBackMsgId, ChatOutboxEventType.CHAT_MESSAGE_CREATED, "{\"test\":true}", now);
        rolledBackEventId = outbox.getEventId();

        TransactionTemplate tx = new TransactionTemplate(transactionManager);
        assertThatThrownBy(() -> tx.executeWithoutResult(status -> {
            ChatMessage msg = ChatMessage.createUserMessage(
                    rolledBackMsgId, conv.getConversationId(), buyerId, ChatParticipantRole.BUYER,
                    ChatMessageType.TEXT, "Will rollback", "cli-rb-1", null, List.of(), now);
            messageRepository.save(msg);
            outboxEventRepository.save(outbox);
            throw new IllegalStateException("Simulated failure");
        })).isInstanceOf(IllegalStateException.class);

        assertThat(messageRepository.findById(rolledBackMsgId)).isEmpty();
        assertThat(outboxEventRepository.findById(rolledBackEventId)).isEmpty();

        // Regression: existing Notification persistence still works identically
        UUID userId = UUID.randomUUID();
        Notification savedNotif = notificationRepository.save(Notification.builder()
                .userId(userId)
                .type(NotificationType.WELCOME)
                .title("Welcome")
                .content("Hello")
                .audience(NotificationAudience.BUYER)
                .isMandatory(true)
                .isRead(false)
                .createdAt(now)
                .build());
        assertThat(notificationRepository.findById(savedNotif.getId())).isPresent();
    }

    @Test
    void cursorPagination_tieBreaksIdenticalTimestampsDeterministically() {
        UUID buyerId = UUID.randomUUID();
        UUID sellerId = UUID.randomUUID();
        Instant t0 = Instant.parse("2026-11-17T12:00:00Z");
        Conversation conv = conversationRepository.save(Conversation.openDirect(ChatChannelType.COMMERCE, buyerId, sellerId, t0));

        // Insert 3 messages with identical created_at timestamp
        UUID idA = UUID.fromString("00000000-0000-4000-8000-000000000001");
        UUID idB = UUID.fromString("00000000-0000-4000-8000-000000000002");
        UUID idC = UUID.fromString("00000000-0000-4000-8000-000000000003");
        messageRepository.save(ChatMessage.createUserMessage(
                idA, conv.getConversationId(), buyerId, ChatParticipantRole.BUYER,
                ChatMessageType.TEXT, "msg-1", "cli-cur-1", null, List.of(), t0));
        messageRepository.save(ChatMessage.createUserMessage(
                idB, conv.getConversationId(), buyerId, ChatParticipantRole.BUYER,
                ChatMessageType.TEXT, "msg-2", "cli-cur-2", null, List.of(), t0));
        messageRepository.save(ChatMessage.createUserMessage(
                idC, conv.getConversationId(), buyerId, ChatParticipantRole.BUYER,
                ChatMessageType.TEXT, "msg-3", "cli-cur-3", null, List.of(), t0));

        List<ChatMessage> page1 = messageRepository.findHistoryBeforeCursor(conv.getConversationId(), null, null, 2);
        assertThat(page1).extracting(ChatMessage::getMessageId).containsExactly(idC, idB);

        ChatMessage cursor = page1.get(page1.size() - 1);
        List<ChatMessage> page2 = messageRepository.findHistoryBeforeCursor(
                conv.getConversationId(), cursor.getCreatedAt(), cursor.getMessageId(), 2);
        assertThat(page2).extracting(ChatMessage::getMessageId).containsExactly(idA);
    }
}
