package com.nexus.notification.chat.application.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.nexus.notification.chat.application.dto.event.ChatMessageWsEvent;
import com.nexus.notification.chat.application.dto.event.ChatMessageWsEvent.ChatAttachmentWsDto;
import com.nexus.notification.chat.application.dto.event.ChatReadReceiptWsEvent;
import com.nexus.notification.chat.application.port.out.ChatRealtimePushPort;
import com.nexus.notification.chat.application.port.out.DisputeClientPort;
import com.nexus.notification.chat.application.port.out.DisputeClientPort.DisputeSnapshot;
import com.nexus.notification.chat.application.port.out.UserAuthorizationClientPort;
import com.nexus.notification.chat.application.port.out.UserAuthorizationClientPort.UserAuthorizationSnapshot;
import com.nexus.notification.chat.domain.model.ChatChannelType;
import com.nexus.notification.chat.domain.model.ChatMessageType;
import com.nexus.notification.chat.domain.model.ChatOutboxEvent;
import com.nexus.notification.chat.domain.model.ChatOutboxEventType;
import com.nexus.notification.chat.domain.model.ChatOutboxStatus;
import com.nexus.notification.chat.domain.model.ChatParticipantRole;
import com.nexus.notification.chat.domain.model.ChatSenderRole;
import com.nexus.notification.chat.domain.model.Conversation;
import com.nexus.notification.chat.domain.model.ConversationParticipant;
import com.nexus.notification.chat.domain.repository.ChatOutboxEventRepository;
import com.nexus.notification.chat.domain.repository.ConversationParticipantRepository;
import com.nexus.notification.chat.domain.repository.ConversationRepository;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicBoolean;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * Crash-consistent lease-based chat outbox dispatcher shared by both the
 * AFTER_COMMIT fast-path listener and periodic polling relay worker.
 * Never holds DB transactions/locks while performing User/Commerce live authorization HTTP calls
 * or STOMP broker publishing; only marks PUBLISHED strictly AFTER publish succeeds.
 */
@Service
public class ChatOutboxDispatcherService {

    private static final Logger log = LoggerFactory.getLogger(ChatOutboxDispatcherService.class);

    private final ChatOutboxEventRepository outboxEventRepository;
    private final ConversationRepository conversationRepository;
    private final ConversationParticipantRepository participantRepository;
    private final UserAuthorizationClientPort userAuthorizationClient;
    private final DisputeClientPort disputeClient;
    private final ChatRealtimePushPort realtimePushPort;
    private final ObjectMapper objectMapper;
    private final TransactionTemplate transactionTemplate;
    private final Clock clock;
    private final String instanceId;
    private final int batchSize;
    private final Duration leaseDuration;
    private final AtomicBoolean shuttingDown = new AtomicBoolean(false);

    @Autowired
    public ChatOutboxDispatcherService(
            ChatOutboxEventRepository outboxEventRepository,
            ConversationRepository conversationRepository,
            ConversationParticipantRepository participantRepository,
            UserAuthorizationClientPort userAuthorizationClient,
            DisputeClientPort disputeClient,
            ChatRealtimePushPort realtimePushPort,
            ObjectMapper objectMapper,
            TransactionTemplate transactionTemplate,
            @Value("${nexus.chat.outbox.batch-size:50}") int batchSize,
            @Value("${nexus.chat.outbox.lease-seconds:30}") long leaseSeconds
    ) {
        this(
                outboxEventRepository,
                conversationRepository,
                participantRepository,
                userAuthorizationClient,
                disputeClient,
                realtimePushPort,
                objectMapper,
                transactionTemplate,
                Clock.systemUTC(),
                "notif-outbox-" + UUID.randomUUID().toString().substring(0, 8),
                batchSize,
                Duration.ofSeconds(Math.max(5L, leaseSeconds))
        );
    }

