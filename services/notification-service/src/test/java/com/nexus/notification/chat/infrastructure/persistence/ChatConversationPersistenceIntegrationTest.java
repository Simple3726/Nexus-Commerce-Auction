package com.nexus.notification.chat.infrastructure.persistence;

import com.nexus.common.exception.BusinessException;
import com.nexus.notification.chat.application.dto.request.OpenConversationRequest;
import com.nexus.notification.chat.application.dto.request.OpenConversationRequest.AttachedItemRequest;
import com.nexus.notification.chat.application.dto.response.ConversationPageResponse;
import com.nexus.notification.chat.application.dto.response.ConversationSharedItemResponse;
import com.nexus.notification.chat.application.port.in.ChatConversationUseCase;
import com.nexus.notification.chat.application.port.in.ChatConversationUseCase.OpenConversationResult;
import com.nexus.notification.chat.application.port.out.DisputeClientPort;
import com.nexus.notification.chat.application.port.out.DisputeClientPort.AssignedAdminSnapshot;
import com.nexus.notification.chat.application.port.out.DisputeClientPort.DisputeSnapshot;
import com.nexus.notification.chat.application.port.out.ItemSnapshotClientPort;
import com.nexus.notification.chat.application.port.out.ItemSnapshotClientPort.AuctionSnapshot;
import com.nexus.notification.chat.application.port.out.ItemSnapshotClientPort.ProductSnapshot;
import com.nexus.notification.chat.application.port.out.ItemSnapshotClientPort.VariantAttributeSnapshot;
import com.nexus.notification.chat.application.port.out.UserAuthorizationClientPort;
import com.nexus.notification.chat.application.port.out.UserAuthorizationClientPort.UserAuthorizationSnapshot;
import com.nexus.notification.chat.application.port.out.UserProfileClientPort;
import com.nexus.notification.chat.application.port.out.UserProfileClientPort.UserProfileSnapshot;
import com.nexus.notification.chat.application.service.ComplaintAssignmentSyncService;
import com.nexus.notification.chat.domain.exception.ChatErrorCode;
import com.nexus.notification.chat.domain.model.ChatChannelType;
import com.nexus.notification.chat.domain.model.ChatItemType;
import com.nexus.notification.chat.domain.model.ChatParticipantRole;
import com.nexus.notification.chat.infrastructure.persistence.repository.ChatConversationItemSpringDataRepository;
import com.nexus.notification.chat.infrastructure.persistence.repository.ChatConversationParticipantSpringDataRepository;
import com.nexus.notification.chat.infrastructure.persistence.repository.ChatConversationSpringDataRepository;
import com.nexus.notification.infrastructure.persistence.AbstractPostgresIntegrationTest;
import java.math.BigDecimal;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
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
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.oauth2.jwt.JwtDecoder;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.when;

@SpringBootTest(properties = "spring.task.scheduling.enabled=false")
class ChatConversationPersistenceIntegrationTest extends AbstractPostgresIntegrationTest {

    @Autowired
    private ChatConversationUseCase conversationUseCase;

    @Autowired
    private ComplaintAssignmentSyncService syncService;

    @Autowired
    private ChatConversationSpringDataRepository conversationJpaRepo;

    @Autowired
    private ChatConversationParticipantSpringDataRepository participantJpaRepo;

    @Autowired
    private ChatConversationItemSpringDataRepository itemJpaRepo;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @MockBean
    private UserProfileClientPort userProfileClient;

    @MockBean
    private UserAuthorizationClientPort userAuthorizationClient;

    @MockBean
    private ItemSnapshotClientPort itemSnapshotClient;

    @MockBean
    private DisputeClientPort disputeClient;

    @MockBean
    private JwtDecoder jwtDecoder;

    private UUID buyerId;
    private UUID sellerId;
    private UUID otherUserId;
    private UUID adminId;
    private UUID otherAdminId;

