package com.nexus.notification.chat.application.service;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.nexus.common.exception.BusinessException;
import com.nexus.notification.chat.application.dto.event.ChatOutboxCreatedInternalEvent;
import com.nexus.notification.chat.application.dto.request.MarkConversationReadRequest;
import com.nexus.notification.chat.application.dto.response.MarkConversationReadResponse;
import com.nexus.notification.chat.application.port.in.ChatReadUseCase;
import com.nexus.notification.chat.application.service.ChatMembershipVerifier.VerifiedMembership;
import com.nexus.notification.chat.domain.exception.ChatErrorCode;
import com.nexus.notification.chat.domain.model.ChatChannelType;
import com.nexus.notification.chat.domain.model.ChatMessage;
import com.nexus.notification.chat.domain.model.ChatOutboxEvent;
import com.nexus.notification.chat.domain.model.ChatOutboxEventType;
import com.nexus.notification.chat.domain.model.ChatOutboxStatus;
import com.nexus.notification.chat.domain.model.ChatParticipantRole;
import com.nexus.notification.chat.domain.model.Conversation;
import com.nexus.notification.chat.domain.model.ConversationParticipant;
import com.nexus.notification.chat.domain.repository.ChatMessageRepository;
import com.nexus.notification.chat.domain.repository.ChatOutboxEventRepository;
import com.nexus.notification.chat.domain.repository.ConversationParticipantRepository;
import com.nexus.notification.chat.domain.repository.ConversationParticipantRepository.ReadWatermarkUpdateResult;
import com.nexus.notification.chat.domain.repository.ConversationRepository;
import java.time.Clock;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * Phase F application service for API 6: Concurrency-Safe Read Receipts & Unread Watermark.
 * Executes live COMPLAINT staff verification strictly outside DB transactions and acquires
 * the conversation lock in identical order to SendMessage before atomically advancing the watermark
 * and persisting a PENDING CHAT_CONVERSATION_READ outbox event when the watermark advances.
 */
@Service
public class ChatReadServiceImpl implements ChatReadUseCase {

    private final ConversationRepository conversationRepository;
    private final ConversationParticipantRepository participantRepository;
    private final ChatMessageRepository messageRepository;
    private final ChatOutboxEventRepository outboxEventRepository;
    private final ChatMembershipVerifier membershipVerifier;
    private final ObjectMapper objectMapper;
    private final TransactionTemplate transactionTemplate;
    private final Clock clock;
    private ApplicationEventPublisher applicationEventPublisher;

    @Autowired(required = false)
    public void setApplicationEventPublisher(ApplicationEventPublisher applicationEventPublisher) {
        this.applicationEventPublisher = applicationEventPublisher;
    }

    @Autowired
    public ChatReadServiceImpl(
            ConversationRepository conversationRepository,
            ConversationParticipantRepository participantRepository,
            ChatMessageRepository messageRepository,
            ChatOutboxEventRepository outboxEventRepository,
            ChatMembershipVerifier membershipVerifier,
            ObjectMapper objectMapper,
            TransactionTemplate transactionTemplate
    ) {
        this(
                conversationRepository,
                participantRepository,
                messageRepository,
                outboxEventRepository,
                membershipVerifier,
                objectMapper,
                transactionTemplate,
                Clock.systemUTC()
        );
    }

    public ChatReadServiceImpl(
            ConversationRepository conversationRepository,
            ConversationParticipantRepository participantRepository,
            ChatMessageRepository messageRepository,
            ChatOutboxEventRepository outboxEventRepository,
            ChatMembershipVerifier membershipVerifier,
            ObjectMapper objectMapper,
            TransactionTemplate transactionTemplate,
            Clock clock
    ) {
        this.conversationRepository = conversationRepository;
        this.participantRepository = participantRepository;
        this.messageRepository = messageRepository;
        this.outboxEventRepository = outboxEventRepository;
        this.membershipVerifier = membershipVerifier;
        this.objectMapper = objectMapper;
        this.transactionTemplate = transactionTemplate;
        this.clock = clock != null ? clock : Clock.systemUTC();
    }

    @Override
    public MarkConversationReadResponse markConversationAsRead(
            UUID callerId,
            UUID conversationId,
            MarkConversationReadRequest request
    ) {
        if (TransactionSynchronizationManager.isActualTransactionActive()) {
            throw new IllegalStateException("markConversationAsRead must not run inside an outer DB transaction");
        }
        if (callerId == null) {
            throw new BusinessException(ChatErrorCode.CHAT_FORBIDDEN);
        }
        if (conversationId == null) {
            throw new BusinessException(ChatErrorCode.CHAT_CONVERSATION_NOT_FOUND);
        }

        // Step 1: Pre-transaction active membership & live COMPLAINT staff check (outside DB TX)
        VerifiedMembership membership = membershipVerifier.verifyActiveMembershipAndLiveAccess(conversationId, callerId);

        UUID requestedMessageId = request != null ? request.lastReadMessageId() : null;

        // Step 2: Acquire consistent lock order (chat_conversations FOR UPDATE) + atomic watermark recount + outbox
        return transactionTemplate.execute(tx ->
                markAsReadInsideLockedTx(conversationId, callerId, membership.resolvedRole(), requestedMessageId));
    }