    public ChatOutboxDispatcherService(
            ChatOutboxEventRepository outboxEventRepository,
            ConversationRepository conversationRepository,
            ConversationParticipantRepository participantRepository,
            UserAuthorizationClientPort userAuthorizationClient,
            DisputeClientPort disputeClient,
            ChatRealtimePushPort realtimePushPort,
            ObjectMapper objectMapper,
            TransactionTemplate transactionTemplate,
            Clock clock,
            String instanceId,
            int batchSize,
            Duration leaseDuration
    ) {
        this.outboxEventRepository = outboxEventRepository;
        this.conversationRepository = conversationRepository;
        this.participantRepository = participantRepository;
        this.userAuthorizationClient = userAuthorizationClient;
        this.disputeClient = disputeClient;
        this.realtimePushPort = realtimePushPort;
        this.objectMapper = objectMapper;
        this.transactionTemplate = transactionTemplate;
        this.clock = clock != null ? clock : Clock.systemUTC();
        this.instanceId = (instanceId != null && !instanceId.isBlank()) ? instanceId : "chat-outbox-worker";
        this.batchSize = Math.max(1, batchSize);
        this.leaseDuration = leaseDuration != null ? leaseDuration : ChatOutboxEvent.DEFAULT_LEASE_DURATION;
    }

    public void initiateShutdown() {
        shuttingDown.set(true);
    }

    public void dispatchSingleAfterCommit(UUID eventId) {
        if (shuttingDown.get() || eventId == null) {
            return;
        }
        assertNoActiveTransaction("dispatchSingleAfterCommit");
        String claimOwner = newClaimOwner("fast");
        Optional<ChatOutboxEvent> claimedOpt = outboxEventRepository.claimForProcessing(
                eventId, claimOwner, clock.instant(), leaseDuration);
        claimedOpt.ifPresent(event -> processClaimedEvent(event, claimOwner));
    }

    public int pollAndDispatchBatch() {
        if (shuttingDown.get()) {
            return 0;
        }
        assertNoActiveTransaction("pollAndDispatchBatch");
        String claimOwner = newClaimOwner("poll");
        List<ChatOutboxEvent> claimed = outboxEventRepository.claimBatchForProcessing(
                claimOwner, clock.instant(), leaseDuration, batchSize);
        if (claimed.isEmpty()) {
            return 0;
        }

        int processed = 0;
        for (ChatOutboxEvent event : claimed) {
            if (shuttingDown.get()) {
                log.info("Outbox dispatcher shutting down; deferring remaining {} claimed events to lease expiry",
                        claimed.size() - processed);
                break;
            }
            if (event.getRetryCount() > 0 || event.getLeaseUntil() != null) {
                log.debug("Processing claimed chat outbox eventId={} type={} retryCount={}",
                        event.getEventId(), event.getEventType(), event.getRetryCount());
            }
            processClaimedEvent(event, claimOwner);
            processed++;
        }

        logStatusSnapshot();
        return processed;
    }