    @BeforeEach
    void cleanDbAndStubBaseUsers() {
        cleanChatTables();
        buyerId = UUID.randomUUID();
        sellerId = UUID.randomUUID();
        otherUserId = UUID.randomUUID();
        adminId = UUID.randomUUID();
        otherAdminId = UUID.randomUUID();

        when(userProfileClient.getUserProfile(buyerId))
                .thenReturn(Optional.of(new UserProfileSnapshot(buyerId, "Minh Buyer", null, null, "BUYER")));
        when(userProfileClient.getUserProfile(sellerId))
                .thenReturn(Optional.of(new UserProfileSnapshot(sellerId, "Shop Owner", "Nexus Audio Lab", "https://img/shop.png", "SELLER")));
        when(userProfileClient.getUserProfile(otherUserId))
                .thenReturn(Optional.of(new UserProfileSnapshot(otherUserId, "Other User", null, null, "BUYER")));
        when(userProfileClient.getUserProfile(adminId))
                .thenReturn(Optional.of(new UserProfileSnapshot(adminId, "Admin Nexus", null, null, "ADMIN")));
        when(userProfileClient.getUserProfile(otherAdminId))
                .thenReturn(Optional.of(new UserProfileSnapshot(otherAdminId, "Second Admin", null, null, "ADMIN")));

        when(userAuthorizationClient.getUserAuthorization(adminId))
                .thenReturn(Optional.of(new UserAuthorizationSnapshot(
                        adminId, "ADMIN", "ACTIVE", true, false, true, List.of(), Instant.now())));
        when(userAuthorizationClient.getUserAuthorization(otherAdminId))
                .thenReturn(Optional.of(new UserAuthorizationSnapshot(
                        otherAdminId, "ADMIN", "ACTIVE", true, false, true, List.of(), Instant.now())));
    }

    @AfterEach
    void cleanChatTables() {
        itemJpaRepo.deleteAllInBatch();
        participantJpaRepo.deleteAllInBatch();
        conversationJpaRepo.deleteAllInBatch();
    }

    @Test
    void concurrentOpenSameDirectChannel_shouldCreateSingleConversationWithNoOrphanParticipants() throws Exception {
        int threads = 5;
        ExecutorService pool = Executors.newFixedThreadPool(threads);
        CountDownLatch gate = new CountDownLatch(1);
        List<Future<OpenConversationResult>> futures = new ArrayList<>();

        try {
            for (int i = 0; i < threads; i++) {
                futures.add(pool.submit(() -> {
                    gate.await(5, TimeUnit.SECONDS);
                    return conversationUseCase.openOrGetConversation(
                            buyerId,
                            false,
                            new OpenConversationRequest(ChatChannelType.COMMERCE, sellerId, null, null)
                    );
                }));
            }
            gate.countDown();

            Set<UUID> conversationIds = new HashSet<>();
            int createdCount = 0;
            for (Future<OpenConversationResult> f : futures) {
                OpenConversationResult res = f.get(15, TimeUnit.SECONDS);
                conversationIds.add(res.conversation().conversationId());
                if (res.created()) {
                    createdCount++;
                }
            }

            assertThat(conversationIds).hasSize(1);
            assertThat(createdCount).isEqualTo(1);
            assertThat(conversationJpaRepo.count()).isEqualTo(1);
            assertThat(participantJpaRepo.count()).isEqualTo(2);
            // Opened without attachedItem -> no fake shared item row created
            assertThat(itemJpaRepo.count()).isZero();
        } finally {
            pool.shutdownNow();
        }
    }

