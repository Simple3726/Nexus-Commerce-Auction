package com.nexus.notification.chat.application.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.nexus.common.exception.BusinessException;
import com.nexus.notification.chat.application.dto.request.OpenConversationRequest.AttachedItemRequest;
import com.nexus.notification.chat.application.dto.request.SendMessageRequest;
import com.nexus.notification.chat.application.dto.request.SendMessageRequest.AttachmentRefRequest;
import com.nexus.notification.chat.application.dto.response.MessageCursorPageResponse;
import com.nexus.notification.chat.application.dto.response.UploadedAttachmentResponse;
import com.nexus.notification.chat.application.port.in.ChatMessageUseCase.AttachmentUploadInput;
import com.nexus.notification.chat.application.port.in.ChatMessageUseCase.SendMessageResult;
import com.nexus.notification.chat.application.port.out.ChatAttachmentStoragePort;
import com.nexus.notification.chat.application.port.out.ChatAttachmentStoragePort.StoredAttachmentObject;
import com.nexus.notification.chat.application.port.out.DisputeClientPort;
import com.nexus.notification.chat.application.port.out.DisputeClientPort.AssignedAdminSnapshot;
import com.nexus.notification.chat.application.port.out.DisputeClientPort.DisputeSnapshot;
import com.nexus.notification.chat.application.port.out.ItemSnapshotClientPort;
import com.nexus.notification.chat.application.port.out.ItemSnapshotClientPort.AuctionSnapshot;
import com.nexus.notification.chat.application.port.out.ItemSnapshotClientPort.ProductSnapshot;
import com.nexus.notification.chat.application.port.out.UserAuthorizationClientPort;
import com.nexus.notification.chat.application.port.out.UserAuthorizationClientPort.UserAuthorizationSnapshot;
import com.nexus.notification.chat.domain.exception.ChatErrorCode;
import com.nexus.notification.chat.domain.model.ChatChannelType;
import com.nexus.notification.chat.domain.model.ChatItemType;
import com.nexus.notification.chat.domain.model.ChatMessage;
import com.nexus.notification.chat.domain.model.ChatMessageAttachment;
import com.nexus.notification.chat.domain.model.ChatMessageType;
import com.nexus.notification.chat.domain.model.ChatOutboxEvent;
import com.nexus.notification.chat.domain.model.ChatOutboxStatus;
import com.nexus.notification.chat.domain.model.ChatParticipantRole;
import com.nexus.notification.chat.domain.model.Conversation;
import com.nexus.notification.chat.domain.model.ConversationParticipant;
import com.nexus.notification.chat.domain.repository.ChatMessageRepository;
import com.nexus.notification.chat.domain.repository.ChatOutboxEventRepository;
import com.nexus.notification.chat.domain.repository.ConversationItemRepository;
import com.nexus.notification.chat.domain.repository.ConversationParticipantRepository;
import com.nexus.notification.chat.domain.repository.ConversationRepository;
import java.math.BigDecimal;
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
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doNothing;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class ChatMessageServiceAndSecurityTest {

    @Mock
    private ConversationRepository conversationRepository;

    @Mock
    private ConversationParticipantRepository participantRepository;

    @Mock
    private ChatMessageRepository messageRepository;

    @Mock
    private ConversationItemRepository itemRepository;

    @Mock
    private ChatOutboxEventRepository outboxEventRepository;

    @Mock
    private UserAuthorizationClientPort userAuthorizationClient;

    @Mock
    private DisputeClientPort disputeClient;

    @Mock
    private ItemSnapshotClientPort itemSnapshotClient;

    @Mock
    private ChatAttachmentStoragePort attachmentStorage;

    private ObjectMapper objectMapper;
    private Instant fixedNow;
    private ChatAttachmentSecurityHelper attachmentSecurityHelper;
    private ChatMessageServiceImpl service;

    @BeforeEach
    void setUp() {
        objectMapper = new ObjectMapper().findAndRegisterModules();
        fixedNow = Instant.parse("2026-11-18T01:00:00Z");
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

        attachmentSecurityHelper = new ChatAttachmentSecurityHelper(
                "unit-test-signing-secret-012345", 1800, objectMapper, fixedClock);
        ComplaintAuthorizationGuard complaintGuard = new ComplaintAuthorizationGuard(userAuthorizationClient, disputeClient);
        ChatAttachedItemResolver itemResolver = new ChatAttachedItemResolver(itemSnapshotClient, objectMapper);

        service = new ChatMessageServiceImpl(
                conversationRepository,
                participantRepository,
                messageRepository,
                itemRepository,
                outboxEventRepository,
                complaintGuard,
                itemResolver,
                attachmentStorage,
                attachmentSecurityHelper,
                objectMapper,
                directTxTemplate,
                fixedClock
        );
    }

    @Test
    void sendMessage_validation_shouldRejectSystemEmptyOversizedMissingAttachmentAndBadSeller() {
        UUID buyerId = UUID.randomUUID();
        UUID sellerId = UUID.randomUUID();
        UUID otherSellerId = UUID.randomUUID();
        UUID convId = UUID.randomUUID();
        Conversation conv = Conversation.openDirect(ChatChannelType.COMMERCE, buyerId, sellerId, fixedNow);
        ConversationParticipant buyer = ConversationParticipant.create(
                convId, buyerId, ChatParticipantRole.BUYER, "Buyer", null, fixedNow);

        assertThatThrownBy(() -> service.sendMessage(
                buyerId, convId, new SendMessageRequest(ChatMessageType.SYSTEM, "sys", null, null, "cm-1")))
                .isInstanceOf(BusinessException.class)
                .extracting(ex -> ((BusinessException) ex).getErrorCode())
                .isEqualTo(ChatErrorCode.CHAT_INVALID_MESSAGE_TYPE);

        assertThatThrownBy(() -> service.sendMessage(
                buyerId, convId, new SendMessageRequest(ChatMessageType.TEXT, "   ", null, null, "cm-2")))
                .isInstanceOf(BusinessException.class)
                .extracting(ex -> ((BusinessException) ex).getErrorCode())
                .isEqualTo(ChatErrorCode.CHAT_INVALID_MESSAGE_PAYLOAD);

        assertThatThrownBy(() -> service.sendMessage(
                buyerId, convId, new SendMessageRequest(ChatMessageType.TEXT, "x".repeat(4001), null, null, "cm-3")))
                .isInstanceOf(BusinessException.class)
                .extracting(ex -> ((BusinessException) ex).getErrorCode())
                .isEqualTo(ChatErrorCode.CHAT_INVALID_MESSAGE_PAYLOAD);

        assertThatThrownBy(() -> service.sendMessage(
                buyerId, convId, new SendMessageRequest(ChatMessageType.IMAGE, "caption", List.of(), null, "cm-4")))
                .isInstanceOf(BusinessException.class)
                .extracting(ex -> ((BusinessException) ex).getErrorCode())
                .isEqualTo(ChatErrorCode.CHAT_INVALID_MESSAGE_PAYLOAD);

        assertThatThrownBy(() -> service.sendMessage(
                buyerId, convId, new SendMessageRequest(ChatMessageType.ITEM_SHARE, null, null, null, "cm-5")))
                .isInstanceOf(BusinessException.class)
                .extracting(ex -> ((BusinessException) ex).getErrorCode())
                .isEqualTo(ChatErrorCode.CHAT_INVALID_MESSAGE_PAYLOAD);

        // Restricted auction blocked
        UUID auctionId = UUID.randomUUID();
        when(conversationRepository.findById(convId)).thenReturn(Optional.of(conv));
        when(participantRepository.findByConversationIdAndUserId(convId, buyerId)).thenReturn(Optional.of(buyer));
        when(messageRepository.findByIdempotencyKey(convId, buyerId, "cm-6")).thenReturn(Optional.empty());
        when(itemSnapshotClient.fetchAuctionSnapshot(auctionId)).thenReturn(new AuctionSnapshot(
                auctionId, UUID.randomUUID(), null, sellerId, "Hidden Lot", null,
                BigDecimal.TEN, BigDecimal.ONE, null, "ACTIVE", "RESTRICTED", null, null));

        assertThatThrownBy(() -> service.sendMessage(
                buyerId, convId,
                new SendMessageRequest(ChatMessageType.ITEM_SHARE, null, null,
                        new AttachedItemRequest(ChatItemType.AUCTION, auctionId, null), "cm-6")))
                .isInstanceOf(BusinessException.class)
                .extracting(ex -> ((BusinessException) ex).getErrorCode())
                .isEqualTo(ChatErrorCode.CHAT_ATTACHED_ITEM_NOT_FOUND);

        // Wrong seller item blocked
        UUID productId = UUID.randomUUID();
        when(messageRepository.findByIdempotencyKey(convId, buyerId, "cm-7")).thenReturn(Optional.empty());
        when(itemSnapshotClient.fetchProductSnapshot(productId, null)).thenReturn(new ProductSnapshot(
                productId, null, otherSellerId, "Wrong Shop Product", null,
                BigDecimal.valueOf(500000), "VND", "ACTIVE", null, null, null, List.of()));

        assertThatThrownBy(() -> service.sendMessage(
                buyerId, convId,
                new SendMessageRequest(ChatMessageType.ITEM_SHARE, null, null,
                        new AttachedItemRequest(ChatItemType.PRODUCT, productId, null), "cm-7")))
                .isInstanceOf(BusinessException.class)
                .extracting(ex -> ((BusinessException) ex).getErrorCode())
                .isEqualTo(ChatErrorCode.CHAT_ATTACHED_ITEM_SELLER_MISMATCH);
    }

    @Test
    void sendMessage_idempotentReplayReturnsExistingAndConflictingPayloadReturns409() {
        UUID buyerId = UUID.randomUUID();
        UUID sellerId = UUID.randomUUID();
        UUID convId = UUID.randomUUID();
        Conversation conv = Conversation.openDirect(ChatChannelType.COMMERCE, buyerId, sellerId, fixedNow);
        ConversationParticipant buyer = ConversationParticipant.create(
                convId, buyerId, ChatParticipantRole.BUYER, "Buyer", null, fixedNow);

        ChatMessage existing = ChatMessage.createUserMessage(
                UUID.randomUUID(), convId, buyerId, ChatParticipantRole.BUYER, ChatMessageType.TEXT,
                "Hello Shop", "client-idem-1", null, List.of(), fixedNow);

        when(conversationRepository.findById(convId)).thenReturn(Optional.of(conv));
        when(participantRepository.findByConversationIdAndUserId(convId, buyerId)).thenReturn(Optional.of(buyer));
        when(messageRepository.findByIdempotencyKey(convId, buyerId, "client-idem-1"))
                .thenReturn(Optional.of(existing));

        // Same payload -> 200 OK replay with zero writes
        SendMessageResult replay = service.sendMessage(
                buyerId, convId,
                new SendMessageRequest(ChatMessageType.TEXT, "Hello Shop", null, null, "client-idem-1"));
        assertThat(replay.created()).isFalse();
        assertThat(replay.message().messageId()).isEqualTo(existing.getMessageId());
        verifyNoInteractions(outboxEventRepository, itemRepository, attachmentStorage);

        // Different payload -> 409 CHAT_IDEMPOTENCY_CONFLICT
        assertThatThrownBy(() -> service.sendMessage(
                buyerId, convId,
                new SendMessageRequest(ChatMessageType.TEXT, "Different Text!", null, null, "client-idem-1")))
                .isInstanceOf(BusinessException.class)
                .extracting(ex -> ((BusinessException) ex).getErrorCode())
                .isEqualTo(ChatErrorCode.CHAT_IDEMPOTENCY_CONFLICT);
    }

    @Test
    void complaintStaff_revokedInCommerce_blockedOnHistorySendUploadDownloadAndHttpOutsideTx() {
        UUID buyerId = UUID.randomUUID();
        UUID sellerId = UUID.randomUUID();
        UUID staffId = UUID.randomUUID();
        UUID disputeId = UUID.randomUUID();
        Conversation complaint = Conversation.openComplaint(
                buyerId, sellerId, disputeId, "DSP-AUTH-E", UUID.randomUUID(),
                "Camera", "Broken shutter", "OPEN", fixedNow);
        UUID convId = complaint.getConversationId();
        ConversationParticipant staleAdmin = ConversationParticipant.create(
                convId, staffId, ChatParticipantRole.ADMIN, "Admin", null, fixedNow);

        when(conversationRepository.findById(convId)).thenReturn(Optional.of(complaint));
        when(participantRepository.findByConversationIdAndUserId(convId, staffId)).thenReturn(Optional.of(staleAdmin));

        AtomicBoolean authInTx = new AtomicBoolean(true);
        AtomicBoolean disputeInTx = new AtomicBoolean(true);
        when(userAuthorizationClient.getUserAuthorization(staffId)).thenAnswer(inv -> {
            authInTx.set(TransactionSynchronizationManager.isActualTransactionActive());
            return Optional.of(new UserAuthorizationSnapshot(
                    staffId, "ADMIN", "ACTIVE", true, false, true, List.of(), fixedNow));
        });
        when(disputeClient.getDispute("DSP-AUTH-E")).thenAnswer(inv -> {
            disputeInTx.set(TransactionSynchronizationManager.isActualTransactionActive());
            // Empty assigned list => revoked!
            return new DisputeSnapshot(disputeId, "DSP-AUTH-E", UUID.randomUUID(),
                    buyerId, "Buyer", sellerId, "Seller", "Camera", "Broken shutter", "OPEN", true, List.of(), 4L);
        });

        assertThatThrownBy(() -> service.getMessageHistory(staffId, convId, null, 30))
                .isInstanceOf(BusinessException.class)
                .extracting(ex -> ((BusinessException) ex).getErrorCode())
                .isEqualTo(ChatErrorCode.CHAT_COMPLAINT_ACCESS_DENIED);
        assertThat(authInTx.get()).isFalse();
        assertThat(disputeInTx.get()).isFalse();

        byte[] jpeg = new byte[]{(byte) 0xFF, (byte) 0xD8, (byte) 0xFF, (byte) 0xE0};
        assertThatThrownBy(() -> service.uploadAttachments(
                staffId, convId, List.of(new AttachmentUploadInput("pic.jpg", "image/jpeg", jpeg))))
                .isInstanceOf(BusinessException.class)
                .extracting(ex -> ((BusinessException) ex).getErrorCode())
                .isEqualTo(ChatErrorCode.CHAT_COMPLAINT_ACCESS_DENIED);

        UUID attId = UUID.randomUUID();
        assertThatThrownBy(() -> service.downloadAttachment(staffId, convId, attId))
                .isInstanceOf(BusinessException.class)
                .extracting(ex -> ((BusinessException) ex).getErrorCode())
                .isEqualTo(ChatErrorCode.CHAT_COMPLAINT_ACCESS_DENIED);

        // Downstream Commerce 503 fails closed with 503 (not 403 and no deactivation)
        when(disputeClient.getDispute("DSP-AUTH-E"))
                .thenThrow(new BusinessException(ChatErrorCode.CHAT_DOWNSTREAM_UNAVAILABLE));
        assertThatThrownBy(() -> service.getMessageHistory(staffId, convId, null, 30))
                .isInstanceOf(BusinessException.class)
                .extracting(ex -> ((BusinessException) ex).getErrorCode())
                .isEqualTo(ChatErrorCode.CHAT_DOWNSTREAM_UNAVAILABLE);
    }

    @Test
    void uploadBatchPartialFailure_deletesAlreadyUploadedObjects_andAssignedModeratorSendsWithExactRole() throws Exception {
        UUID buyerId = UUID.randomUUID();
        UUID sellerId = UUID.randomUUID();
        UUID modId = UUID.randomUUID();
        UUID disputeId = UUID.randomUUID();
        Conversation complaint = Conversation.openComplaint(
                buyerId, sellerId, disputeId, "DSP-MOD-E", UUID.randomUUID(),
                "Headset", "No sound", "UNDER_REVIEW", fixedNow);
        UUID convId = complaint.getConversationId();
        ConversationParticipant participant = ConversationParticipant.create(
                convId, modId, ChatParticipantRole.ADMIN, "Mod", null, fixedNow);

        when(conversationRepository.findById(convId)).thenReturn(Optional.of(complaint));
        when(participantRepository.findByConversationIdAndUserId(convId, modId)).thenReturn(Optional.of(participant));
        when(userAuthorizationClient.getUserAuthorization(modId))
                .thenReturn(Optional.of(new UserAuthorizationSnapshot(
                        modId, "ADMIN", "ACTIVE", true, false, true, List.of(), fixedNow)));
        when(disputeClient.getDispute("DSP-MOD-E")).thenReturn(new DisputeSnapshot(
                disputeId, "DSP-MOD-E", UUID.randomUUID(), buyerId, "Buyer", sellerId, "Seller",
                "Headset", "No sound", "UNDER_REVIEW", true,
                List.of(new AssignedAdminSnapshot(modId, "MODERATOR", fixedNow, UUID.randomUUID())), 2L));

        byte[] jpeg = new byte[]{(byte) 0xFF, (byte) 0xD8, (byte) 0xFF, (byte) 0xE0};
        byte[] png = new byte[]{(byte) 0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A};

        // First S3 put succeeds, second S3 put fails -> first object must be rolled back via deleteObjectQuietly
        doNothing()
                .doThrow(new BusinessException(ChatErrorCode.CHAT_DOWNSTREAM_UNAVAILABLE))
                .when(attachmentStorage).uploadPrivateObject(anyString(), any(), anyString());

        assertThatThrownBy(() -> service.uploadAttachments(
                modId,
                convId,
                List.of(
                        new AttachmentUploadInput("one.jpg", "image/jpeg", jpeg),
                        new AttachmentUploadInput("two.png", "image/png", png)
                )))
                .isInstanceOf(BusinessException.class)
                .extracting(ex -> ((BusinessException) ex).getErrorCode())
                .isEqualTo(ChatErrorCode.CHAT_DOWNSTREAM_UNAVAILABLE);

        verify(attachmentStorage).deleteObjectQuietly(anyString());

        // Succeed single upload then send IMAGE message -> verify server MODERATOR role & PENDING outbox
        org.mockito.Mockito.reset(attachmentStorage);
        AtomicBoolean s3InTx = new AtomicBoolean(true);
        org.mockito.Mockito.doAnswer(inv -> {
            s3InTx.set(TransactionSynchronizationManager.isActualTransactionActive());
            return null;
        }).when(attachmentStorage).uploadPrivateObject(anyString(), any(), anyString());

        List<UploadedAttachmentResponse> uploaded = service.uploadAttachments(
                modId, convId, List.of(new AttachmentUploadInput("evidence.png", "image/png", png)));
        assertThat(uploaded).hasSize(1);
        assertThat(s3InTx.get()).isFalse();

        when(messageRepository.findByIdempotencyKey(convId, modId, "mod-img-1")).thenReturn(Optional.empty());
        when(conversationRepository.findByIdForUpdate(convId)).thenReturn(Optional.of(complaint));
        when(messageRepository.existsAttachmentByMediaId(uploaded.get(0).mediaId())).thenReturn(false);
        when(messageRepository.save(any(ChatMessage.class))).thenAnswer(inv -> inv.getArgument(0));
        when(conversationRepository.save(any(Conversation.class))).thenAnswer(inv -> inv.getArgument(0));
        when(outboxEventRepository.save(any(ChatOutboxEvent.class))).thenAnswer(inv -> inv.getArgument(0));

        SendMessageResult sent = service.sendMessage(
                modId, convId,
                new SendMessageRequest(ChatMessageType.IMAGE, "Evidence screenshot",
                        List.of(new AttachmentRefRequest(uploaded.get(0).attachmentToken())), null, "mod-img-1"));

        assertThat(sent.created()).isTrue();
        assertThat(sent.message().senderRole().name()).isEqualTo("MODERATOR");
        assertThat(sent.message().attachments()).hasSize(1);
        assertThat(sent.message().attachments().get(0).fileUrl()).contains("/attachments/")
                .endsWith("/download");
        String persistedJson = objectMapper.writeValueAsString(sent.message());
        assertThat(persistedJson).doesNotContain("mediaId");
        assertThat(persistedJson).doesNotContain(uploaded.get(0).mediaId());

        ArgumentCaptor<ChatOutboxEvent> outboxCaptor = ArgumentCaptor.forClass(ChatOutboxEvent.class);
        verify(outboxEventRepository).save(outboxCaptor.capture());
        assertThat(outboxCaptor.getValue().getStatus()).isEqualTo(ChatOutboxStatus.PENDING);
        assertThat(outboxCaptor.getValue().getPublishedAt()).isNull();
        assertThat(outboxCaptor.getValue().getMessageId()).isEqualTo(sent.message().messageId());
    }

    @Test
    void downloadAttachment_revokedOrMissing_blocksAndHistoryDoesNotMarkAsRead() {
        UUID buyerId = UUID.randomUUID();
        UUID sellerId = UUID.randomUUID();
        UUID convId = UUID.randomUUID();
        Conversation conv = Conversation.openDirect(ChatChannelType.COMMERCE, buyerId, sellerId, fixedNow);
        ConversationParticipant buyer = ConversationParticipant.create(
                convId, buyerId, ChatParticipantRole.BUYER, "Buyer", null, fixedNow);

        when(conversationRepository.findById(convId)).thenReturn(Optional.of(conv));
        when(participantRepository.findByConversationIdAndUserId(convId, buyerId)).thenReturn(Optional.of(buyer));
        when(messageRepository.findHistoryBeforeCursor(convId, null, null, 31)).thenReturn(List.of());

        MessageCursorPageResponse empty = service.getMessageHistory(buyerId, convId, null, 30);
        assertThat(empty.items()).isEmpty();
        assertThat(empty.hasMore()).isFalse();
        assertThat(empty.nextCursor()).isNull();
        verify(participantRepository, never()).save(any());

        UUID missingAttId = UUID.randomUUID();
        when(messageRepository.findActiveAttachment(convId, missingAttId)).thenReturn(Optional.empty());
        assertThatThrownBy(() -> service.downloadAttachment(buyerId, convId, missingAttId))
                .isInstanceOf(BusinessException.class)
                .extracting(ex -> ((BusinessException) ex).getErrorCode())
                .isEqualTo(ChatErrorCode.CHAT_ATTACHMENT_NOT_FOUND);

        UUID validAttId = UUID.randomUUID();
        String key = "chat/" + convId + "/2026/11/" + UUID.randomUUID() + ".png";
        ChatMessageAttachment att = ChatMessageAttachment.reconstitute(
                validAttId, UUID.randomUUID(), convId, key, "proof.png",
                "/api/v1/chat/conversations/" + convId + "/attachments/" + validAttId + "/download",
                "image/png", 8, 0, fixedNow);
        when(messageRepository.findActiveAttachment(convId, validAttId)).thenReturn(Optional.of(att));
        when(attachmentStorage.downloadPrivateObject(key)).thenReturn(
                new StoredAttachmentObject(new byte[]{1, 2, 3, 4}, "image/png", 4));

        var downloaded = service.downloadAttachment(buyerId, convId, validAttId);
        assertThat(downloaded.contentType()).isEqualTo("image/png");
        assertThat(downloaded.bytes()).containsExactly(1, 2, 3, 4);
    }
}