    void processClaimedEvent(ChatOutboxEvent event, String claimOwner) {
        assertNoActiveTransaction("processClaimedEvent");
        long startNanos = System.nanoTime();

        ParsedOutboxPayload parsed;
        try {
            parsed = parseAndValidatePayload(event);
        } catch (PermanentPayloadException ex) {
            log.warn("Permanent payload error on chat outbox eventId={}: marking FAILED", event.getEventId());
            outboxEventRepository.markPermanentFailed(event.getEventId(), claimOwner, sanitizeError(ex));
            return;
        }

        try {
            ConversationParticipantSnapshot snapshot = transactionTemplate.execute(tx -> {
                Optional<Conversation> convOpt = conversationRepository.findById(event.getConversationId());
                if (convOpt.isEmpty()) {
                    return null;
                }
                List<ConversationParticipant> active = participantRepository.findByConversationId(event.getConversationId())
                        .stream()
                        .filter(ConversationParticipant::isActive)
                        .toList();
                return new ConversationParticipantSnapshot(convOpt.get(), active);
            });

            if (snapshot == null) {
                log.warn("Conversation not found for chat outbox eventId={}: marking FAILED", event.getEventId());
                outboxEventRepository.markPermanentFailed(event.getEventId(), claimOwner, "Conversation not found");
                return;
            }

            List<UUID> recipients = resolveAuthorizedRecipientsOutsideTx(snapshot.conversation(), snapshot.activeParticipants());

            for (UUID recipientId : recipients) {
                if (parsed.messageEvent() != null) {
                    realtimePushPort.pushChatMessage(recipientId, parsed.messageEvent());
                } else {
                    realtimePushPort.pushReadReceipt(recipientId, parsed.readEvent());
                }
            }

            boolean acknowledged = outboxEventRepository.markPublished(event.getEventId(), claimOwner, clock.instant());
            long elapsedMs = (System.nanoTime() - startNanos) / 1_000_000L;
            if (acknowledged) {
                log.debug("Published chat outbox eventId={} type={} recipients={} retryCount={} latencyMs={}",
                        event.getEventId(), event.getEventType(), recipients.size(), event.getRetryCount(), elapsedMs);
            } else {
                log.warn("Outbox markPublished lost lease ownership for eventId={} claimOwner={}",
                        event.getEventId(), claimOwner);
            }
        } catch (RuntimeException ex) {
            log.warn("Delivery deferred for chat outbox eventId={} type={} retryCount={} reason={}",
                    event.getEventId(), event.getEventType(), event.getRetryCount(), sanitizeError(ex));
            outboxEventRepository.releaseForRetryOrFail(
                    event.getEventId(), claimOwner, sanitizeError(ex), clock.instant());
        }
    }

    private List<UUID> resolveAuthorizedRecipientsOutsideTx(
            Conversation conversation,
            List<ConversationParticipant> activeParticipants
    ) {
        if (activeParticipants.isEmpty()) {
            return List.of();
        }
        assertNoActiveTransaction("resolveAuthorizedRecipientsOutsideTx");

        Set<UUID> authorized = new LinkedHashSet<>();
        if (conversation.getChannelType() != ChatChannelType.COMPLAINT) {
            for (ConversationParticipant p : activeParticipants) {
                if (!p.getParticipantRole().isStaffParticipant() && conversation.isParticipantIdentity(p.getUserId())) {
                    authorized.add(p.getUserId());
                }
            }
            return List.copyOf(authorized);
        }

        // COMPLAINT channel: Buyer/Seller authorized directly; active Staff must pass live User + Commerce verification
        List<ConversationParticipant> activeStaff = new ArrayList<>();
        for (ConversationParticipant p : activeParticipants) {
            if (!p.getParticipantRole().isStaffParticipant() && conversation.isParticipantIdentity(p.getUserId())) {
                authorized.add(p.getUserId());
            } else if (p.getParticipantRole().isStaffParticipant()) {
                activeStaff.add(p);
            }
        }

        if (activeStaff.isEmpty()) {
            return List.copyOf(authorized);
        }

        // Fail-closed if Commerce or User Service unavailable -> throws exception BEFORE any STOMP frame sent
        String disputeKey = resolveDisputeKey(conversation);
        DisputeSnapshot dispute = disputeClient.getDispute(disputeKey);
        List<UUID> revokedStaffIds = new ArrayList<>();

        for (ConversationParticipant staff : activeStaff) {
            UUID staffUserId = staff.getUserId();
            Optional<UserAuthorizationSnapshot> authOpt = userAuthorizationClient.getUserAuthorization(staffUserId);
            boolean eligibleActiveAdmin = authOpt.isPresent() && authOpt.get().isEligibleActiveAdmin();
            boolean assignedInCommerce = dispute.isAssignedAdmin(staffUserId);

            if (eligibleActiveAdmin && assignedInCommerce) {
                authorized.add(staffUserId);
            } else {
                revokedStaffIds.add(staffUserId);
            }
        }

        if (!revokedStaffIds.isEmpty()) {
            Instant now = clock.instant();
            transactionTemplate.executeWithoutResult(tx -> {
                for (UUID revokedId : revokedStaffIds) {
                    participantRepository.deactivateStaffParticipantsByConversationIdsAndUserId(
                            List.of(conversation.getConversationId()), revokedId, now);
                }
            });
        }

        return List.copyOf(authorized);
    }