    @Test
    void sameBuyerSellerPair_allowsSeparateCommerceAndAuctionConversations_andCanonicalComplaintConcurrency() throws Exception {
        UUID auctionId = UUID.randomUUID();
        when(itemSnapshotClient.fetchAuctionSnapshot(auctionId))
                .thenReturn(new AuctionSnapshot(
                        auctionId, UUID.randomUUID(), null, sellerId, "Rolex Vintage", "https://img/rolex.jpg",
                        BigDecimal.valueOf(50000000), BigDecimal.valueOf(40000000), null, "ACTIVE", "PUBLIC", null, null));

        OpenConversationResult commerceRes = conversationUseCase.openOrGetConversation(
                buyerId, false, new OpenConversationRequest(ChatChannelType.COMMERCE, sellerId, null, null));
        OpenConversationResult auctionRes = conversationUseCase.openOrGetConversation(
                buyerId,
                false,
                new OpenConversationRequest(
                        ChatChannelType.AUCTION,
                        sellerId,
                        null,
                        new AttachedItemRequest(ChatItemType.AUCTION, auctionId, null)
                )
        );

        assertThat(commerceRes.created()).isTrue();
        assertThat(auctionRes.created()).isTrue();
        assertThat(commerceRes.conversation().conversationId()).isNotEqualTo(auctionRes.conversation().conversationId());

        UUID disputeId = UUID.randomUUID();
        DisputeSnapshot dispute = new DisputeSnapshot(
                disputeId, "DSP-CANON-01", UUID.randomUUID(), buyerId, "Minh Buyer", sellerId, "Nexus Audio Lab",
                "Sony WH-1000XM5", "Not working", "OPEN", true);
        when(disputeClient.getDispute("DSP-CANON-01")).thenReturn(dispute);
        when(disputeClient.getDispute(disputeId.toString())).thenReturn(dispute);

        ExecutorService pool = Executors.newFixedThreadPool(2);
        CountDownLatch gate = new CountDownLatch(1);
        try {
            Future<OpenConversationResult> fCode = pool.submit(() -> {
                gate.await(5, TimeUnit.SECONDS);
                return conversationUseCase.openOrGetConversation(
                        buyerId, false, new OpenConversationRequest(ChatChannelType.COMPLAINT, null, "DSP-CANON-01", null));
            });
            Future<OpenConversationResult> fUuid = pool.submit(() -> {
                gate.await(5, TimeUnit.SECONDS);
                return conversationUseCase.openOrGetConversation(
                        sellerId, false, new OpenConversationRequest(ChatChannelType.COMPLAINT, null, disputeId.toString(), null));
            });
            gate.countDown();

            OpenConversationResult r1 = fCode.get(15, TimeUnit.SECONDS);
            OpenConversationResult r2 = fUuid.get(15, TimeUnit.SECONDS);
            assertThat(r1.conversation().conversationId()).isEqualTo(r2.conversation().conversationId());
            assertThat(r1.conversation().complaintDetail().disputeCode()).isEqualTo("DSP-CANON-01");
            assertThat(conversationJpaRepo.count()).isEqualTo(3);
        } finally {
            pool.shutdownNow();
        }
    }