    private MarkConversationReadResponse markAsReadInsideLockedTx(
            UUID conversationId,
            UUID callerId,
            ChatParticipantRole verifiedRole,
            UUID requestedMessageId
    ) {
        Conversation lockedConversation = conversationRepository.findByIdForUpdate(conversationId)
                .orElseThrow(() -> new BusinessException(ChatErrorCode.CHAT_CONVERSATION_NOT_FOUND));

        Optional<ChatMessage> targetMessageOpt = requestedMessageId != null
                ? messageRepository.findActiveByMessageIdAndConversationId(requestedMessageId, conversationId)
                : messageRepository.findLatestActiveMessage(conversationId);

        if (requestedMessageId != null && targetMessageOpt.isEmpty()) {
            throw new BusinessException(
                    ChatErrorCode.CHAT_INVALID_DOMAIN_STATE,
                    "Tin nhắn mốc đã đọc không tồn tại trong cuộc hội thoại này"
            );
        }

        // Empty conversation with no messages yet: verify active membership inside locked TX and return idempotently
        if (targetMessageOpt.isEmpty()) {
            ConversationParticipant activeParticipant = participantRepository
                    .findByConversationIdAndUserId(conversationId, callerId)
                    .filter(ConversationParticipant::isActive)
                    .orElseThrow(() -> new BusinessException(ChatErrorCode.CHAT_FORBIDDEN));
            return new MarkConversationReadResponse(
                    conversationId,
                    callerId,
                    activeParticipant.getLastReadAt(),
                    activeParticipant.getLastReadMessageId(),
                    Math.max(0, activeParticipant.getUnreadCount())
            );
        }

        ChatMessage targetMessage = targetMessageOpt.get();
        Instant now = clock.instant().truncatedTo(ChronoUnit.MICROS);

        ReadWatermarkUpdateResult updateResult = participantRepository.advanceReadWatermark(
                        conversationId,
                        callerId,
                        targetMessage.getCreatedAt(),
                        targetMessage.getMessageId(),
                        now
                )
                .orElseThrow(() -> new BusinessException(ChatErrorCode.CHAT_FORBIDDEN));

        ConversationParticipant updatedParticipant = updateResult.participant();
        if (lockedConversation.getChannelType() == ChatChannelType.COMPLAINT
                && updatedParticipant.getParticipantRole().isStaffParticipant()
                && updatedParticipant.getParticipantRole() != verifiedRole) {
            updatedParticipant.syncStaffRole(verifiedRole, now);
            updatedParticipant = participantRepository.save(updatedParticipant);
        }

        if (updateResult.advanced()) {
            UUID eventId = UUID.randomUUID();
            String payloadJson = serializeReadOutboxPayload(eventId, updatedParticipant);
            ChatOutboxEvent outboxEvent = ChatOutboxEvent.reconstitute(
                    eventId,
                    conversationId,
                    updatedParticipant.getLastReadMessageId(),
                    ChatOutboxEventType.CHAT_CONVERSATION_READ,
                    payloadJson,
                    ChatOutboxStatus.PENDING,
                    null,
                    null,
                    0,
                    now,
                    null,
                    now,
                    null
            );
            outboxEventRepository.save(outboxEvent);
            if (applicationEventPublisher != null) {
                applicationEventPublisher.publishEvent(new ChatOutboxCreatedInternalEvent(eventId));
            }
        }

        return new MarkConversationReadResponse(
                conversationId,
                callerId,
                updatedParticipant.getLastReadAt(),
                updatedParticipant.getLastReadMessageId(),
                updatedParticipant.getUnreadCount()
        );
    }

    private String serializeReadOutboxPayload(UUID eventId, ConversationParticipant participant) {
        Map<String, Object> payload = new LinkedHashMap<>();
        payload.put("eventId", eventId);
        payload.put("eventType", ChatOutboxEventType.CHAT_CONVERSATION_READ.name());
        payload.put("conversationId", participant.getConversationId());
        payload.put("userId", participant.getUserId());
        payload.put("participantRole", participant.getParticipantRole().name());
        payload.put("lastReadAt", participant.getLastReadAt());
        payload.put("lastReadMessageId", participant.getLastReadMessageId());
        try {
            return objectMapper.writeValueAsString(payload);
        } catch (JsonProcessingException ex) {
            throw new IllegalStateException("Failed to serialize CHAT_CONVERSATION_READ outbox payload", ex);
        }
    }
}