    private ParsedOutboxPayload parseAndValidatePayload(ChatOutboxEvent event) {
        if (event.getEventType() == null || event.getPayloadJson() == null || event.getPayloadJson().isBlank()) {
            throw new PermanentPayloadException("Missing eventType or payload");
        }
        JsonNode root;
        try {
            root = objectMapper.readTree(event.getPayloadJson());
        } catch (Exception ex) {
            throw new PermanentPayloadException("Malformed outbox JSON: " + ex.getClass().getSimpleName());
        }
        if (root == null || !root.isObject()) {
            throw new PermanentPayloadException("Outbox payload is not a JSON object");
        }

        switch (event.getEventType()) {
            case CHAT_MESSAGE_CREATED -> {
                UUID eventId = requireUuid(root, "eventId", event.getEventId());
                UUID convId = requireUuid(root, "conversationId", event.getConversationId());
                if (!convId.equals(event.getConversationId())) {
                    throw new PermanentPayloadException("Mismatched conversationId in CHAT_MESSAGE_CREATED");
                }
                UUID messageId = requireUuid(root, "messageId", event.getMessageId());
                String clientMessageId = requireText(root, "clientMessageId");
                UUID senderId = requireUuid(root, "senderId", null);
                ChatSenderRole senderRole = ChatSenderRole.valueOf(requireText(root, "senderRole"));
                ChatMessageType messageType = ChatMessageType.valueOf(requireText(root, "messageType"));
                ChatChannelType channelType = ChatChannelType.valueOf(requireText(root, "channelType"));
                String content = root.hasNonNull("content") ? root.get("content").asText() : null;
                Instant createdAt = Instant.parse(requireText(root, "createdAt"));
                long seq = root.path("seq").asLong(0L);
                JsonNode attachedSnapshot = root.has("attachedItemSnapshot") && !root.get("attachedItemSnapshot").isNull()
                        ? root.get("attachedItemSnapshot")
                        : null;

                List<ChatAttachmentWsDto> attachments = new ArrayList<>();
                JsonNode attArray = root.get("attachments");
                if (attArray != null && attArray.isArray()) {
                    for (JsonNode attNode : attArray) {
                        attachments.add(new ChatAttachmentWsDto(
                                requireUuid(attNode, "attachmentId", null),
                                requireText(attNode, "fileName"),
                                requireText(attNode, "fileUrl"),
                                requireText(attNode, "contentType"),
                                attNode.path("fileSizeBytes").asLong(),
                                attNode.path("sortOrder").asInt(0)
                        ));
                    }
                }
                ChatMessageWsEvent msgEvent = new ChatMessageWsEvent(
                        eventId,
                        ChatOutboxEventType.CHAT_MESSAGE_CREATED.name(),
                        convId,
                        channelType,
                        messageId,
                        clientMessageId,
                        senderId,
                        senderRole,
                        messageType,
                        content,
                        attachments,
                        attachedSnapshot,
                        createdAt,
                        seq
                );
                return new ParsedOutboxPayload(msgEvent, null);
            }
            case CHAT_CONVERSATION_READ -> {
                UUID eventId = requireUuid(root, "eventId", event.getEventId());
                UUID convId = requireUuid(root, "conversationId", event.getConversationId());
                if (!convId.equals(event.getConversationId())) {
                    throw new PermanentPayloadException("Mismatched conversationId in CHAT_CONVERSATION_READ");
                }
                UUID userId = requireUuid(root, "userId", null);
                ChatParticipantRole participantRole = ChatParticipantRole.valueOf(requireText(root, "participantRole"));
                Instant lastReadAt = Instant.parse(requireText(root, "lastReadAt"));
                UUID lastReadMessageId = requireUuid(root, "lastReadMessageId", event.getMessageId());

                ChatReadReceiptWsEvent readEvent = new ChatReadReceiptWsEvent(
                        eventId,
                        ChatOutboxEventType.CHAT_CONVERSATION_READ.name(),
                        convId,
                        userId,
                        participantRole,
                        lastReadAt,
                        lastReadMessageId
                );
                return new ParsedOutboxPayload(null, readEvent);
            }
            default -> throw new PermanentPayloadException("Unsupported eventType: " + event.getEventType());
        }
    }