    @Test
    void sharedItems_shouldUpsertDistinctVariantsPreserveFirstSharedAtAndBlockUnauthorized() throws InterruptedException {
        UUID productA = UUID.randomUUID();
        UUID productB = UUID.randomUUID();
        UUID variantB = UUID.randomUUID();

        when(itemSnapshotClient.fetchProductSnapshot(productA, null))
                .thenReturn(new ProductSnapshot(
                        productA, null, sellerId, "Mechanical Keyboard", "https://img/kb.jpg",
                        BigDecimal.valueOf(2500000), "VND", "ACTIVE", null, null, null, List.of()));
        when(itemSnapshotClient.fetchProductSnapshot(productB, variantB))
                .thenReturn(new ProductSnapshot(
                        productB, variantB, sellerId, "Gaming Mouse", "https://img/mouse.jpg",
                        BigDecimal.valueOf(1200000), "VND", "ACTIVE", "White Edition", "MS-WHT", "ACTIVE",
                        List.of(new VariantAttributeSnapshot(UUID.randomUUID(), "White"))));

        OpenConversationResult firstOpen = conversationUseCase.openOrGetConversation(
                buyerId,
                false,
                new OpenConversationRequest(
                        ChatChannelType.COMMERCE,
                        sellerId,
                        null,
                        new AttachedItemRequest(ChatItemType.PRODUCT, productA, null)
                )
        );
        UUID convId = firstOpen.conversation().conversationId();

        List<ConversationSharedItemResponse> itemsAfterFirst = conversationUseCase.getConversationItems(buyerId, convId);
        assertThat(itemsAfterFirst).hasSize(1);
        Instant firstSharedAt = itemsAfterFirst.get(0).firstSharedAt();
        assertThat(itemsAfterFirst.get(0).lastSharedAt()).isEqualTo(firstSharedAt);
        assertThat(itemsAfterFirst.get(0).shareCount()).isEqualTo(1);

        Thread.sleep(20);

        // Re-open with same productA (null variant) -> updates lastSharedAt & shareCount, keeps firstSharedAt
        OpenConversationResult secondOpen = conversationUseCase.openOrGetConversation(
                buyerId,
                false,
                new OpenConversationRequest(
                        ChatChannelType.COMMERCE,
                        sellerId,
                        null,
                        new AttachedItemRequest(ChatItemType.PRODUCT, productA, null)
                )
        );
        assertThat(secondOpen.created()).isFalse();
        assertThat(secondOpen.conversation().conversationId()).isEqualTo(convId);

        Thread.sleep(20);

        // Re-open with productB + variantB -> distinct item added and ordered first
        conversationUseCase.openOrGetConversation(
                buyerId,
                false,
                new OpenConversationRequest(
                        ChatChannelType.COMMERCE,
                        sellerId,
                        null,
                        new AttachedItemRequest(ChatItemType.PRODUCT, productB, variantB)
                )
        );

        List<ConversationSharedItemResponse> finalItems = conversationUseCase.getConversationItems(sellerId, convId);
        assertThat(finalItems).hasSize(2);
        assertThat(finalItems.get(0).itemId()).isEqualTo(productB);
        assertThat(finalItems.get(0).variantId()).isEqualTo(variantB);
        assertThat(finalItems.get(0).shareCount()).isEqualTo(1);

        assertThat(finalItems.get(1).itemId()).isEqualTo(productA);
        assertThat(finalItems.get(1).firstSharedAt()).isEqualTo(firstSharedAt);
        assertThat(finalItems.get(1).lastSharedAt()).isAfter(firstSharedAt);
        assertThat(finalItems.get(1).shareCount()).isEqualTo(2);

        // Cross-conversation unauthorized user blocked
        assertThatThrownBy(() -> conversationUseCase.getConversationItems(otherUserId, convId))
                .isInstanceOf(BusinessException.class)
                .extracting(ex -> ((BusinessException) ex).getErrorCode())
                .isEqualTo(ChatErrorCode.CHAT_FORBIDDEN);

        // Unassigned ADMIN also blocked from viewing private COMMERCE shared items
        assertThatThrownBy(() -> conversationUseCase.getConversationItems(adminId, convId))
                .isInstanceOf(BusinessException.class)
                .extracting(ex -> ((BusinessException) ex).getErrorCode())
                .isEqualTo(ChatErrorCode.CHAT_FORBIDDEN);
    }

