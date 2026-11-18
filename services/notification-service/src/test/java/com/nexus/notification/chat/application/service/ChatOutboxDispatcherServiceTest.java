package com.nexus.notification.chat.application.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.nexus.common.exception.BusinessException;
import com.nexus.notification.chat.application.dto.event.ChatMessageWsEvent;
import com.nexus.notification.chat.application.dto.event.ChatReadReceiptWsEvent;
import com.nexus.notification.chat.application.port.out.ChatRealtimePushPort;
import com.nexus.notification.chat.application.port.out.DisputeClientPort;
import com.nexus.notification.chat.application.port.out.DisputeClientPort.AssignedAdminSnapshot;
import com.nexus.notification.chat.application.port.out.DisputeClientPort.DisputeSnapshot;
import com.nexus.notification.chat.application.port.out.UserAuthorizationClientPort;
import com.nexus.notification.chat.application.port.out.UserAuthorizationClientPort.UserAuthorizationSnapshot;
import com.nexus.notification.chat.domain.exception.ChatErrorCode;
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
import com.nexus.notification.chat.infrastructure.websocket.StompChatRealtimePushAdapter;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicBoolean;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.messaging.MessageDeliveryException;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.transaction.TransactionStatus;
import org.springframework.transaction.support.SimpleTransactionStatus;
import org.springframework.transaction.support.TransactionCallback;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.transaction.support.TransactionTemplate;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class ChatOutboxDispatcherServiceTest {

    @Mock
    private ChatOutboxEventRepository outboxEventRepository;

    @Mock
    private ConversationRepository conversationRepository;

    @Mock
    private ConversationParticipantRepository participantRepository;

    @Mock
    private UserAuthorizationClientPort userAuthorizationClient;

    @Mock
    private DisputeClientPort disputeClient;

    @Mock
    private ChatRealtimePushPort realtimePushPort;

    private ObjectMapper objectMapper;
    private Instant fixedNow;
    private ChatOutboxDispatcherService dispatcher;

    @BeforeEach
    void setUp() {
        objectMapper = new ObjectMapper().findAndRegisterModules();
        fixedNow = Instant.parse("2026-11-18T02:00:00Z");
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

        dispatcher = new ChatOutboxDispatcherService(
                outboxEventRepository,
                conversationRepository,
                participantRepository,
                userAuthorizationClient,
                disputeClient,
                realtimePushPort,
                objectMapper,
                directTxTemplate,
                fixedClock,
                "unit-worker",
                50,
                Duration.ofSeconds(30)
        );
    }

    @Test
    void dispatch_commerceMessage_stripsPrivateMediaKeyExcludesCorruptAdminAndMarksPublishedAfterPush() throws Exception {
        UUID buyerId = UUID.randomUUID();
        UUID sellerId = UUID.randomUUID();
        UUID rogueAdminId = UUID.randomUUID();
        UUID msgId = UUID.randomUUID();
        UUID attId = UUID.randomUUID();
        Conversation conv = Conversation.openDirect(ChatChannelType.COMMERCE, buyerId, sellerId, fixedNow.minusSeconds(60));
        UUID convId = conv.getConversationId();

        ConversationParticipant pBuyer = ConversationParticipant.create(
                convId, buyerId, ChatParticipantRole.BUYER, "Buyer", null, fixedNow);
        ConversationParticipant pSeller = ConversationParticipant.create(
                convId, sellerId, ChatParticipantRole.SELLER, "Seller", null, fixedNow);
        // Defense-in-depth: even if a corrupt ADMIN row existed in COMMERCE, never push to it
        ConversationParticipant pRogue = ConversationParticipant.create(
                convId, rogueAdminId, ChatParticipantRole.ADMIN, "Rogue", null, fixedNow);

        UUID eventId = UUID.randomUUID();
        String payload = objectMapper.writeValueAsString(Map.ofEntries(
                Map.entry("eventId", eventId),
                Map.entry("eventType", "CHAT_MESSAGE_CREATED"),
                Map.entry("conversationId", convId),
                Map.entry("channelType", "COMMERCE"),
                Map.entry("messageId", msgId),
                Map.entry("clientMessageId", "cm-1"),
                Map.entry("senderId", buyerId),
                Map.entry("senderRole", "BUYER"),
                Map.entry("messageType", "IMAGE"),
                Map.entry("content", "Evidence photo"),
                Map.entry("attachments", List.of(Map.of(
                        "attachmentId", attId,
                        "mediaId", "chat/" + convId + "/2026/11/secret-key.png",
                        "fileName", "proof.png",
                        "fileUrl", "/api/v1/chat/conversations/" + convId + "/attachments/" + attId + "/download",
                        "contentType", "image/png",
                        "fileSizeBytes", 1024,
                        "sortOrder", 0
                ))),
                Map.entry("createdAt", fixedNow.toString())
        ));

        ChatOutboxEvent claimed = ChatOutboxEvent.reconstitute(
                eventId, convId, msgId, ChatOutboxEventType.CHAT_MESSAGE_CREATED, payload,
                ChatOutboxStatus.PROCESSING, "unit-worker:fast", fixedNow.plusSeconds(30), 0, fixedNow, null, fixedNow, null);

        when(outboxEventRepository.claimForProcessing(eq(eventId), anyString(), eq(fixedNow), eq(Duration.ofSeconds(30))))
                .thenReturn(Optional.of(claimed));
        when(conversationRepository.findById(convId)).thenReturn(Optional.of(conv));
        when(participantRepository.findByConversationId(convId)).thenReturn(List.of(pBuyer, pSeller, pRogue));
        when(outboxEventRepository.markPublished(eq(eventId), anyString(), eq(fixedNow))).thenReturn(true);

        dispatcher.dispatchSingleAfterCommit(eventId);

        ArgumentCaptor<ChatMessageWsEvent> wsCaptor = ArgumentCaptor.forClass(ChatMessageWsEvent.class);
        verify(realtimePushPort).pushChatMessage(eq(buyerId), wsCaptor.capture());
        verify(realtimePushPort).pushChatMessage(eq(sellerId), any());
        verify(realtimePushPort, never()).pushChatMessage(eq(rogueAdminId), any());

        ChatMessageWsEvent pushed = wsCaptor.getValue();
        assertThat(pushed.attachments()).hasSize(1);
        assertThat(pushed.attachments().get(0).fileUrl()).contains("/attachments/" + attId + "/download");
        assertThat(objectMapper.writeValueAsString(pushed)).doesNotContain("secret-key.png");
        verify(outboxEventRepository).markPublished(eq(eventId), anyString(), eq(fixedNow));
    }

    @Test
    void dispatch_complaintReadReceipt_liveVerifiesAndExcludesRevokedAndSuspendedStaffOutsideTx() throws Exception {
        UUID buyerId = UUID.randomUUID();
        UUID sellerId = UUID.randomUUID();
        UUID validModId = UUID.randomUUID();
        UUID revokedAdminId = UUID.randomUUID();
        UUID suspendedAdminId = UUID.randomUUID();
        UUID disputeId = UUID.randomUUID();

        Conversation complaint = Conversation.openComplaint(
                buyerId, sellerId, disputeId, "DSP-G-1", UUID.randomUUID(),
                "Headset", "Defect", "OPEN", fixedNow.minusSeconds(120));
        UUID convId = complaint.getConversationId();

        ConversationParticipant pBuyer = ConversationParticipant.create(
                convId, buyerId, ChatParticipantRole.BUYER, "Buyer", null, fixedNow);
        ConversationParticipant pSeller = ConversationParticipant.create(
                convId, sellerId, ChatParticipantRole.SELLER, "Seller", null, fixedNow);
        ConversationParticipant pMod = ConversationParticipant.create(
                convId, validModId, ChatParticipantRole.MODERATOR, "Valid Mod", null, fixedNow);
        ConversationParticipant pRevoked = ConversationParticipant.create(
                convId, revokedAdminId, ChatParticipantRole.ADMIN, "Revoked", null, fixedNow);
        ConversationParticipant pSuspended = ConversationParticipant.create(
                convId, suspendedAdminId, ChatParticipantRole.ADMIN, "Suspended", null, fixedNow);

        UUID eventId = UUID.randomUUID();
        UUID lastReadMsgId = UUID.randomUUID();
        String payload = objectMapper.writeValueAsString(Map.of(
                "eventId", eventId,
                "eventType", "CHAT_CONVERSATION_READ",
                "conversationId", convId,
                "userId", sellerId,
                "participantRole", "SELLER",
                "lastReadAt", fixedNow.toString(),
                "lastReadMessageId", lastReadMsgId
        ));
        ChatOutboxEvent claimed = ChatOutboxEvent.reconstitute(
                eventId, convId, lastReadMsgId, ChatOutboxEventType.CHAT_CONVERSATION_READ, payload,
                ChatOutboxStatus.PROCESSING, "owner-1", fixedNow.plusSeconds(30), 0, fixedNow, null, fixedNow, null);

        AtomicBoolean disputeHttpInTx = new AtomicBoolean(true);
        AtomicBoolean userHttpInTx = new AtomicBoolean(true);

        when(conversationRepository.findById(convId)).thenReturn(Optional.of(complaint));
        when(participantRepository.findByConversationId(convId))
                .thenReturn(List.of(pBuyer, pSeller, pMod, pRevoked, pSuspended));
        when(disputeClient.getDispute("DSP-G-1")).thenAnswer(inv -> {
            disputeHttpInTx.set(TransactionSynchronizationManager.isActualTransactionActive());
            return new DisputeSnapshot(disputeId, "DSP-G-1", UUID.randomUUID(),
                    buyerId, "Buyer", sellerId, "Seller", "Headset", "Defect", "OPEN", true,
                    List.of(
                            new AssignedAdminSnapshot(validModId, "MODERATOR", fixedNow, UUID.randomUUID()),
                            new AssignedAdminSnapshot(suspendedAdminId, "ADMIN", fixedNow, UUID.randomUUID())
                    ), 3L);
        });
        when(userAuthorizationClient.getUserAuthorization(validModId)).thenAnswer(inv -> {
            userHttpInTx.set(TransactionSynchronizationManager.isActualTransactionActive());
            return Optional.of(new UserAuthorizationSnapshot(
                    validModId, "ADMIN", "ACTIVE", true, false, true, List.of(), fixedNow));
        });
        when(userAuthorizationClient.getUserAuthorization(revokedAdminId))
                .thenReturn(Optional.of(new UserAuthorizationSnapshot(
                        revokedAdminId, "ADMIN", "ACTIVE", true, false, true, List.of(), fixedNow)));
        when(userAuthorizationClient.getUserAuthorization(suspendedAdminId))
                .thenReturn(Optional.of(new UserAuthorizationSnapshot(
                        suspendedAdminId, "ADMIN", "SUSPENDED", false, false, false, List.of(), fixedNow)));
        when(outboxEventRepository.markPublished(eventId, "owner-1", fixedNow)).thenReturn(true);

        dispatcher.processClaimedEvent(claimed, "owner-1");

        assertThat(disputeHttpInTx.get()).isFalse();
        assertThat(userHttpInTx.get()).isFalse();
        verify(realtimePushPort).pushReadReceipt(eq(buyerId), any(ChatReadReceiptWsEvent.class));
        verify(realtimePushPort).pushReadReceipt(eq(sellerId), any(ChatReadReceiptWsEvent.class));
        verify(realtimePushPort).pushReadReceipt(eq(validModId), any(ChatReadReceiptWsEvent.class));
        verify(realtimePushPort, never()).pushReadReceipt(eq(revokedAdminId), any());
        verify(realtimePushPort, never()).pushReadReceipt(eq(suspendedAdminId), any());
        verify(participantRepository).deactivateStaffParticipantsByConversationIdsAndUserId(
                eq(List.of(convId)), eq(revokedAdminId), eq(fixedNow));
        verify(participantRepository).deactivateStaffParticipantsByConversationIdsAndUserId(
                eq(List.of(convId)), eq(suspendedAdminId), eq(fixedNow));
        verify(outboxEventRepository).markPublished(eventId, "owner-1", fixedNow);
    }

    @Test
    void dispatch_downstreamOutageBrokerErrorAndMalformedPayload_enforceFailClosedRetryAndPermanentFailure() throws Exception {
        UUID buyerId = UUID.randomUUID();
        UUID sellerId = UUID.randomUUID();
        UUID staffId = UUID.randomUUID();
        UUID disputeId = UUID.randomUUID();
        Conversation complaint = Conversation.openComplaint(
                buyerId, sellerId, disputeId, "DSP-G-ERR", UUID.randomUUID(),
                "Item", "Reason", "OPEN", fixedNow.minusSeconds(60));
        UUID convId = complaint.getConversationId();
        ConversationParticipant pStaff = ConversationParticipant.create(
                convId, staffId, ChatParticipantRole.ADMIN, "Admin", null, fixedNow);

        UUID ev1 = UUID.randomUUID();
        UUID msgId = UUID.randomUUID();
        String validPayload = objectMapper.writeValueAsString(Map.ofEntries(
                Map.entry("eventId", ev1),
                Map.entry("eventType", "CHAT_MESSAGE_CREATED"),
                Map.entry("conversationId", convId),
                Map.entry("channelType", "COMPLAINT"),
                Map.entry("messageId", msgId),
                Map.entry("clientMessageId", "cm-err"),
                Map.entry("senderId", buyerId),
                Map.entry("senderRole", "BUYER"),
                Map.entry("messageType", "TEXT"),
                Map.entry("content", "Confidential"),
                Map.entry("attachments", List.of()),
                Map.entry("createdAt", fixedNow.toString())
        ));
        ChatOutboxEvent claimed1 = ChatOutboxEvent.reconstitute(
                ev1, convId, msgId, ChatOutboxEventType.CHAT_MESSAGE_CREATED, validPayload,
                ChatOutboxStatus.PROCESSING, "owner-err", fixedNow.plusSeconds(30), 0, fixedNow, null, fixedNow, null);

        // Case 1: Commerce 503 -> fail closed: ZERO STOMP sends, releaseForRetryOrFail called, NOT markPublished
        when(conversationRepository.findById(convId)).thenReturn(Optional.of(complaint));
        when(participantRepository.findByConversationId(convId)).thenReturn(List.of(pStaff));
        when(disputeClient.getDispute("DSP-G-ERR"))
                .thenThrow(new BusinessException(ChatErrorCode.CHAT_DOWNSTREAM_UNAVAILABLE));

        dispatcher.processClaimedEvent(claimed1, "owner-err");

        verifyNoInteractions(realtimePushPort);
        verify(outboxEventRepository, never()).markPublished(any(), any(), any());
        verify(outboxEventRepository).releaseForRetryOrFail(eq(ev1), eq("owner-err"), anyString(), eq(fixedNow));

        // Case 2: STOMP broker throws -> releaseForRetryOrFail called, NOT markPublished
        Conversation direct = Conversation.openDirect(ChatChannelType.COMMERCE, buyerId, sellerId, fixedNow);
        ConversationParticipant pBuyer = ConversationParticipant.create(
                direct.getConversationId(), buyerId, ChatParticipantRole.BUYER, "B", null, fixedNow);
        UUID ev2 = UUID.randomUUID();
        String directPayload = objectMapper.writeValueAsString(Map.ofEntries(
                Map.entry("eventId", ev2),
                Map.entry("eventType", "CHAT_MESSAGE_CREATED"),
                Map.entry("conversationId", direct.getConversationId()),
                Map.entry("channelType", "COMMERCE"),
                Map.entry("messageId", msgId),
                Map.entry("clientMessageId", "cm-stomp"),
                Map.entry("senderId", buyerId),
                Map.entry("senderRole", "BUYER"),
                Map.entry("messageType", "TEXT"),
                Map.entry("content", "Hi"),
                Map.entry("attachments", List.of()),
                Map.entry("createdAt", fixedNow.toString())
        ));
        ChatOutboxEvent claimed2 = ChatOutboxEvent.reconstitute(
                ev2, direct.getConversationId(), msgId, ChatOutboxEventType.CHAT_MESSAGE_CREATED, directPayload,
                ChatOutboxStatus.PROCESSING, "owner-2", fixedNow.plusSeconds(30), 0, fixedNow, null, fixedNow, null);
        when(conversationRepository.findById(direct.getConversationId())).thenReturn(Optional.of(direct));
        when(participantRepository.findByConversationId(direct.getConversationId())).thenReturn(List.of(pBuyer));
        doThrow(new RuntimeException("Broker down")).when(realtimePushPort).pushChatMessage(eq(buyerId), any());

        dispatcher.processClaimedEvent(claimed2, "owner-2");
        verify(outboxEventRepository, never()).markPublished(eq(ev2), any(), any());
        verify(outboxEventRepository).releaseForRetryOrFail(eq(ev2), eq("owner-2"), anyString(), eq(fixedNow));

        // Case 3: Malformed JSON -> CRASH-10 permanent FAILED immediately
        UUID evMalformed = UUID.randomUUID();
        ChatOutboxEvent corrupt = ChatOutboxEvent.reconstitute(
                evMalformed, convId, msgId, ChatOutboxEventType.CHAT_MESSAGE_CREATED, "{not-valid-json",
                ChatOutboxStatus.PROCESSING, "owner-3", fixedNow.plusSeconds(30), 0, fixedNow, null, fixedNow, null);
        dispatcher.processClaimedEvent(corrupt, "owner-3");
        verify(outboxEventRepository).markPermanentFailed(eq(evMalformed), eq("owner-3"), anyString());
    }

    @Test
    void stompChatRealtimePushAdapter_routesUserQueuesAndPropagatesBrokerFailures() {
        SimpMessagingTemplate template = mock(SimpMessagingTemplate.class);
        StompChatRealtimePushAdapter adapter = new StompChatRealtimePushAdapter(template);
        UUID userId = UUID.randomUUID();
        ChatMessageWsEvent msgEv = new ChatMessageWsEvent(
                UUID.randomUUID(), "CHAT_MESSAGE_CREATED", UUID.randomUUID(), ChatChannelType.COMMERCE,
                UUID.randomUUID(), "c-1", userId, ChatSenderRole.BUYER, ChatMessageType.TEXT, "Hello",
                List.of(), null, fixedNow);
        ChatReadReceiptWsEvent readEv = new ChatReadReceiptWsEvent(
                UUID.randomUUID(), "CHAT_CONVERSATION_READ", UUID.randomUUID(), userId,
                ChatParticipantRole.SELLER, fixedNow, UUID.randomUUID());

        adapter.pushChatMessage(userId, msgEv);
        verify(template).convertAndSendToUser(userId.toString(), "/queue/chat.messages", msgEv);

        adapter.pushReadReceipt(userId, readEv);
        verify(template).convertAndSendToUser(userId.toString(), "/queue/chat.read", readEv);

        doThrow(new MessageDeliveryException("STOMP send error"))
                .when(template).convertAndSendToUser(userId.toString(), "/queue/chat.messages", msgEv);
        assertThatThrownBy(() -> adapter.pushChatMessage(userId, msgEv))
                .isInstanceOf(MessageDeliveryException.class);
    }
}