    private void logStatusSnapshot() {
        try {
            Map<ChatOutboxStatus, Long> counts = outboxEventRepository.countByStatus();
            long pending = counts.getOrDefault(ChatOutboxStatus.PENDING, 0L);
            long processing = counts.getOrDefault(ChatOutboxStatus.PROCESSING, 0L);
            long failed = counts.getOrDefault(ChatOutboxStatus.FAILED, 0L);
            if (pending > 0 || processing > 0 || failed > 0) {
                log.info("Chat outbox metrics pending={} processing={} published={} failed={}",
                        pending,
                        processing,
                        counts.getOrDefault(ChatOutboxStatus.PUBLISHED, 0L),
                        failed);
            }
        } catch (RuntimeException ignored) {
        }
    }

    private String newClaimOwner(String mode) {
        return instanceId + ":" + mode + ":" + Thread.currentThread().threadId()
                + ":" + UUID.randomUUID().toString().substring(0, 8);
    }

    private static String resolveDisputeKey(Conversation conversation) {
        if (conversation.getDisputeCode() != null && !conversation.getDisputeCode().isBlank()) {
            return conversation.getDisputeCode().trim();
        }
        if (conversation.getDisputeId() != null) {
            return conversation.getDisputeId().toString();
        }
        throw new IllegalStateException("COMPLAINT conversation missing dispute identifier");
    }

    private static UUID requireUuid(JsonNode node, String field, UUID fallback) {
        if (node.hasNonNull(field)) {
            try {
                return UUID.fromString(node.get(field).asText());
            } catch (IllegalArgumentException ex) {
                throw new PermanentPayloadException("Invalid UUID for field " + field);
            }
        }
        if (fallback != null) {
            return fallback;
        }
        throw new PermanentPayloadException("Missing required UUID field " + field);
    }

    private static String requireText(JsonNode node, String field) {
        if (!node.hasNonNull(field) || node.get(field).asText().isBlank()) {
            throw new PermanentPayloadException("Missing required text field " + field);
        }
        return node.get(field).asText();
    }

    private static String sanitizeError(Throwable ex) {
        String msg = ex.getMessage();
        String combined = ex.getClass().getSimpleName() + (msg != null ? ": " + msg : "");
        return combined.length() <= 500 ? combined : combined.substring(0, 500);
    }

    private static void assertNoActiveTransaction(String op) {
        if (TransactionSynchronizationManager.isActualTransactionActive()) {
            throw new IllegalStateException(op + " must not run inside an active DB transaction");
        }
    }

    private record ConversationParticipantSnapshot(
            Conversation conversation,
            List<ConversationParticipant> activeParticipants
    ) {
    }

    private record ParsedOutboxPayload(
            ChatMessageWsEvent messageEvent,
            ChatReadReceiptWsEvent readEvent
    ) {
    }

    private static final class PermanentPayloadException extends RuntimeException {
        PermanentPayloadException(String message) {
            super(message);
        }
    }
}