    @Test
    void getMyConversations_filtersKeywordSearchStableSortPrivacyIsolationAndNoCrossSchemaFks() {
        // Verify V4 has zero cross-schema foreign keys
        Integer crossSchemaFkCount = jdbcTemplate.queryForObject("""
                SELECT COUNT(*)
                FROM information_schema.table_constraints tc
                JOIN information_schema.constraint_column_usage ccu
                  ON tc.constraint_name = ccu.constraint_name
                 AND tc.table_schema = ccu.table_schema
                WHERE tc.constraint_type = 'FOREIGN KEY'
                  AND tc.table_schema = 'notification_svc'
                  AND tc.table_name LIKE 'chat_%'
                  AND ccu.table_schema <> 'notification_svc'
                """, Integer.class);
        assertThat(crossSchemaFkCount).isZero();

        // Empty list for new user
        assertThat(conversationUseCase.getMyConversations(otherUserId, "ALL", null, null, 0, 20).items()).isEmpty();

        UUID productId = UUID.randomUUID();
        when(itemSnapshotClient.fetchProductSnapshot(productId, null))
                .thenReturn(new ProductSnapshot(
                        productId, null, sellerId, "100% Vintage Headphones", null,
                        BigDecimal.valueOf(3000000), "VND", "ACTIVE", null, null, null, List.of()));

        UUID c1 = conversationUseCase.openOrGetConversation(
                buyerId,
                false,
                new OpenConversationRequest(
                        ChatChannelType.COMMERCE,
                        sellerId,
                        null,
                        new AttachedItemRequest(ChatItemType.PRODUCT, productId, null)
                )
        ).conversation().conversationId();

        UUID c2 = conversationUseCase.openOrGetConversation(
                buyerId, false, new OpenConversationRequest(ChatChannelType.AUCTION, sellerId, null, null)
        ).conversation().conversationId();

        // Force identical created_at and null last_message_at to test deterministic conversation_id DESC tie-break
        Timestamp equalTs = Timestamp.from(Instant.parse("2026-11-17T09:00:00Z"));
        jdbcTemplate.update(
                "UPDATE notification_svc.chat_conversations SET created_at = ?, last_message_at = NULL",
                equalTs
        );

        ConversationPageResponse allBuyer = conversationUseCase.getMyConversations(buyerId, "ALL", "BUYER", null, 0, 20);
        assertThat(allBuyer.totalElements()).isEqualTo(2);
        List<UUID> expectedOrder = List.of(c1, c2).stream()
                .sorted((a, b) -> b.toString().compareTo(a.toString()))
                .toList();
        assertThat(allBuyer.items()).extracting(i -> i.conversationId()).containsExactlyElementsOf(expectedOrder);
        assertThat(allBuyer.items().get(0).unreadCount()).isZero();

        // Admin cannot see private COMMERCE/AUCTION conversations
        assertThat(conversationUseCase.getMyConversations(adminId, "ALL", null, null, 0, 20).items()).isEmpty();

        // Role filter as SELLER returns conversations where sellerId has participantRole SELLER
        ConversationPageResponse sellerView = conversationUseCase.getMyConversations(sellerId, "AUCTION", "SELLER", null, 0, 20);
        assertThat(sellerView.totalElements()).isEqualTo(1);
        assertThat(sellerView.items().get(0).conversationId()).isEqualTo(c2);

        // Keyword search matching shop name & item title including literal '%' wildcard safety
        assertThat(conversationUseCase.getMyConversations(buyerId, "ALL", null, "Audio Lab", 0, 20).totalElements())
                .isEqualTo(2);
        ConversationPageResponse percentMatch = conversationUseCase.getMyConversations(buyerId, "ALL", null, "100%", 0, 20);
        assertThat(percentMatch.totalElements()).isEqualTo(1);
        assertThat(percentMatch.items().get(0).conversationId()).isEqualTo(c1);

        // Inactive participant must lose visibility in API 2 and API 5
        jdbcTemplate.update(
                "UPDATE notification_svc.chat_conversation_participants SET is_active = FALSE WHERE conversation_id = ? AND user_id = ?",
                c2, buyerId
        );
        assertThat(conversationUseCase.getMyConversations(buyerId, "AUCTION", null, null, 0, 20).items()).isEmpty();
        assertThatThrownBy(() -> conversationUseCase.getConversationItems(buyerId, c2))
                .isInstanceOf(BusinessException.class)
                .extracting(ex -> ((BusinessException) ex).getErrorCode())
                .isEqualTo(ChatErrorCode.CHAT_FORBIDDEN);
    }

