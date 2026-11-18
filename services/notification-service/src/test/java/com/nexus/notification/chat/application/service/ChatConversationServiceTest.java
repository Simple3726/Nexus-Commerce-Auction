package com.nexus.notification.chat.application.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.nexus.common.exception.BusinessException;
import com.nexus.notification.chat.application.dto.request.AddComplaintParticipantRequest;
import com.nexus.notification.chat.application.dto.request.OpenConversationRequest;
import com.nexus.notification.chat.application.dto.request.OpenConversationRequest.AttachedItemRequest;
import com.nexus.notification.chat.application.dto.response.ConversationPageResponse;
import com.nexus.notification.chat.application.dto.response.ConversationParticipantResponse;
import com.nexus.notification.chat.application.dto.response.ConversationSharedItemResponse;
import com.nexus.notification.chat.application.port.in.ChatConversationUseCase.OpenConversationResult;
import com.nexus.notification.chat.application.port.out.DisputeClientPort;
import com.nexus.notification.chat.application.port.out.DisputeClientPort.AssignedAdminSnapshot;
import com.nexus.notification.chat.application.port.out.DisputeClientPort.DisputeSnapshot;
import com.nexus.notification.chat.application.port.out.ItemSnapshotClientPort;
import com.nexus.notification.chat.application.port.out.ItemSnapshotClientPort.AuctionSnapshot;
import com.nexus.notification.chat.application.port.out.ItemSnapshotClientPort.ProductSnapshot;
import com.nexus.notification.chat.application.port.out.UserAuthorizationClientPort;
import com.nexus.notification.chat.application.port.out.UserAuthorizationClientPort.UserAuthorizationSnapshot;
import com.nexus.notification.chat.application.port.out.UserProfileClientPort;
import com.nexus.notification.chat.application.port.out.UserProfileClientPort.UserProfileSnapshot;
import com.nexus.notification.chat.domain.exception.ChatErrorCode;
import com.nexus.notification.chat.domain.model.AttachedItemSnapshot;
import com.nexus.notification.chat.domain.model.ChatChannelType;
import com.nexus.notification.chat.domain.model.ChatItemType;
import com.nexus.notification.chat.domain.model.ChatMessage;
import com.nexus.notification.chat.domain.model.ChatMessageType;
import com.nexus.notification.chat.domain.model.ChatOutboxEvent;
import com.nexus.notification.chat.domain.model.ChatOutboxEventType;
import com.nexus.notification.chat.domain.model.ChatParticipantRole;
import com.nexus.notification.chat.domain.model.ChatSenderRole;
import com.nexus.notification.chat.domain.model.Conversation;
import com.nexus.notification.chat.domain.model.ConversationItem;
import com.nexus.notification.chat.domain.model.ConversationParticipant;
import com.nexus.notification.chat.domain.repository.ChatMessageRepository;
import com.nexus.notification.chat.domain.repository.ChatOutboxEventRepository;
import com.nexus.notification.chat.domain.repository.ConversationItemRepository;
import com.nexus.notification.chat.domain.repository.ConversationParticipantRepository;
import com.nexus.notification.chat.domain.repository.ConversationRepository;
import com.nexus.notification.chat.domain.repository.ConversationRepository.ConversationPageResult;
import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicBoolean;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InOrder;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.transaction.TransactionStatus;
import org.springframework.transaction.support.SimpleTransactionStatus;
import org.springframework.transaction.support.TransactionCallback;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.transaction.support.TransactionTemplate;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyCollection;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.inOrder;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class ChatConversationServiceTest {

    @Mock
    private ConversationRepository conversationRepository;

    @Mock
    private ConversationParticipantRepository participantRepository;

    @Mock
    private ConversationItemRepository itemRepository;

    @Mock
    private ChatMessageRepository messageRepository;

    @Mock
    private ChatOutboxEventRepository outboxEventRepository;

    @Mock
    private UserProfileClientPort userProfileClient;

    @Mock
    private ItemSnapshotClientPort itemSnapshotClient;

    @Mock
    private DisputeClientPort disputeClient;

    @Mock
    private UserAuthorizationClientPort userAuthorizationClient;

    private ObjectMapper objectMapper;
    private Instant fixedNow;
    private ComplaintAuthorizationGuard complaintAuthorizationGuard;
    private ChatConversationServiceImpl service;
    private ComplaintAssignmentSyncService syncService;

    @BeforeEach
    void setUp() {
        objectMapper = new ObjectMapper().findAndRegisterModules();
        fixedNow = Instant.parse("2026-11-17T10:00:00Z");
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
        complaintAuthorizationGuard = new ComplaintAuthorizationGuard(userAuthorizationClient, disputeClient);
        service = new ChatConversationServiceImpl(
                conversationRepository,
                participantRepository,
                itemRepository,
                messageRepository,
                outboxEventRepository,
                userProfileClient,
                itemSnapshotClient,
                disputeClient,
                userAuthorizationClient,
                complaintAuthorizationGuard,
                objectMapper,
                directTxTemplate,
                Clock.fixed(fixedNow, ZoneOffset.UTC)
        );
        syncService = new ComplaintAssignmentSyncService(
                disputeClient,
                conversationRepository,
                participantRepository,
                directTxTemplate,
                Clock.fixed(fixedNow, ZoneOffset.UTC)
        );
    }

    @Test
    void openDirectConversation_validBuyerAndSellerWithProduct_shouldCreateAndUpsertSharedItem() {
        UUID buyerId = UUID.randomUUID();
        UUID sellerId = UUID.randomUUID();
        UUID productId = UUID.randomUUID();

        when(userProfileClient.getUserProfile(sellerId))
                .thenReturn(Optional.of(new UserProfileSnapshot(sellerId, "Seller", "Audio Store", null, "SELLER")));
        when(userProfileClient.getUserProfile(buyerId))
                .thenReturn(Optional.of(new UserProfileSnapshot(buyerId, "Buyer Name", null, null, "BUYER")));
        when(itemSnapshotClient.fetchProductSnapshot(productId, null))
                .thenReturn(new ProductSnapshot(
                        productId, null, sellerId, "Sony WH-1000XM5", "https://img/sony.jpg",
                        BigDecimal.valueOf(7990000), "VND", "ACTIVE", null, null, null, List.of()));

        when(conversationRepository.findDirectConversation(ChatChannelType.COMMERCE, buyerId, sellerId))
                .thenReturn(Optional.empty());
        when(conversationRepository.save(any())).thenAnswer(inv -> inv.getArgument(0));
        when(participantRepository.saveAll(anyList())).thenAnswer(inv -> List.copyOf(inv.getArgument(0)));
        when(itemRepository.upsertSharedItem(any(), any(), eq(buyerId), eq(fixedNow)))
                .thenAnswer(inv -> ConversationItem.create(inv.getArgument(0), inv.getArgument(1), buyerId, fixedNow));

        OpenConversationResult result = service.openOrGetConversation(
                buyerId,
                false,
                new OpenConversationRequest(
                        ChatChannelType.COMMERCE,
                        sellerId,
                        null,
                        new AttachedItemRequest(ChatItemType.PRODUCT, productId, null)
                )
        );

        assertThat(result.created()).isTrue();
        assertThat(result.conversation().channelType()).isEqualTo(ChatChannelType.COMMERCE);
        assertThat(result.conversation().participants()).hasSize(2);
        assertThat(result.conversation().participants())
                .extracting(p -> p.role())
                .containsExactlyInAnyOrder(ChatParticipantRole.BUYER, ChatParticipantRole.SELLER);
        verify(itemRepository).upsertSharedItem(
                eq(result.conversation().conversationId()),
                any(AttachedItemSnapshot.class),
                eq(buyerId),
                eq(fixedNow)
        );
    }

    @Test
    void openDirectConversation_validations_shouldRejectSelfChatAdminWrongRoleInactiveAndSellerMismatch() {
        UUID userId = UUID.randomUUID();
        UUID targetId = UUID.randomUUID();
        UUID otherSellerId = UUID.randomUUID();
        UUID auctionId = UUID.randomUUID();

        // Admin cannot open COMMERCE/AUCTION
        assertThatThrownBy(() -> service.openOrGetConversation(
                userId, true, new OpenConversationRequest(ChatChannelType.COMMERCE, targetId, null, null)))
                .isInstanceOf(BusinessException.class)
                .extracting(ex -> ((BusinessException) ex).getErrorCode())
                .isEqualTo(ChatErrorCode.CHAT_FORBIDDEN);

        // Self-chat blocked BEFORE HTTP calls
        assertThatThrownBy(() -> service.openOrGetConversation(
                userId, false, new OpenConversationRequest(ChatChannelType.COMMERCE, userId, null, null)))
                .isInstanceOf(BusinessException.class)
                .extracting(ex -> ((BusinessException) ex).getErrorCode())
                .isEqualTo(ChatErrorCode.CHAT_SELF_CONVERSATION_NOT_ALLOWED);
        verifyNoInteractions(conversationRepository, participantRepository);

        // Target is BUYER (not SELLER)
        when(userProfileClient.getUserProfile(targetId))
                .thenReturn(Optional.of(new UserProfileSnapshot(targetId, "Just Buyer", null, null, "BUYER")));
        assertThatThrownBy(() -> service.openOrGetConversation(
                userId, false, new OpenConversationRequest(ChatChannelType.AUCTION, targetId, null, null)))
                .isInstanceOf(BusinessException.class)
                .extracting(ex -> ((BusinessException) ex).getErrorCode())
                .isEqualTo(ChatErrorCode.CHAT_INVALID_TARGET_SELLER);

        // Target is SUSPENDED seller
        when(userProfileClient.getUserProfile(targetId))
                .thenReturn(Optional.of(new UserProfileSnapshot(
                        targetId, "Suspended Shop", "Shop", null, "SELLER", "SUSPENDED", false)));
        assertThatThrownBy(() -> service.openOrGetConversation(
                userId, false, new OpenConversationRequest(ChatChannelType.COMMERCE, targetId, null, null)))
                .isInstanceOf(BusinessException.class)
                .extracting(ex -> ((BusinessException) ex).getErrorCode())
                .isEqualTo(ChatErrorCode.CHAT_INVALID_TARGET_SELLER);

        // Attached Auction belongs to another seller
        when(userProfileClient.getUserProfile(targetId))
                .thenReturn(Optional.of(new UserProfileSnapshot(targetId, "Seller", "Shop", null, "SELLER")));
        when(userProfileClient.getUserProfile(userId))
                .thenReturn(Optional.of(new UserProfileSnapshot(userId, "Buyer", null, null, "BUYER")));
        when(itemSnapshotClient.fetchAuctionSnapshot(auctionId))
                .thenReturn(new AuctionSnapshot(
                        auctionId, UUID.randomUUID(), null, otherSellerId, "Rolex", null,
                        BigDecimal.TEN, BigDecimal.ONE, null, "ACTIVE", "PUBLIC", null, null));

        assertThatThrownBy(() -> service.openOrGetConversation(
                userId,
                false,
                new OpenConversationRequest(
                        ChatChannelType.AUCTION,
                        targetId,
                        null,
                        new AttachedItemRequest(ChatItemType.AUCTION, auctionId, null)
                )))
                .isInstanceOf(BusinessException.class)
                .extracting(ex -> ((BusinessException) ex).getErrorCode())
                .isEqualTo(ChatErrorCode.CHAT_ATTACHED_ITEM_SELLER_MISMATCH);
        verifyNoInteractions(conversationRepository);
    }

    @Test
    void openDirectConversation_raceConflictOnInsert_shouldReloadWinnerConversation() {
        UUID buyerId = UUID.randomUUID();
        UUID sellerId = UUID.randomUUID();
        Conversation winner = Conversation.openDirect(ChatChannelType.COMMERCE, buyerId, sellerId, fixedNow);
        ConversationParticipant p1 = ConversationParticipant.create(
                winner.getConversationId(), buyerId, ChatParticipantRole.BUYER, "Buyer", null, fixedNow);
        ConversationParticipant p2 = ConversationParticipant.create(
                winner.getConversationId(), sellerId, ChatParticipantRole.SELLER, "Seller Store", null, fixedNow);

        when(userProfileClient.getUserProfile(sellerId))
                .thenReturn(Optional.of(new UserProfileSnapshot(sellerId, "Seller", "Seller Store", null, "SELLER")));
        when(userProfileClient.getUserProfile(buyerId))
                .thenReturn(Optional.of(new UserProfileSnapshot(buyerId, "Buyer", null, null, "BUYER")));

        when(conversationRepository.findDirectConversation(ChatChannelType.COMMERCE, buyerId, sellerId))
                .thenReturn(Optional.empty())
                .thenReturn(Optional.of(winner));
        when(conversationRepository.save(any())).thenThrow(new DataIntegrityViolationException("duplicate key uq_chat_conv_direct_pair"));
        when(participantRepository.findByConversationIdAndUserId(winner.getConversationId(), buyerId))
                .thenReturn(Optional.of(p1));
        when(participantRepository.findByConversationId(winner.getConversationId()))
                .thenReturn(List.of(p1, p2));

        OpenConversationResult result = service.openOrGetConversation(
                buyerId, false, new OpenConversationRequest(ChatChannelType.COMMERCE, sellerId, null, null));

        assertThat(result.created()).isFalse();
        assertThat(result.conversation().conversationId()).isEqualTo(winner.getConversationId());
    }

    @Test
    void openComplaintConversation_enforcesDisputeOwnershipAndFailClosedLegacy() {
        UUID buyerId = UUID.randomUUID();
        UUID sellerId = UUID.randomUUID();
        UUID outsiderId = UUID.randomUUID();
        UUID disputeId = UUID.randomUUID();

        when(disputeClient.getDispute("DSP-8821"))
                .thenThrow(new BusinessException(ChatErrorCode.CHAT_DISPUTE_LEGACY_PARTICIPANT_UNRESOLVED));

        assertThatThrownBy(() -> service.openOrGetConversation(
                buyerId, false, new OpenConversationRequest(ChatChannelType.COMPLAINT, null, "DSP-8821", null)))
                .isInstanceOf(BusinessException.class)
                .extracting(ex -> ((BusinessException) ex).getErrorCode())
                .isEqualTo(ChatErrorCode.CHAT_DISPUTE_LEGACY_PARTICIPANT_UNRESOLVED);

        DisputeSnapshot validDispute = new DisputeSnapshot(
                disputeId, "DSP-2026", UUID.randomUUID(), buyerId, "Buyer Name", sellerId, "Seller Shop",
                "Headphones", "Broken cable", "OPEN", true);
        when(disputeClient.getDispute(disputeId.toString())).thenReturn(validDispute);

        assertThatThrownBy(() -> service.openOrGetConversation(
                outsiderId, false, new OpenConversationRequest(ChatChannelType.COMPLAINT, null, disputeId.toString(), null)))
                .isInstanceOf(BusinessException.class)
                .extracting(ex -> ((BusinessException) ex).getErrorCode())
                .isEqualTo(ChatErrorCode.CHAT_COMPLAINT_ACCESS_DENIED);
        verifyNoInteractions(conversationRepository);
    }

    @Test
    void getMyConversations_and_getItems_shouldValidatePaginationAndMembership() {
        UUID userId = UUID.randomUUID();
        UUID convId = UUID.randomUUID();

        assertThatThrownBy(() -> service.getMyConversations(userId, "ALL", null, null, -1, 20))
                .isInstanceOf(BusinessException.class)
                .extracting(ex -> ((BusinessException) ex).getErrorCode())
                .isEqualTo(ChatErrorCode.CHAT_INVALID_DOMAIN_STATE);

        assertThatThrownBy(() -> service.getMyConversations(userId, "ALL", null, null, 0, 51))
                .isInstanceOf(BusinessException.class)
                .extracting(ex -> ((BusinessException) ex).getErrorCode())
                .isEqualTo(ChatErrorCode.CHAT_INVALID_DOMAIN_STATE);

        assertThatThrownBy(() -> service.getMyConversations(userId, "INVALID_CHAN", null, null, 0, 20))
                .isInstanceOf(BusinessException.class)
                .extracting(ex -> ((BusinessException) ex).getErrorCode())
                .isEqualTo(ChatErrorCode.CHAT_INVALID_DOMAIN_STATE);

        when(conversationRepository.findUserConversations(userId, null, null, null, 0, 20))
                .thenReturn(new ConversationPageResult(List.of(), 0, 20, 0, 0, false));
        ConversationPageResponse emptyPage = service.getMyConversations(userId, "ALL", null, null, 0, 20);
        assertThat(emptyPage.items()).isEmpty();
        verifyNoInteractions(participantRepository);

        Conversation conv = Conversation.openDirect(ChatChannelType.COMMERCE, userId, UUID.randomUUID(), fixedNow);
        when(conversationRepository.findById(convId)).thenReturn(Optional.of(conv));
        when(participantRepository.findByConversationIdAndUserId(convId, userId)).thenReturn(Optional.empty());
        assertThatThrownBy(() -> service.getConversationItems(userId, convId))
                .isInstanceOf(BusinessException.class)
                .extracting(ex -> ((BusinessException) ex).getErrorCode())
                .isEqualTo(ChatErrorCode.CHAT_FORBIDDEN);

        ConversationParticipant activeMember = ConversationParticipant.create(
                convId, userId, ChatParticipantRole.BUYER, "Buyer", null, fixedNow);
        ConversationItem item = ConversationItem.reconstitute(
                UUID.randomUUID(),
                convId,
                ChatItemType.PRODUCT,
                UUID.randomUUID(),
                null,
                "Laptop Stand",
                "{\"itemType\":\"PRODUCT\",\"price\":450000}",
                fixedNow,
                fixedNow.plusSeconds(30),
                userId,
                userId,
                2
        );
        when(participantRepository.findByConversationIdAndUserId(convId, userId)).thenReturn(Optional.of(activeMember));
        when(itemRepository.findByConversationIdOrderByLastSharedAtDesc(convId)).thenReturn(List.of(item));

        List<ConversationSharedItemResponse> items = service.getConversationItems(userId, convId);
        assertThat(items).hasSize(1);
        assertThat(items.get(0).shareCount()).isEqualTo(2);
        assertThat(items.get(0).itemSnapshot().get("price").asInt()).isEqualTo(450000);
    }

    @Test
    void openComplaint_unassignedAdmin_shouldBeRejectedWithoutOpeningOrInsertingParticipant() {
        UUID buyerId = UUID.randomUUID();
        UUID sellerId = UUID.randomUUID();
        UUID unassignedAdminId = UUID.randomUUID();
        UUID disputeId = UUID.randomUUID();

        DisputeSnapshot dispute = new DisputeSnapshot(
                disputeId, "DSP-9001", UUID.randomUUID(), buyerId, "Buyer", sellerId, "Seller",
                "Watch", "Damaged", "OPEN", true, List.of(), 1L
        );
        when(disputeClient.getDispute("DSP-9001")).thenReturn(dispute);
        when(userAuthorizationClient.getUserAuthorization(unassignedAdminId))
                .thenReturn(Optional.of(activeAdminAuth(unassignedAdminId, List.of("DISPUTE_ASSIGN"))));

        assertThatThrownBy(() -> service.openOrGetConversation(
                unassignedAdminId, true, new OpenConversationRequest(ChatChannelType.COMPLAINT, null, "DSP-9001", null)))
                .isInstanceOf(BusinessException.class)
                .extracting(ex -> ((BusinessException) ex).getErrorCode())
                .isEqualTo(ChatErrorCode.CHAT_COMPLAINT_ACCESS_DENIED);

        verifyNoInteractions(conversationRepository, participantRepository);
    }

    @Test
    void openComplaint_assignedAdminWithoutDisputeAssignAndAssignedModerator_shouldJoinWithExactAssignedRole() {
        UUID buyerId = UUID.randomUUID();
        UUID sellerId = UUID.randomUUID();
        UUID assignedModId = UUID.randomUUID();
        UUID disputeId = UUID.randomUUID();

        DisputeSnapshot dispute = new DisputeSnapshot(
                disputeId,
                "DSP-9002",
                UUID.randomUUID(),
                buyerId,
                "Buyer",
                sellerId,
                "Seller",
                "Laptop",
                "Broken screen",
                "UNDER_REVIEW",
                true,
                List.of(new AssignedAdminSnapshot(assignedModId, "MODERATOR", fixedNow.minusSeconds(60), UUID.randomUUID())),
                2L
        );
        when(disputeClient.getDispute("DSP-9002")).thenReturn(dispute);
        when(userAuthorizationClient.getUserAuthorization(assignedModId))
                .thenReturn(Optional.of(activeAdminAuth(assignedModId, List.of())));
        when(userProfileClient.getUserProfile(buyerId))
                .thenReturn(Optional.of(new UserProfileSnapshot(buyerId, "Buyer", null, null, "BUYER")));
        when(userProfileClient.getUserProfile(sellerId))
                .thenReturn(Optional.of(new UserProfileSnapshot(sellerId, "Seller", "Seller Store", null, "SELLER")));
        when(userProfileClient.getUserProfile(assignedModId))
                .thenReturn(Optional.of(new UserProfileSnapshot(assignedModId, "Mod Name", null, null, "ADMIN")));
        when(conversationRepository.findComplaintByDisputeIdOrCode(disputeId, "DSP-9002")).thenReturn(Optional.empty());
        when(conversationRepository.save(any(Conversation.class))).thenAnswer(inv -> inv.getArgument(0));
        when(participantRepository.saveAll(anyList())).thenAnswer(inv -> inv.getArgument(0));

        OpenConversationResult result = service.openOrGetConversation(
                assignedModId, true, new OpenConversationRequest(ChatChannelType.COMPLAINT, null, "DSP-9002", null));

        assertThat(result.created()).isTrue();
        assertThat(result.conversation().participants())
                .anySatisfy(p -> {
                    assertThat(p.userId()).isEqualTo(assignedModId);
                    assertThat(p.role()).isEqualTo(ChatParticipantRole.MODERATOR);
                });
    }

    @Test
    void openComplaint_assignedAdminButSuspendedDowngradedOrDeletedInUserService_shouldBeRejected403() {
        UUID buyerId = UUID.randomUUID();
        UUID sellerId = UUID.randomUUID();
        UUID staffId = UUID.randomUUID();
        UUID disputeId = UUID.randomUUID();

        DisputeSnapshot dispute = new DisputeSnapshot(
                disputeId, "DSP-9003", UUID.randomUUID(), buyerId, "Buyer", sellerId, "Seller",
                "Phone", "Defective", "OPEN", true,
                List.of(new AssignedAdminSnapshot(staffId, "ADMIN", fixedNow, UUID.randomUUID())), 1L
        );
        when(disputeClient.getDispute("DSP-9003")).thenReturn(dispute);

        // Case 1: SUSPENDED
        when(userAuthorizationClient.getUserAuthorization(staffId))
                .thenReturn(Optional.of(new UserAuthorizationSnapshot(
                        staffId, "ADMIN", "SUSPENDED", false, false, false, List.of(), fixedNow)));
        assertThatThrownBy(() -> service.openOrGetConversation(
                staffId, true, new OpenConversationRequest(ChatChannelType.COMPLAINT, null, "DSP-9003", null)))
                .isInstanceOf(BusinessException.class)
                .extracting(ex -> ((BusinessException) ex).getErrorCode())
                .isEqualTo(ChatErrorCode.CHAT_COMPLAINT_ACCESS_DENIED);

        // Case 2: Role downgraded to BUYER (stale ADMIN JWT)
        when(userAuthorizationClient.getUserAuthorization(staffId))
                .thenReturn(Optional.of(new UserAuthorizationSnapshot(
                        staffId, "BUYER", "ACTIVE", true, false, false, List.of(), fixedNow)));
        assertThatThrownBy(() -> service.openOrGetConversation(
                staffId, true, new OpenConversationRequest(ChatChannelType.COMPLAINT, null, "DSP-9003", null)))
                .isInstanceOf(BusinessException.class)
                .extracting(ex -> ((BusinessException) ex).getErrorCode())
                .isEqualTo(ChatErrorCode.CHAT_COMPLAINT_ACCESS_DENIED);

        // Case 3: Deleted / Not found (404 -> Optional.empty())
        when(userAuthorizationClient.getUserAuthorization(staffId)).thenReturn(Optional.empty());
        assertThatThrownBy(() -> service.openOrGetConversation(
                staffId, true, new OpenConversationRequest(ChatChannelType.COMPLAINT, null, "DSP-9003", null)))
                .isInstanceOf(BusinessException.class)
                .extracting(ex -> ((BusinessException) ex).getErrorCode())
                .isEqualTo(ChatErrorCode.CHAT_COMPLAINT_ACCESS_DENIED);

        verifyNoInteractions(conversationRepository, participantRepository);
    }

    @Test
    void openComplaint_downstreamAuthOrCommerceUnavailable_shouldFailClosed503() {
        UUID buyerId = UUID.randomUUID();
        UUID sellerId = UUID.randomUUID();
        UUID adminId = UUID.randomUUID();
        UUID disputeId = UUID.randomUUID();

        DisputeSnapshot dispute = new DisputeSnapshot(
                disputeId, "DSP-9004", UUID.randomUUID(), buyerId, "Buyer", sellerId, "Seller",
                "Camera", "Lens issue", "OPEN", true,
                List.of(new AssignedAdminSnapshot(adminId, "ADMIN", fixedNow, UUID.randomUUID())), 1L
        );
        when(disputeClient.getDispute("DSP-9004")).thenReturn(dispute);
        when(userAuthorizationClient.getUserAuthorization(adminId))
                .thenThrow(new BusinessException(ChatErrorCode.CHAT_DOWNSTREAM_UNAVAILABLE));

        assertThatThrownBy(() -> service.openOrGetConversation(
                adminId, true, new OpenConversationRequest(ChatChannelType.COMPLAINT, null, "DSP-9004", null)))
                .isInstanceOf(BusinessException.class)
                .extracting(ex -> ((BusinessException) ex).getErrorCode())
                .isEqualTo(ChatErrorCode.CHAT_DOWNSTREAM_UNAVAILABLE);

        when(disputeClient.getDispute("DSP-9004"))
                .thenThrow(new BusinessException(ChatErrorCode.CHAT_DOWNSTREAM_UNAVAILABLE));
        assertThatThrownBy(() -> service.openOrGetConversation(
                buyerId, false, new OpenConversationRequest(ChatChannelType.COMPLAINT, null, "DSP-9004", null)))
                .isInstanceOf(BusinessException.class)
                .extracting(ex -> ((BusinessException) ex).getErrorCode())
                .isEqualTo(ChatErrorCode.CHAT_DOWNSTREAM_UNAVAILABLE);
    }

    @Test
    void openComplaint_reassignedAdminWithInactiveRow_shouldReactivateAndSyncRole() {
        UUID buyerId = UUID.randomUUID();
        UUID sellerId = UUID.randomUUID();
        UUID adminId = UUID.randomUUID();
        UUID disputeId = UUID.randomUUID();
        Conversation existing = Conversation.openComplaint(
                buyerId, sellerId, disputeId, "DSP-9005", UUID.randomUUID(),
                "Tablet", "Scratch", "OPEN", fixedNow.minusSeconds(300));
        ConversationParticipant inactiveAdmin = ConversationParticipant.create(
                existing.getConversationId(), adminId, ChatParticipantRole.MODERATOR, "Admin", null, fixedNow.minusSeconds(300));
        inactiveAdmin.deactivate(fixedNow.minusSeconds(60));

        DisputeSnapshot dispute = new DisputeSnapshot(
                disputeId, "DSP-9005", UUID.randomUUID(), buyerId, "Buyer", sellerId, "Seller",
                "Tablet", "Scratch", "OPEN", true,
                List.of(new AssignedAdminSnapshot(adminId, "ADMIN", fixedNow, UUID.randomUUID())), 3L
        );
        when(disputeClient.getDispute("DSP-9005")).thenReturn(dispute);
        when(userAuthorizationClient.getUserAuthorization(adminId))
                .thenReturn(Optional.of(activeAdminAuth(adminId, List.of())));
        when(userProfileClient.getUserProfile(adminId))
                .thenReturn(Optional.of(new UserProfileSnapshot(adminId, "Admin", null, null, "ADMIN")));
        when(conversationRepository.findComplaintByDisputeIdOrCode(disputeId, "DSP-9005"))
                .thenReturn(Optional.of(existing));
        when(participantRepository.findByConversationIdAndUserId(existing.getConversationId(), adminId))
                .thenReturn(Optional.of(inactiveAdmin));
        when(participantRepository.findByConversationId(existing.getConversationId()))
                .thenReturn(List.of(inactiveAdmin));

        service.openOrGetConversation(
                adminId, true, new OpenConversationRequest(ChatChannelType.COMPLAINT, null, "DSP-9005", null));

        assertThat(inactiveAdmin.isActive()).isTrue();
        assertThat(inactiveAdmin.getParticipantRole()).isEqualTo(ChatParticipantRole.ADMIN);
        verify(participantRepository).save(inactiveAdmin);
    }

    @Test
    void openComplaint_buyerAndSeller_bypassAdminAuthorizationEvenWhenZeroAdminsAssigned() {
        UUID buyerId = UUID.randomUUID();
        UUID sellerId = UUID.randomUUID();
        UUID disputeId = UUID.randomUUID();
        Conversation existing = Conversation.openComplaint(
                buyerId, sellerId, disputeId, "DSP-9006", UUID.randomUUID(),
                "Bag", "Missing strap", "OPEN", fixedNow.minusSeconds(60));
        ConversationParticipant buyerParticipant = ConversationParticipant.create(
                existing.getConversationId(), buyerId, ChatParticipantRole.BUYER, "Buyer", null, fixedNow.minusSeconds(60));

        DisputeSnapshot dispute = new DisputeSnapshot(
                disputeId, "DSP-9006", UUID.randomUUID(), buyerId, "Buyer", sellerId, "Seller",
                "Bag", "Missing strap", "OPEN", true, List.of(), 0L
        );
        when(disputeClient.getDispute("DSP-9006")).thenReturn(dispute);
        when(userProfileClient.getUserProfile(buyerId))
                .thenReturn(Optional.of(new UserProfileSnapshot(buyerId, "Buyer", null, null, "BUYER")));
        when(conversationRepository.findComplaintByDisputeIdOrCode(disputeId, "DSP-9006"))
                .thenReturn(Optional.of(existing));
        when(participantRepository.findByConversationIdAndUserId(existing.getConversationId(), buyerId))
                .thenReturn(Optional.of(buyerParticipant));
        when(participantRepository.findByConversationId(existing.getConversationId()))
                .thenReturn(List.of(buyerParticipant));

        OpenConversationResult result = service.openOrGetConversation(
                buyerId, false, new OpenConversationRequest(ChatChannelType.COMPLAINT, null, "DSP-9006", null));

        assertThat(result.conversation().conversationId()).isEqualTo(existing.getConversationId());
        verifyNoInteractions(userAuthorizationClient);
    }

    @Test
    void getMyConversations_shouldReconcileRevokedStaffBeforeSqlPaginationAndStayOutsideDbTransactions() {
        UUID staffId = UUID.randomUUID();
        UUID buyerId = UUID.randomUUID();
        UUID sellerId = UUID.randomUUID();
        UUID dispute1 = UUID.randomUUID();
        UUID dispute2 = UUID.randomUUID();

        Conversation c1 = Conversation.openComplaint(
                buyerId, sellerId, dispute1, "DSP-1", UUID.randomUUID(), "Item 1", "Reason", "OPEN", fixedNow);
        Conversation c2 = Conversation.openComplaint(
                buyerId, sellerId, dispute2, "DSP-2", UUID.randomUUID(), "Item 2", "Reason", "OPEN", fixedNow);
        when(conversationRepository.findActiveStaffComplaintConversations(staffId)).thenReturn(List.of(c1, c2));

        AtomicBoolean userAuthInTx = new AtomicBoolean(true);
        AtomicBoolean disputeInTx = new AtomicBoolean(true);
        when(userAuthorizationClient.getUserAuthorization(staffId)).thenAnswer(inv -> {
            userAuthInTx.set(TransactionSynchronizationManager.isActualTransactionActive());
            return Optional.of(activeAdminAuth(staffId, List.of()));
        });
        when(disputeClient.getDispute("DSP-1")).thenAnswer(inv -> {
            disputeInTx.set(TransactionSynchronizationManager.isActualTransactionActive());
            return new DisputeSnapshot(dispute1, "DSP-1", UUID.randomUUID(), buyerId, "B", sellerId, "S",
                    "Item 1", "Reason", "OPEN", true, List.of(), 2L); // revoked!
        });
        when(disputeClient.getDispute("DSP-2")).thenAnswer(inv -> {
            disputeInTx.set(TransactionSynchronizationManager.isActualTransactionActive());
            return new DisputeSnapshot(dispute2, "DSP-2", UUID.randomUUID(), buyerId, "B", sellerId, "S",
                    "Item 2", "Reason", "OPEN", true,
                    List.of(new AssignedAdminSnapshot(staffId, "ADMIN", fixedNow, UUID.randomUUID())), 2L);
        });
        when(conversationRepository.findUserConversations(staffId, ChatChannelType.COMPLAINT, null, null, 0, 20))
                .thenReturn(new ConversationPageResult(List.of(), 0, 20, 0, 0, false));

        service.getMyConversations(staffId, "COMPLAINT", null, null, 0, 20);

        assertThat(userAuthInTx.get()).isFalse();
        assertThat(disputeInTx.get()).isFalse();
        InOrder order = inOrder(participantRepository, conversationRepository);
        order.verify(participantRepository).deactivateStaffParticipantsByConversationIdsAndUserId(
                eq(List.of(c1.getConversationId())), eq(staffId), eq(fixedNow));
        order.verify(conversationRepository).findUserConversations(
                staffId, ChatChannelType.COMPLAINT, null, null, 0, 20);
    }

    @Test
    void getConversationItems_revokedStaffWithLocalActiveRow_shouldDeactivateAndReject403OutsideTx() {
        UUID staffId = UUID.randomUUID();
        UUID buyerId = UUID.randomUUID();
        UUID sellerId = UUID.randomUUID();
        UUID disputeId = UUID.randomUUID();
        Conversation complaint = Conversation.openComplaint(
                buyerId, sellerId, disputeId, "DSP-REV", UUID.randomUUID(), "Watch", "Reason", "OPEN", fixedNow);
        ConversationParticipant staleAdminRow = ConversationParticipant.create(
                complaint.getConversationId(), staffId, ChatParticipantRole.ADMIN, "Admin", null, fixedNow);

        when(conversationRepository.findById(complaint.getConversationId())).thenReturn(Optional.of(complaint));
        when(participantRepository.findByConversationIdAndUserId(complaint.getConversationId(), staffId))
                .thenReturn(Optional.of(staleAdminRow));

        AtomicBoolean inTxDuringCheck = new AtomicBoolean(true);
        when(userAuthorizationClient.getUserAuthorization(staffId)).thenAnswer(inv -> {
            inTxDuringCheck.set(TransactionSynchronizationManager.isActualTransactionActive());
            return Optional.of(activeAdminAuth(staffId, List.of()));
        });
        when(disputeClient.getDispute("DSP-REV")).thenReturn(new DisputeSnapshot(
                disputeId, "DSP-REV", UUID.randomUUID(), buyerId, "Buyer", sellerId, "Seller",
                "Watch", "Reason", "OPEN", true, List.of(), 4L));

        assertThatThrownBy(() -> service.getConversationItems(staffId, complaint.getConversationId()))
                .isInstanceOf(BusinessException.class)
                .extracting(ex -> ((BusinessException) ex).getErrorCode())
                .isEqualTo(ChatErrorCode.CHAT_COMPLAINT_ACCESS_DENIED);

        assertThat(inTxDuringCheck.get()).isFalse();
        verify(participantRepository).deactivateStaffParticipantsByConversationIdsAndUserId(
                eq(List.of(complaint.getConversationId())), eq(staffId), eq(fixedNow));
        verifyNoInteractions(itemRepository);
    }

    @Test
    void syncDisputeAssignments_staleVersionOrDuplicateWebhook_shouldTrustLiveCommerceAndPreserveBuyerSeller() {
        UUID buyerId = UUID.randomUUID();
        UUID sellerId = UUID.randomUUID();
        UUID activeAdmin = UUID.randomUUID();
        UUID revokedAdmin = UUID.randomUUID();
        UUID disputeId = UUID.randomUUID();
        Conversation complaint = Conversation.openComplaint(
                buyerId, sellerId, disputeId, "DSP-SYNC", UUID.randomUUID(), "Item", "Reason", "OPEN", fixedNow);

        ConversationParticipant buyerP = ConversationParticipant.create(
                complaint.getConversationId(), buyerId, ChatParticipantRole.BUYER, "Buyer", null, fixedNow);
        ConversationParticipant sellerP = ConversationParticipant.create(
                complaint.getConversationId(), sellerId, ChatParticipantRole.SELLER, "Seller", null, fixedNow);
        ConversationParticipant activeAdminP = ConversationParticipant.create(
                complaint.getConversationId(), activeAdmin, ChatParticipantRole.ADMIN, "Active", null, fixedNow);
        ConversationParticipant revokedAdminP = ConversationParticipant.create(
                complaint.getConversationId(), revokedAdmin, ChatParticipantRole.MODERATOR, "Revoked", null, fixedNow);

        AtomicBoolean syncHttpInTx = new AtomicBoolean(true);
        when(disputeClient.getDispute("DSP-SYNC")).thenAnswer(inv -> {
            syncHttpInTx.set(TransactionSynchronizationManager.isActualTransactionActive());
            return new DisputeSnapshot(
                    disputeId, "DSP-SYNC", UUID.randomUUID(), buyerId, "Buyer", sellerId, "Seller",
                    "Item", "Reason", "OPEN", true,
                    List.of(new AssignedAdminSnapshot(activeAdmin, "ADMIN", fixedNow, UUID.randomUUID())), 7L);
        });
        when(conversationRepository.findComplaintByDisputeIdOrCode(disputeId, "DSP-SYNC"))
                .thenReturn(Optional.of(complaint));
        when(participantRepository.findByConversationId(complaint.getConversationId()))
                .thenReturn(List.of(buyerP, sellerP, activeAdminP, revokedAdminP));

        // Even when reportedAssignmentVersion=2 (< authoritative 7), live Commerce list dictates state
        ComplaintAssignmentSyncService.SyncResult result = syncService.syncDisputeAssignments("DSP-SYNC", 2L);

        assertThat(syncHttpInTx.get()).isFalse();
        assertThat(result.conversationExists()).isTrue();
        assertThat(result.deactivatedCount()).isEqualTo(1);
        assertThat(result.assignmentVersion()).isEqualTo(7L);
        assertThat(buyerP.isActive()).isTrue();
        assertThat(sellerP.isActive()).isTrue();
        assertThat(activeAdminP.isActive()).isTrue();
        assertThat(revokedAdminP.isActive()).isFalse();
        verify(participantRepository).save(revokedAdminP);
        verify(participantRepository, never()).save(activeAdminP);
    }

    @Test
    void addComplaintParticipant_enforcesD6ToD10_blocksUnassignedAndDisputeAssignWithoutAssignment_syncsTrustedRole() {
        UUID buyerId = UUID.randomUUID();
        UUID sellerId = UUID.randomUUID();
        UUID assignedCallerAdmin = UUID.randomUUID();
        UUID coordinatorWithDisputeAssignOnly = UUID.randomUUID();
        UUID targetModeratorId = UUID.randomUUID();
        UUID unassignedTargetAdmin = UUID.randomUUID();
        UUID disputeId = UUID.randomUUID();

        Conversation complaint = Conversation.openComplaint(
                buyerId, sellerId, disputeId, "DSP-API7", UUID.randomUUID(), "Item", "Reason", "OPEN", fixedNow);
        UUID convId = complaint.getConversationId();

        // 1. Non-admin caller -> 403 CHAT_ADMIN_REQUIRED
        assertThatThrownBy(() -> service.addComplaintParticipant(
                buyerId, false, convId, new AddComplaintParticipantRequest(targetModeratorId, ChatParticipantRole.MODERATOR)))
                .isInstanceOf(BusinessException.class)
                .extracting(e -> ((BusinessException) e).getErrorCode())
                .isEqualTo(ChatErrorCode.CHAT_ADMIN_REQUIRED);

        // 2. Non-COMPLAINT channel -> 400 CHAT_PARTICIPANT_ADD_ONLY_FOR_COMPLAINT
        Conversation direct = Conversation.openDirect(ChatChannelType.COMMERCE, buyerId, sellerId, fixedNow);
        when(conversationRepository.findById(direct.getConversationId())).thenReturn(Optional.of(direct));
        assertThatThrownBy(() -> service.addComplaintParticipant(
                assignedCallerAdmin, true, direct.getConversationId(),
                new AddComplaintParticipantRequest(targetModeratorId, ChatParticipantRole.ADMIN)))
                .isInstanceOf(BusinessException.class)
                .extracting(e -> ((BusinessException) e).getErrorCode())
                .isEqualTo(ChatErrorCode.CHAT_PARTICIPANT_ADD_ONLY_FOR_COMPLAINT);

        // 3. Invalid non-staff role in payload -> 400 CHAT_PARTICIPANT_ROLE_INVALID
        assertThatThrownBy(() -> service.addComplaintParticipant(
                assignedCallerAdmin, true, convId,
                new AddComplaintParticipantRequest(targetModeratorId, ChatParticipantRole.BUYER)))
                .isInstanceOf(BusinessException.class)
                .extracting(e -> ((BusinessException) e).getErrorCode())
                .isEqualTo(ChatErrorCode.CHAT_PARTICIPANT_ROLE_INVALID);

        // 4. Caller has DISPUTE_ASSIGN in User Service BUT NO active Commerce assignment on THIS dispute -> 403!
        DisputeSnapshot snapshot = new DisputeSnapshot(
                disputeId, "DSP-API7", UUID.randomUUID(), buyerId, "Buyer", sellerId, "Seller",
                "Item", "Reason", "OPEN", true,
                List.of(
                        new AssignedAdminSnapshot(assignedCallerAdmin, "ADMIN", fixedNow, UUID.randomUUID()),
                        new AssignedAdminSnapshot(targetModeratorId, "MODERATOR", fixedNow, UUID.randomUUID())
                ),
                3L
        );
        when(conversationRepository.findById(convId)).thenReturn(Optional.of(complaint));
        when(userAuthorizationClient.getUserAuthorization(coordinatorWithDisputeAssignOnly))
                .thenReturn(Optional.of(activeAdminAuth(coordinatorWithDisputeAssignOnly, List.of("DISPUTE_ASSIGN"))));
        when(disputeClient.getDispute("DSP-API7")).thenReturn(snapshot);

        assertThatThrownBy(() -> service.addComplaintParticipant(
                coordinatorWithDisputeAssignOnly, true, convId,
                new AddComplaintParticipantRequest(targetModeratorId, ChatParticipantRole.MODERATOR)))
                .isInstanceOf(BusinessException.class)
                .extracting(e -> ((BusinessException) e).getErrorCode())
                .isEqualTo(ChatErrorCode.CHAT_COMPLAINT_ACCESS_DENIED);
        verify(conversationRepository, never()).findByIdForUpdate(convId);

        // 5. Target NOT assigned in Commerce -> 403 (API 7 never creates Commerce assignments)
        when(userAuthorizationClient.getUserAuthorization(assignedCallerAdmin))
                .thenReturn(Optional.of(activeAdminAuth(assignedCallerAdmin, List.of())));
        when(userAuthorizationClient.getUserAuthorization(unassignedTargetAdmin))
                .thenReturn(Optional.of(activeAdminAuth(unassignedTargetAdmin, List.of())));
        assertThatThrownBy(() -> service.addComplaintParticipant(
                assignedCallerAdmin, true, convId,
                new AddComplaintParticipantRequest(unassignedTargetAdmin, ChatParticipantRole.ADMIN)))
                .isInstanceOf(BusinessException.class)
                .extracting(e -> ((BusinessException) e).getErrorCode())
                .isEqualTo(ChatErrorCode.CHAT_COMPLAINT_ACCESS_DENIED);

        // 6. Valid caller & target assigned as MODERATOR, even if payload requests role=ADMIN -> synced to MODERATOR!
        when(userAuthorizationClient.getUserAuthorization(targetModeratorId))
                .thenReturn(Optional.of(activeAdminAuth(targetModeratorId, List.of())));
        when(userProfileClient.getUserProfile(targetModeratorId))
                .thenReturn(Optional.of(new UserProfileSnapshot(targetModeratorId, "Mod Elena", null, null, "ADMIN")));
        when(conversationRepository.findByIdForUpdate(convId)).thenReturn(Optional.of(complaint));
        when(participantRepository.findByConversationIdAndUserId(convId, targetModeratorId)).thenReturn(Optional.empty());
        when(participantRepository.save(any())).thenAnswer(inv -> inv.getArgument(0));
        when(conversationRepository.save(any())).thenAnswer(inv -> inv.getArgument(0));
        when(messageRepository.save(any())).thenAnswer(inv -> inv.getArgument(0));
        when(outboxEventRepository.save(any())).thenAnswer(inv -> inv.getArgument(0));

        ConversationParticipantResponse added = service.addComplaintParticipant(
                assignedCallerAdmin, true, convId,
                new AddComplaintParticipantRequest(targetModeratorId, ChatParticipantRole.ADMIN));

        assertThat(added.userId()).isEqualTo(targetModeratorId);
        assertThat(added.role()).isEqualTo(ChatParticipantRole.MODERATOR);
        assertThat(added.unreadCount()).isZero();

        org.mockito.ArgumentCaptor<ChatMessage> msgCaptor = org.mockito.ArgumentCaptor.forClass(ChatMessage.class);
        verify(messageRepository).save(msgCaptor.capture());
        assertThat(msgCaptor.getValue().getMessageType()).isEqualTo(ChatMessageType.SYSTEM);
        assertThat(msgCaptor.getValue().getSenderRole()).isEqualTo(ChatSenderRole.SYSTEM);

        org.mockito.ArgumentCaptor<ChatOutboxEvent> outboxCaptor = org.mockito.ArgumentCaptor.forClass(ChatOutboxEvent.class);
        verify(outboxEventRepository).save(outboxCaptor.capture());
        assertThat(outboxCaptor.getValue().getEventType()).isEqualTo(ChatOutboxEventType.CHAT_MESSAGE_CREATED);
        verify(participantRepository).incrementUnreadCountForOtherActiveParticipants(convId, targetModeratorId, fixedNow);

        // 7. Commerce outage -> fail-closed 503
        when(disputeClient.getDispute("DSP-API7"))
                .thenThrow(new BusinessException(ChatErrorCode.CHAT_DOWNSTREAM_UNAVAILABLE));
        assertThatThrownBy(() -> service.addComplaintParticipant(
                assignedCallerAdmin, true, convId,
                new AddComplaintParticipantRequest(targetModeratorId, ChatParticipantRole.MODERATOR)))
                .isInstanceOf(BusinessException.class)
                .extracting(e -> ((BusinessException) e).getErrorCode())
                .isEqualTo(ChatErrorCode.CHAT_DOWNSTREAM_UNAVAILABLE);
    }

    private static UserAuthorizationSnapshot activeAdminAuth(UUID userId, List<String> permissions) {
        return new UserAuthorizationSnapshot(
                userId, "ADMIN", "ACTIVE", true, false, true, permissions, Instant.parse("2026-11-17T10:00:00Z"));
    }
}
