package com.nexus.notification.chat.application.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.nexus.common.exception.BusinessException;
import com.nexus.notification.chat.application.dto.request.MarkConversationReadRequest;
import com.nexus.notification.chat.application.dto.response.MarkConversationReadResponse;
import com.nexus.notification.chat.application.port.out.DisputeClientPort;
import com.nexus.notification.chat.application.port.out.DisputeClientPort.AssignedAdminSnapshot;
import com.nexus.notification.chat.application.port.out.DisputeClientPort.DisputeSnapshot;
import com.nexus.notification.chat.application.port.out.UserAuthorizationClientPort;
import com.nexus.notification.chat.application.port.out.UserAuthorizationClientPort.UserAuthorizationSnapshot;
import com.nexus.notification.chat.domain.exception.ChatErrorCode;
import com.nexus.notification.chat.domain.model.ChatChannelType;
import com.nexus.notification.chat.domain.model.ChatMessage;
import com.nexus.notification.chat.domain.model.ChatMessageType;
import com.nexus.notification.chat.domain.model.ChatOutboxEvent;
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
import java.time.ZoneOffset;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicBoolean;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.transaction.TransactionStatus;
import org.springframework.transaction.support.SimpleTransactionStatus;
import org.springframework.transaction.support.TransactionCallback;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.transaction.support.TransactionTemplate;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class ChatReadServiceTest {

    @Mock
    private ConversationRepository conversationRepository;

    @Mock
    private ConversationParticipantRepository participantRepository;

    @Mock
    private ChatMessageRepository messageRepository;

    @Mock
    private ChatOutboxEventRepository outboxEventRepository;

    @Mock
    private UserAuthorizationClientPort userAuthorizationClient;

    @Mock
    private DisputeClientPort disputeClient;

    private ObjectMapper objectMapper;
    private Instant fixedNow;
    private ChatReadServiceImpl service;

    @BeforeEach
    void setUp() {
        objectMapper = new ObjectMapper().findAndRegisterModules();
        fixedNow = Instant.parse("2026-11-18T01:30:00Z");
        Clock fixedClock = Clock.fixed(fixedNow, ZoneOffset.UTC);

        TransactionTemplate directTxTemplate = new TransactionTemplate() {
            @Override
            public <T> T execute(TransactionCallback<T> action) {
                boolean wasActive = TransactionSynchronizationManager.isActualTransactionActive();
                TransactionSynchronizationManager.setActualTransactionActive(true);
                try {
                    TransactionStatus status = new SimpleTransactionStatus();
                    return action.doInTransaction(status);
                } finally {
                    TransactionSynchronizationManager.setActualTransactionActive(wasActive);
                }
            }
        };

        ComplaintAuthorizationGuard complaintGuard = new ComplaintAuthorizationGuard(userAuthorizationClient, disputeClient);
        ChatMembershipVerifier membershipVerifier = new ChatMembershipVerifier(
                conversationRepository, participantRepository, complaintGuard, directTxTemplate, fixedClock);
        service = new ChatReadServiceImpl(
                conversationRepository,
                participantRepository,
                messageRepository,
                outboxEventRepository,
                membershipVerifier,
                objectMapper,
                directTxTemplate,
                fixedClock
        );
    }

    @Test
    void markConversationAsRead_advancesWatermarkAndPersistsPendingOutboxEvent() throws Exception {
        UUID buyerId = UUID.randomUUID();
        UUID sellerId = UUID.randomUUID();
        Conversation conv = Conversation.openDirect(ChatChannelType.COMMERCE, buyerId, sellerId, fixedNow.minusSeconds(120));
        UUID convId = conv.getConversationId();
        ConversationParticipant seller = ConversationParticipant.create(
                convId, sellerId, ChatParticipantRole.SELLER, "Shop", null, fixedNow.minusSeconds(120));

        UUID msgId = UUID.randomUUID();
        Instant msgTs = fixedNow.minusSeconds(10);
        ChatMessage target = ChatMessage.createUserMessage(
                msgId, convId, buyerId, ChatParticipantRole.BUYER, ChatMessageType.TEXT,
                "Order inquiry", "c1", null, List.of(), msgTs);

        ConversationParticipant updated = ConversationParticipant.reconstitute(
                seller.getId(), convId, sellerId, ChatParticipantRole.SELLER, "Shop", null,
                seller.getJoinedAt(), msgTs, msgId, 0, true, seller.getCreatedAt(), fixedNow);

        when(conversationRepository.findById(convId)).thenReturn(Optional.of(conv));
        when(participantRepository.findByConversationIdAndUserId(convId, sellerId)).thenReturn(Optional.of(seller));
        when(conversationRepository.findByIdForUpdate(convId)).thenReturn(Optional.of(conv));
        when(messageRepository.findActiveByMessageIdAndConversationId(msgId, convId)).thenReturn(Optional.of(target));
        when(participantRepository.advanceReadWatermark(convId, sellerId, msgTs, msgId, fixedNow))
                .thenReturn(Optional.of(new ReadWatermarkUpdateResult(updated, true)));
        when(outboxEventRepository.save(any(ChatOutboxEvent.class))).thenAnswer(inv -> inv.getArgument(0));

        MarkConversationReadResponse res = service.markConversationAsRead(
                sellerId, convId, new MarkConversationReadRequest(msgId));

        assertThat(res.conversationId()).isEqualTo(convId);
        assertThat(res.userId()).isEqualTo(sellerId);
        assertThat(res.lastReadAt()).isEqualTo(msgTs);
        assertThat(res.lastReadMessageId()).isEqualTo(msgId);
        assertThat(res.unreadCount()).isZero();

        ArgumentCaptor<ChatOutboxEvent> outboxCaptor = ArgumentCaptor.forClass(ChatOutboxEvent.class);
        verify(outboxEventRepository).save(outboxCaptor.capture());
        ChatOutboxEvent savedOutbox = outboxCaptor.getValue();
        assertThat(savedOutbox.getStatus()).isEqualTo(ChatOutboxStatus.PENDING);
        assertThat(savedOutbox.getPublishedAt()).isNull();
        JsonNode payload = objectMapper.readTree(savedOutbox.getPayloadJson());
        assertThat(payload.get("eventId").asText()).isEqualTo(savedOutbox.getEventId().toString());
        assertThat(payload.get("eventType").asText()).isEqualTo("CHAT_CONVERSATION_READ");
        assertThat(payload.get("userId").asText()).isEqualTo(sellerId.toString());
        assertThat(payload.get("participantRole").asText()).isEqualTo("SELLER");
        assertThat(payload.get("lastReadMessageId").asText()).isEqualTo(msgId.toString());
    }

    @Test
    void markConversationAsRead_repeatedOrStaleWatermark_doesNotEmitDuplicateOutboxEvent() {
        UUID buyerId = UUID.randomUUID();
        UUID sellerId = UUID.randomUUID();
        Conversation conv = Conversation.openDirect(ChatChannelType.COMMERCE, buyerId, sellerId, fixedNow.minusSeconds(120));
        UUID convId = conv.getConversationId();
        UUID latestMsgId = UUID.randomUUID();
        Instant latestMsgTs = fixedNow.minusSeconds(10);
        ConversationParticipant sellerAlreadyRead = ConversationParticipant.reconstitute(
                UUID.randomUUID(), convId, sellerId, ChatParticipantRole.SELLER, "Shop", null,
                fixedNow.minusSeconds(120), latestMsgTs, latestMsgId, 0, true, fixedNow.minusSeconds(120), fixedNow);

        ChatMessage olderMsg = ChatMessage.createUserMessage(
                UUID.randomUUID(), convId, buyerId, ChatParticipantRole.BUYER, ChatMessageType.TEXT,
                "Old msg", "c-old", null, List.of(), fixedNow.minusSeconds(60));

        when(conversationRepository.findById(convId)).thenReturn(Optional.of(conv));
        when(participantRepository.findByConversationIdAndUserId(convId, sellerId))
                .thenReturn(Optional.of(sellerAlreadyRead));
        when(conversationRepository.findByIdForUpdate(convId)).thenReturn(Optional.of(conv));
        when(messageRepository.findActiveByMessageIdAndConversationId(olderMsg.getMessageId(), convId))
                .thenReturn(Optional.of(olderMsg));
        when(participantRepository.advanceReadWatermark(
                convId, sellerId, olderMsg.getCreatedAt(), olderMsg.getMessageId(), fixedNow))
                .thenReturn(Optional.of(new ReadWatermarkUpdateResult(sellerAlreadyRead, false)));

        MarkConversationReadResponse res = service.markConversationAsRead(
                sellerId, convId, new MarkConversationReadRequest(olderMsg.getMessageId()));

        assertThat(res.lastReadMessageId()).isEqualTo(latestMsgId);
        assertThat(res.lastReadAt()).isEqualTo(latestMsgTs);
        verifyNoInteractions(outboxEventRepository);
    }

    @Test
    void markConversationAsRead_emptyAndClosedConversationAndInvalidMessageRules() {
        UUID buyerId = UUID.randomUUID();
        UUID sellerId = UUID.randomUUID();
        Conversation closedConv = Conversation.openDirect(ChatChannelType.COMMERCE, buyerId, sellerId, fixedNow.minusSeconds(120));
        closedConv.close(fixedNow.minusSeconds(30));
        UUID convId = closedConv.getConversationId();
        ConversationParticipant buyer = ConversationParticipant.create(
                convId, buyerId, ChatParticipantRole.BUYER, "Buyer", null, fixedNow.minusSeconds(120));

        // Empty CLOSED conversation allows mark read cleanly without outbox event
        when(conversationRepository.findById(convId)).thenReturn(Optional.of(closedConv));
        when(participantRepository.findByConversationIdAndUserId(convId, buyerId)).thenReturn(Optional.of(buyer));
        when(conversationRepository.findByIdForUpdate(convId)).thenReturn(Optional.of(closedConv));
        when(messageRepository.findLatestActiveMessage(convId)).thenReturn(Optional.empty());

        MarkConversationReadResponse emptyRes = service.markConversationAsRead(buyerId, convId, null);
        assertThat(emptyRes.lastReadMessageId()).isNull();
        assertThat(emptyRes.lastReadAt()).isNull();
        assertThat(emptyRes.unreadCount()).isZero();
        verifyNoInteractions(outboxEventRepository);

        // Foreign / invalid messageId rejected with 400 CHAT_INVALID_DOMAIN_STATE
        UUID foreignMsgId = UUID.randomUUID();
        when(messageRepository.findActiveByMessageIdAndConversationId(foreignMsgId, convId)).thenReturn(Optional.empty());
        assertThatThrownBy(() -> service.markConversationAsRead(
                buyerId, convId, new MarkConversationReadRequest(foreignMsgId)))
                .isInstanceOf(BusinessException.class)
                .extracting(ex -> ((BusinessException) ex).getErrorCode())
                .isEqualTo(ChatErrorCode.CHAT_INVALID_DOMAIN_STATE);
        verifyNoInteractions(outboxEventRepository);
    }

    @Test
    void markConversationAsRead_complaintRevokedStaff_blocked403DeactivatesAnd503FailClosedOutsideTx() {
        UUID buyerId = UUID.randomUUID();
        UUID sellerId = UUID.randomUUID();
        UUID staffId = UUID.randomUUID();
        UUID disputeId = UUID.randomUUID();
        Conversation complaint = Conversation.openComplaint(
                buyerId, sellerId, disputeId, "DSP-F-1", UUID.randomUUID(),
                "Watch", "Defect", "OPEN", fixedNow.minusSeconds(120));
        UUID convId = complaint.getConversationId();
        ConversationParticipant staff = ConversationParticipant.create(
                convId, staffId, ChatParticipantRole.ADMIN, "Admin", null, fixedNow.minusSeconds(120));

        when(conversationRepository.findById(convId)).thenReturn(Optional.of(complaint));
        when(participantRepository.findByConversationIdAndUserId(convId, staffId)).thenReturn(Optional.of(staff));

        AtomicBoolean userAuthInTx = new AtomicBoolean(true);
        AtomicBoolean disputeInTx = new AtomicBoolean(true);
        when(userAuthorizationClient.getUserAuthorization(staffId)).thenAnswer(inv -> {
            userAuthInTx.set(TransactionSynchronizationManager.isActualTransactionActive());
            return Optional.of(new UserAuthorizationSnapshot(
                    staffId, "ADMIN", "ACTIVE", true, false, true, List.of(), fixedNow));
        });
        when(disputeClient.getDispute("DSP-F-1")).thenAnswer(inv -> {
            disputeInTx.set(TransactionSynchronizationManager.isActualTransactionActive());
            return new DisputeSnapshot(disputeId, "DSP-F-1", UUID.randomUUID(),
                    buyerId, "Buyer", sellerId, "Seller", "Watch", "Defect", "OPEN", true, List.of(), 5L);
        });

        assertThatThrownBy(() -> service.markConversationAsRead(staffId, convId, null))
                .isInstanceOf(BusinessException.class)
                .extracting(ex -> ((BusinessException) ex).getErrorCode())
                .isEqualTo(ChatErrorCode.CHAT_COMPLAINT_ACCESS_DENIED);
        assertThat(userAuthInTx.get()).isFalse();
        assertThat(disputeInTx.get()).isFalse();
        verify(participantRepository).deactivateStaffParticipantsByConversationIdsAndUserId(
                eq(List.of(convId)), eq(staffId), eq(fixedNow));
        verifyNoInteractions(outboxEventRepository);

        // Downstream Commerce 503 fails closed with 503 CHAT_DOWNSTREAM_UNAVAILABLE
        org.mockito.Mockito.doThrow(new BusinessException(ChatErrorCode.CHAT_DOWNSTREAM_UNAVAILABLE))
                .when(disputeClient).getDispute("DSP-F-1");
        assertThatThrownBy(() -> service.markConversationAsRead(staffId, convId, null))
                .isInstanceOf(BusinessException.class)
                .extracting(ex -> ((BusinessException) ex).getErrorCode())
                .isEqualTo(ChatErrorCode.CHAT_DOWNSTREAM_UNAVAILABLE);

        // Assigned MODERATOR succeeds & syncs role into outbox payload
        org.mockito.Mockito.doReturn(new DisputeSnapshot(
                disputeId, "DSP-F-1", UUID.randomUUID(), buyerId, "Buyer", sellerId, "Seller",
                "Watch", "Defect", "OPEN", true,
                List.of(new AssignedAdminSnapshot(staffId, "MODERATOR", fixedNow, UUID.randomUUID())), 6L))
                .when(disputeClient).getDispute("DSP-F-1");
        ChatMessage m = ChatMessage.createUserMessage(
                UUID.randomUUID(), convId, buyerId, ChatParticipantRole.BUYER, ChatMessageType.TEXT,
                "Evidence", "ev-f", null, List.of(), fixedNow.minusSeconds(5));
        ConversationParticipant updatedMod = ConversationParticipant.reconstitute(
                staff.getId(), convId, staffId, ChatParticipantRole.MODERATOR, "Admin", null,
                staff.getJoinedAt(), m.getCreatedAt(), m.getMessageId(), 0, true, staff.getCreatedAt(), fixedNow);
        when(conversationRepository.findByIdForUpdate(convId)).thenReturn(Optional.of(complaint));
        when(messageRepository.findLatestActiveMessage(convId)).thenReturn(Optional.of(m));
        when(participantRepository.advanceReadWatermark(convId, staffId, m.getCreatedAt(), m.getMessageId(), fixedNow))
                .thenReturn(Optional.of(new ReadWatermarkUpdateResult(updatedMod, true)));
        when(outboxEventRepository.save(any())).thenAnswer(inv -> inv.getArgument(0));

        MarkConversationReadResponse modRes = service.markConversationAsRead(staffId, convId, null);
        assertThat(modRes.lastReadMessageId()).isEqualTo(m.getMessageId());
        verify(outboxEventRepository).save(any());
    }
}