    @Test
    void securityFix2_assignedModeratorConcurrentJoin_andUnassignedAdminBlockedInPostgres() throws Exception {
        UUID disputeId = UUID.randomUUID();
        DisputeSnapshot dispute = new DisputeSnapshot(
                disputeId,
                "DSP-SEC-01",
                UUID.randomUUID(),
                buyerId,
                "Minh Buyer",
                sellerId,
                "Nexus Audio Lab",
                "Sony Amplifier",
                "Dead channel",
                "UNDER_REVIEW",
                true,
                List.of(new AssignedAdminSnapshot(adminId, "MODERATOR", Instant.now(), otherAdminId)),
                1L
        );
        when(disputeClient.getDispute("DSP-SEC-01")).thenReturn(dispute);

        // Unassigned otherAdminId cannot open or join
        assertThatThrownBy(() -> conversationUseCase.openOrGetConversation(
                otherAdminId, true, new OpenConversationRequest(ChatChannelType.COMPLAINT, null, "DSP-SEC-01", null)))
                .isInstanceOf(BusinessException.class)
                .extracting(ex -> ((BusinessException) ex).getErrorCode())
                .isEqualTo(ChatErrorCode.CHAT_COMPLAINT_ACCESS_DENIED);
        assertThat(conversationJpaRepo.count()).isZero();
        assertThat(participantJpaRepo.count()).isZero();

        // Buyer opens COMPLAINT first (even before any admin joins, Buyer & Seller exist cleanly)
        UUID convId = conversationUseCase.openOrGetConversation(
                buyerId, false, new OpenConversationRequest(ChatChannelType.COMPLAINT, null, "DSP-SEC-01", null))
                .conversation().conversationId();

        // Concurrent 5-thread join by assigned MODERATOR adminId -> exactly 1 MODERATOR participant row
        ExecutorService pool = Executors.newFixedThreadPool(5);
        CountDownLatch gate = new CountDownLatch(1);
        List<Future<OpenConversationResult>> futures = new ArrayList<>();
        try {
            for (int i = 0; i < 5; i++) {
                futures.add(pool.submit(() -> {
                    gate.await(5, TimeUnit.SECONDS);
                    return conversationUseCase.openOrGetConversation(
                            adminId, true, new OpenConversationRequest(ChatChannelType.COMPLAINT, null, "DSP-SEC-01", null));
                }));
            }
            gate.countDown();
            for (Future<OpenConversationResult> future : futures) {
                assertThat(future.get(15, TimeUnit.SECONDS).conversation().conversationId()).isEqualTo(convId);
            }
        } finally {
            pool.shutdownNow();
        }

        Integer staffRows = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM notification_svc.chat_conversation_participants WHERE conversation_id = ? AND user_id = ? AND is_active = TRUE AND participant_role = 'MODERATOR'",
                Integer.class, convId, adminId);
        assertThat(staffRows).isEqualTo(1);
        assertThat(participantJpaRepo.count()).isEqualTo(3L);
    }

    @Test
    void securityFix2_stalePhaseDParticipant_reconciledOnApi2AndApi5AndReactivatedWhenReassigned() {
        UUID revokedDisputeId = UUID.randomUUID();
        UUID activeDisputeId = UUID.randomUUID();

        // Dispute 1: adminId & otherAdminId are currently NOT assigned in Commerce, yet a legacy Phase D row exists
        when(disputeClient.getDispute("DSP-STALE-01")).thenReturn(new DisputeSnapshot(
                revokedDisputeId, "DSP-STALE-01", UUID.randomUUID(), buyerId, "Minh Buyer", sellerId, "Nexus Audio Lab",
                "Gaming Laptop Stale", "Old screen issue", "OPEN", true, List.of(), 2L));
        // Dispute 2: otherAdminId IS assigned
        when(disputeClient.getDispute("DSP-ACT-02")).thenReturn(new DisputeSnapshot(
                activeDisputeId, "DSP-ACT-02", UUID.randomUUID(), buyerId, "Minh Buyer", sellerId, "Nexus Audio Lab",
                "Gaming Laptop Active", "Battery defect", "OPEN", true,
                List.of(new AssignedAdminSnapshot(otherAdminId, "ADMIN", Instant.now(), UUID.randomUUID())), 1L));

        UUID staleConvId = conversationUseCase.openOrGetConversation(
                buyerId, false, new OpenConversationRequest(ChatChannelType.COMPLAINT, null, "DSP-STALE-01", null))
                .conversation().conversationId();
        UUID activeConvId = conversationUseCase.openOrGetConversation(
                otherAdminId, true, new OpenConversationRequest(ChatChannelType.COMPLAINT, null, "DSP-ACT-02", null))
                .conversation().conversationId();

        // Inject legacy Phase D stale active ADMIN rows in DB for adminId and otherAdminId on DSP-STALE-01
        jdbcTemplate.update("""
                INSERT INTO notification_svc.chat_conversation_participants
                    (id, conversation_id, user_id, participant_role, display_name, joined_at, is_active, created_at, updated_at)
                VALUES (gen_random_uuid(), ?, ?, 'ADMIN', 'Legacy Admin', NOW(), TRUE, NOW(), NOW()),
                       (gen_random_uuid(), ?, ?, 'ADMIN', 'Legacy Other Admin', NOW(), TRUE, NOW(), NOW())
                """, staleConvId, adminId, staleConvId, otherAdminId);

        // API 2 keyword search for otherAdminId reconciles DSP-STALE-01 BEFORE pagination -> totalElements=1, zero leakage
        ConversationPageResponse adminPage = conversationUseCase.getMyConversations(
                otherAdminId, "COMPLAINT", null, "Laptop", 0, 20);
        assertThat(adminPage.totalElements()).isEqualTo(1L);
        assertThat(adminPage.totalPages()).isEqualTo(1);
        assertThat(adminPage.items()).extracting(i -> i.conversationId()).containsExactly(activeConvId);

        Boolean otherAdminStillActive = jdbcTemplate.queryForObject(
                "SELECT is_active FROM notification_svc.chat_conversation_participants WHERE conversation_id = ? AND user_id = ?",
                Boolean.class, staleConvId, otherAdminId);
        assertThat(otherAdminStillActive).isFalse();

        // API 5 on DSP-STALE-01 by adminId (who still had stale is_active=TRUE) -> deactivates row & throws 403
        assertThatThrownBy(() -> conversationUseCase.getConversationItems(adminId, staleConvId))
                .isInstanceOf(BusinessException.class)
                .extracting(ex -> ((BusinessException) ex).getErrorCode())
                .isEqualTo(ChatErrorCode.CHAT_COMPLAINT_ACCESS_DENIED);

        Boolean staleAdminNowInactive = jdbcTemplate.queryForObject(
                "SELECT is_active FROM notification_svc.chat_conversation_participants WHERE conversation_id = ? AND user_id = ?",
                Boolean.class, staleConvId, adminId);
        assertThat(staleAdminNowInactive).isFalse();

        // Re-assign adminId in Commerce -> API 1 reactivates row cleanly without duplicate key violation
        when(disputeClient.getDispute("DSP-STALE-01")).thenReturn(new DisputeSnapshot(
                revokedDisputeId, "DSP-STALE-01", UUID.randomUUID(), buyerId, "Minh Buyer", sellerId, "Nexus Audio Lab",
                "Gaming Laptop Stale", "Old screen issue", "OPEN", true,
                List.of(new AssignedAdminSnapshot(adminId, "ADMIN", Instant.now(), otherAdminId)), 3L));

        OpenConversationResult rejoined = conversationUseCase.openOrGetConversation(
                adminId, true, new OpenConversationRequest(ChatChannelType.COMPLAINT, null, "DSP-STALE-01", null));
        assertThat(rejoined.conversation().conversationId()).isEqualTo(staleConvId);

        Boolean adminReactivated = jdbcTemplate.queryForObject(
                "SELECT is_active FROM notification_svc.chat_conversation_participants WHERE conversation_id = ? AND user_id = ?",
                Boolean.class, staleConvId, adminId);
        assertThat(adminReactivated).isTrue();
    }

    @Test
    void securityFix2_internalSyncEndpointService_preservesMessagesBuyerSellerAndHandlesStaleVersion() {
        UUID disputeId = UUID.randomUUID();
        when(disputeClient.getDispute("DSP-SYNC-PG")).thenReturn(new DisputeSnapshot(
                disputeId, "DSP-SYNC-PG", UUID.randomUUID(), buyerId, "Minh Buyer", sellerId, "Nexus Audio Lab",
                "Monitor", "Dead pixel", "OPEN", true,
                List.of(
                        new AssignedAdminSnapshot(adminId, "ADMIN", Instant.now(), UUID.randomUUID()),
                        new AssignedAdminSnapshot(otherAdminId, "MODERATOR", Instant.now(), UUID.randomUUID())
                ), 2L));

        UUID convId = conversationUseCase.openOrGetConversation(
                adminId, true, new OpenConversationRequest(ChatChannelType.COMPLAINT, null, "DSP-SYNC-PG", null))
                .conversation().conversationId();
        conversationUseCase.openOrGetConversation(
                otherAdminId, true, new OpenConversationRequest(ChatChannelType.COMPLAINT, null, "DSP-SYNC-PG", null));

        // Seed a persisted chat_messages row by the soon-to-be-revoked admin to prove message history is preserved
        UUID msgId = UUID.randomUUID();
        jdbcTemplate.update("""
                INSERT INTO notification_svc.chat_messages
                    (message_id, conversation_id, sender_id, sender_role, message_type, content, client_message_id)
                VALUES (?, ?, ?, 'MODERATOR', 'TEXT', 'Reviewing your evidence now', 'cmsg-1')
                """, msgId, convId, otherAdminId);

        // Revoke otherAdminId in Commerce (assignmentVersion jumps to 5)
        when(disputeClient.getDispute("DSP-SYNC-PG")).thenReturn(new DisputeSnapshot(
                disputeId, "DSP-SYNC-PG", UUID.randomUUID(), buyerId, "Minh Buyer", sellerId, "Nexus Audio Lab",
                "Monitor", "Dead pixel", "OPEN", true,
                List.of(new AssignedAdminSnapshot(adminId, "ADMIN", Instant.now(), UUID.randomUUID())), 5L));

        // Send a stale version hint=1; sync pulls live Commerce snapshot (version 5), deactivates ONLY otherAdminId
        ComplaintAssignmentSyncService.SyncResult result = syncService.syncDisputeAssignments("DSP-SYNC-PG", 1L);
        assertThat(result.conversationExists()).isTrue();
        assertThat(result.deactivatedCount()).isEqualTo(1);
        assertThat(result.assignmentVersion()).isEqualTo(5L);

        assertThat(jdbcTemplate.queryForObject(
                "SELECT is_active FROM notification_svc.chat_conversation_participants WHERE conversation_id = ? AND user_id = ?",
                Boolean.class, convId, otherAdminId)).isFalse();
        assertThat(jdbcTemplate.queryForObject(
                "SELECT is_active FROM notification_svc.chat_conversation_participants WHERE conversation_id = ? AND user_id = ?",
                Boolean.class, convId, adminId)).isTrue();
        assertThat(jdbcTemplate.queryForObject(
                "SELECT is_active FROM notification_svc.chat_conversation_participants WHERE conversation_id = ? AND user_id = ?",
                Boolean.class, convId, buyerId)).isTrue();
        assertThat(jdbcTemplate.queryForObject(
                "SELECT is_active FROM notification_svc.chat_conversation_participants WHERE conversation_id = ? AND user_id = ?",
                Boolean.class, convId, sellerId)).isTrue();
        assertThat(jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM notification_svc.chat_messages WHERE message_id = ?",
                Integer.class, msgId)).isEqualTo(1);
    }
}
