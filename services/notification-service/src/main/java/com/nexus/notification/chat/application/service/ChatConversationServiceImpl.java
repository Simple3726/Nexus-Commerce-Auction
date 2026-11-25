package com.nexus.notification.chat.application.service;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.nexus.common.exception.BusinessException;
import com.nexus.notification.chat.application.dto.event.ChatOutboxCreatedInternalEvent;
import com.nexus.notification.chat.application.dto.request.AddComplaintParticipantRequest;
import com.nexus.notification.chat.application.dto.request.OpenConversationRequest;
import com.nexus.notification.chat.application.dto.request.OpenConversationRequest.AttachedItemRequest;
import com.nexus.notification.chat.application.dto.response.ChatMessageResponse;
import com.nexus.notification.chat.application.dto.response.ConversationDetailResponse;
import com.nexus.notification.chat.application.dto.response.ConversationDetailResponse.ComplaintDetailResponse;
import com.nexus.notification.chat.application.dto.response.ConversationPageResponse;
import com.nexus.notification.chat.application.dto.response.ConversationParticipantResponse;
import com.nexus.notification.chat.application.dto.response.ConversationSharedItemResponse;
import com.nexus.notification.chat.application.dto.response.ConversationSummaryResponse;
import com.nexus.notification.chat.application.dto.response.ConversationSummaryResponse.ComplaintSummaryResponse;
import com.nexus.notification.chat.application.port.in.ChatConversationUseCase;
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
import com.nexus.notification.chat.application.service.ComplaintAuthorizationGuard.ComplaintJoinDecision;
import com.nexus.notification.chat.domain.exception.ChatErrorCode;
import com.nexus.notification.chat.domain.model.AttachedItemSnapshot;
import com.nexus.notification.chat.domain.model.ChatChannelType;
import com.nexus.notification.chat.domain.model.ChatItemType;
import com.nexus.notification.chat.domain.model.ChatMessage;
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
import com.nexus.notification.chat.domain.repository.ConversationRepository.ConversationPageResult;
import java.time.Clock;
import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.UUID;
import java.util.function.Supplier;
import java.util.stream.Collectors;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * Application service for Chat Conversation Management (API 1, API 2, API 5, API 7).
 * Executes all outbound peer HTTP calls strictly BEFORE opening local DB transactions.
 */
@Service
public class ChatConversationServiceImpl implements ChatConversationUseCase {

    private static final Logger log = LoggerFactory.getLogger(ChatConversationServiceImpl.class);
    private static final int MAX_PAGE_SIZE = 50;

    private final ConversationRepository conversationRepository;
    private final ConversationParticipantRepository participantRepository;
    private final ConversationItemRepository itemRepository;
    private final ChatMessageRepository messageRepository;
    private final ChatOutboxEventRepository outboxEventRepository;
    private final UserProfileClientPort userProfileClient;
    private final ItemSnapshotClientPort itemSnapshotClient;
    private final DisputeClientPort disputeClient;
    private final UserAuthorizationClientPort userAuthorizationClient;
    private final ComplaintAuthorizationGuard complaintAuthorizationGuard;
    private final ChatAttachedItemResolver attachedItemResolver;
    private final ObjectMapper objectMapper;
    private final TransactionTemplate transactionTemplate;
    private final Clock clock;
    private ApplicationEventPublisher applicationEventPublisher;

    @Autowired(required = false)
    public void setApplicationEventPublisher(ApplicationEventPublisher applicationEventPublisher) {
        this.applicationEventPublisher = applicationEventPublisher;
    }

    @Autowired
    public ChatConversationServiceImpl(
            ConversationRepository conversationRepository,
            ConversationParticipantRepository participantRepository,
            ConversationItemRepository itemRepository,
            ChatMessageRepository messageRepository,
            ChatOutboxEventRepository outboxEventRepository,
            UserProfileClientPort userProfileClient,
            ItemSnapshotClientPort itemSnapshotClient,
            DisputeClientPort disputeClient,
            UserAuthorizationClientPort userAuthorizationClient,
            ComplaintAuthorizationGuard complaintAuthorizationGuard,
            ObjectMapper objectMapper,
            TransactionTemplate transactionTemplate
    ) {
        this(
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
                transactionTemplate,
                Clock.systemUTC()
        );
    }

    public ChatConversationServiceImpl(
            ConversationRepository conversationRepository,
            ConversationParticipantRepository participantRepository,
            ConversationItemRepository itemRepository,
            UserProfileClientPort userProfileClient,
            ItemSnapshotClientPort itemSnapshotClient,
            DisputeClientPort disputeClient,
            ComplaintAuthorizationGuard complaintAuthorizationGuard,
            ObjectMapper objectMapper,
            TransactionTemplate transactionTemplate
    ) {
        this(conversationRepository, participantRepository, itemRepository, null, null, userProfileClient,
                itemSnapshotClient, disputeClient, null, complaintAuthorizationGuard, objectMapper,
                transactionTemplate, Clock.systemUTC());
    }

    public ChatConversationServiceImpl(
            ConversationRepository conversationRepository,
            ConversationParticipantRepository participantRepository,
            ConversationItemRepository itemRepository,
            UserProfileClientPort userProfileClient,
            ItemSnapshotClientPort itemSnapshotClient,
            DisputeClientPort disputeClient,
            ComplaintAuthorizationGuard complaintAuthorizationGuard,
            ObjectMapper objectMapper,
            TransactionTemplate transactionTemplate,
            Clock clock
    ) {
        this(
                conversationRepository,
                participantRepository,
                itemRepository,
                null,
                null,
                userProfileClient,
                itemSnapshotClient,
                disputeClient,
                null,
                complaintAuthorizationGuard,
                objectMapper,
                transactionTemplate,
                clock
        );
    }

    public ChatConversationServiceImpl(
            ConversationRepository conversationRepository,
            ConversationParticipantRepository participantRepository,
            ConversationItemRepository itemRepository,
            ChatMessageRepository messageRepository,
            ChatOutboxEventRepository outboxEventRepository,
            UserProfileClientPort userProfileClient,
            ItemSnapshotClientPort itemSnapshotClient,
            DisputeClientPort disputeClient,
            UserAuthorizationClientPort userAuthorizationClient,
            ComplaintAuthorizationGuard complaintAuthorizationGuard,
            ObjectMapper objectMapper,
            TransactionTemplate transactionTemplate,
            Clock clock
    ) {
        this.conversationRepository = conversationRepository;
        this.participantRepository = participantRepository;
        this.itemRepository = itemRepository;
        this.messageRepository = messageRepository;
        this.outboxEventRepository = outboxEventRepository;
        this.userProfileClient = userProfileClient;
        this.itemSnapshotClient = itemSnapshotClient;
        this.disputeClient = disputeClient;
        this.userAuthorizationClient = userAuthorizationClient;
        this.complaintAuthorizationGuard = complaintAuthorizationGuard;
        this.attachedItemResolver = new ChatAttachedItemResolver(itemSnapshotClient, objectMapper);
        this.objectMapper = objectMapper;
        this.transactionTemplate = transactionTemplate;
        this.clock = clock != null ? clock : Clock.systemUTC();
    }

    @Override
    public OpenConversationResult openOrGetConversation(
            UUID callerId,
            boolean callerIsAdmin,
            OpenConversationRequest request
    ) {
        if (callerId == null) {
            throw new BusinessException(ChatErrorCode.CHAT_FORBIDDEN);
        }
        if (request == null || request.channelType() == null) {
            throw new BusinessException(ChatErrorCode.CHAT_INVALID_DOMAIN_STATE, "channelType không được để trống");
        }

        if (request.channelType().isDirectBuyerSellerChannel()) {
            DirectOpenContext ctx = prepareDirectContext(callerId, callerIsAdmin, request);
            return executeWithUniqueRetry(
                    () -> persistOrReuseDirectConversation(ctx, false),
                    () -> persistOrReuseDirectConversation(ctx, true)
            );
        }

        ComplaintOpenContext ctx = prepareComplaintContext(callerId, callerIsAdmin, request);
        return executeWithUniqueRetry(
                () -> persistOrReuseComplaintConversation(ctx, false),
                () -> persistOrReuseComplaintConversation(ctx, true)
        );
    }

    @Override
    public ConversationPageResponse getMyConversations(
            UUID callerId,
            String channelType,
            String role,
            String keyword,
            int page,
            int size
    ) {
        if (callerId == null) {
            throw new BusinessException(ChatErrorCode.CHAT_FORBIDDEN);
        }
        if (page < 0 || size < 1 || size > MAX_PAGE_SIZE) {
            throw new BusinessException(
                    ChatErrorCode.CHAT_INVALID_DOMAIN_STATE,
                    "Tham số phân trang không hợp lệ (page >= 0, 1 <= size <= " + MAX_PAGE_SIZE + ")"
            );
        }

        ChatChannelType channelFilter = parseChannelFilter(channelType);
        ChatParticipantRole roleFilter = parseRoleFilter(role);
        String trimmedKeyword = (keyword != null && !keyword.isBlank()) ? keyword.trim() : null;

        if (TransactionSynchronizationManager.isActualTransactionActive()) {
            throw new IllegalStateException("getMyConversations must not run inside an outer DB transaction");
        }

        // Step 1: Collect active Staff COMPLAINT conversations for caller in a short read TX.
        List<Conversation> activeStaffComplaints = transactionTemplate.execute(
                tx -> conversationRepository.findActiveStaffComplaintConversations(callerId)
        );

        // Step 2: Live-verify eligibility + Commerce assignments OUTSIDE any DB transaction (AUTH-25).
        List<UUID> revokedStaffConversationIds = complaintAuthorizationGuard.findRevokedStaffConversationIds(
                callerId,
                activeStaffComplaints
        );

        // Step 3: Deactivate stale/revoked Staff participants BEFORE running paginated SQL query
        // so totalElements, totalPages, and keyword results exclude all revoked records accurately.
        if (!revokedStaffConversationIds.isEmpty()) {
            Instant now = clock.instant();
            transactionTemplate.executeWithoutResult(tx ->
                    participantRepository.deactivateStaffParticipantsByConversationIdsAndUserId(
                            revokedStaffConversationIds, callerId, now));
        }

        // Step 4: Execute exact SQL pagination & batch participant hydration.
        return transactionTemplate.execute(tx -> {
            ConversationPageResult pageResult = conversationRepository.findUserConversations(
                    callerId, channelFilter, roleFilter, trimmedKeyword, page, size
            );
            if (pageResult.items().isEmpty()) {
                return new ConversationPageResponse(
                        List.of(),
                        pageResult.page(),
                        pageResult.size(),
                        pageResult.totalElements(),
                        pageResult.totalPages(),
                        pageResult.hasNext()
                );
            }

            List<UUID> conversationIds = pageResult.items().stream()
                    .map(Conversation::getConversationId)
                    .toList();

            Map<UUID, List<ConversationParticipant>> participantsByConv = participantRepository
                    .findByConversationIds(conversationIds).stream()
                    .filter(ConversationParticipant::isActive)
                    .collect(Collectors.groupingBy(
                            ConversationParticipant::getConversationId,
                            LinkedHashMap::new,
                            Collectors.toList()
                    ));

            List<ConversationSummaryResponse> summaries = pageResult.items().stream()
                    .map(conv -> toSummaryResponse(
                            conv,
                            participantsByConv.getOrDefault(conv.getConversationId(), List.of()),
                            callerId
                    ))
                    .toList();

            return new ConversationPageResponse(
                    summaries,
                    pageResult.page(),
                    pageResult.size(),
                    pageResult.totalElements(),
                    pageResult.totalPages(),
                    pageResult.hasNext()
            );
        });
    }

    @Override
    public List<ConversationSharedItemResponse> getConversationItems(UUID callerId, UUID conversationId) {
        if (callerId == null || conversationId == null) {
            throw new BusinessException(ChatErrorCode.CHAT_INVALID_DOMAIN_STATE);
        }
        if (TransactionSynchronizationManager.isActualTransactionActive()) {
            throw new IllegalStateException("getConversationItems must not run inside an outer DB transaction");
        }

        // Step 1: Load conversation and active membership in a short read TX.
        ConversationItemsAuthContext authCtx = transactionTemplate.execute(tx -> {
            Conversation conv = conversationRepository.findById(conversationId)
                    .orElseThrow(() -> new BusinessException(ChatErrorCode.CHAT_CONVERSATION_NOT_FOUND));
            ConversationParticipant participant = requireActiveParticipant(conversationId, callerId);
            return new ConversationItemsAuthContext(conv, participant);
        });

        // Step 2: For COMPLAINT conversations, live-verify against User + Commerce OUTSIDE DB TX.
        if (authCtx.conversation().getChannelType() == ChatChannelType.COMPLAINT) {
            try {
                complaintAuthorizationGuard.verifyComplaintStaffAccess(
                        authCtx.conversation(),
                        callerId,
                        authCtx.participant()
                );
            } catch (BusinessException ex) {
                if (ex.getErrorCode() == ChatErrorCode.CHAT_COMPLAINT_ACCESS_DENIED
                        && authCtx.participant().getParticipantRole().isStaffParticipant()) {
                    Instant now = clock.instant();
                    transactionTemplate.executeWithoutResult(tx ->
                            participantRepository.deactivateStaffParticipantsByConversationIdsAndUserId(
                                    List.of(conversationId), callerId, now));
                }
                throw ex;
            }
        }

        // Step 3: Load shared items in a short read TX.
        return transactionTemplate.execute(tx ->
                itemRepository.findByConversationIdOrderByLastSharedAtDesc(conversationId).stream()
                        .map(this::toSharedItemResponse)
                        .toList());
    }

    @Override
    public ConversationParticipantResponse addComplaintParticipant(
            UUID callerId,
            boolean callerIsAdmin,
            UUID conversationId,
            AddComplaintParticipantRequest request
    ) {
        if (TransactionSynchronizationManager.isActualTransactionActive()) {
            throw new IllegalStateException("addComplaintParticipant must not run inside an outer DB transaction");
        }
        if (callerId == null) {
            throw new BusinessException(ChatErrorCode.CHAT_FORBIDDEN);
        }
        if (!callerIsAdmin) {
            throw new BusinessException(ChatErrorCode.CHAT_ADMIN_REQUIRED);
        }
        if (conversationId == null || request == null || request.userId() == null) {
            throw new BusinessException(ChatErrorCode.CHAT_INVALID_DOMAIN_STATE,
                    "Thiếu conversationId hoặc userId khi thêm điều phối viên");
        }
        if (request.role() != null && !request.role().isStaffParticipant()) {
            throw new BusinessException(ChatErrorCode.CHAT_PARTICIPANT_ROLE_INVALID);
        }

        // Step 1: Short read TX validating COMPLAINT channel and active status before HTTP calls.
        Conversation conversation = transactionTemplate.execute(tx -> {
            Conversation conv = conversationRepository.findById(conversationId)
                    .orElseThrow(() -> new BusinessException(ChatErrorCode.CHAT_CONVERSATION_NOT_FOUND));
            if (conv.getChannelType() != ChatChannelType.COMPLAINT) {
                throw new BusinessException(ChatErrorCode.CHAT_PARTICIPANT_ADD_ONLY_FOR_COMPLAINT);
            }
            if (!conv.getStatus().allowsNewMessages()) {
                throw new BusinessException(ChatErrorCode.CHAT_CONVERSATION_CLOSED);
            }
            return conv;
        });

        // Step 2: Live caller & target authorization strictly OUTSIDE DB transaction (D6-D10).
        complaintAuthorizationGuard.verifyUserEligibleForStaffRole(callerId);

        DisputeSnapshot dispute = disputeClient.getDispute(resolveComplaintDisputeKey(conversation));
        if (dispute.findAssignedAdmin(callerId).isEmpty()) {
            Instant deactivateAt = clock.instant();
            transactionTemplate.executeWithoutResult(tx ->
                    participantRepository.deactivateStaffParticipantsByConversationIdsAndUserId(
                            List.of(conversationId), callerId, deactivateAt));
            throw new BusinessException(ChatErrorCode.CHAT_COMPLAINT_ACCESS_DENIED);
        }

        UUID targetUserId = request.userId();
        if (targetUserId.equals(dispute.buyerId()) || targetUserId.equals(dispute.sellerId())) {
            throw new BusinessException(ChatErrorCode.CHAT_COMPLAINT_ACCESS_DENIED);
        }
        if (!targetUserId.equals(callerId)) {
            if (userAuthorizationClient == null) {
                throw new BusinessException(ChatErrorCode.CHAT_DOWNSTREAM_UNAVAILABLE,
                        "Thiếu cấu hình xác thực nội bộ user-service");
            }
            UserAuthorizationSnapshot targetAuth = userAuthorizationClient.getUserAuthorization(targetUserId)
                    .orElseThrow(() -> new BusinessException(ChatErrorCode.CHAT_COMPLAINT_ACCESS_DENIED));
            if (!targetAuth.isEligibleActiveAdmin()) {
                throw new BusinessException(ChatErrorCode.CHAT_COMPLAINT_ACCESS_DENIED);
            }
        }

        AssignedAdminSnapshot targetAssignment = dispute.findAssignedAdmin(targetUserId)
                .orElseThrow(() -> new BusinessException(ChatErrorCode.CHAT_COMPLAINT_ACCESS_DENIED));
        ChatParticipantRole trustedRole = ChatParticipantRole.valueOf(targetAssignment.assignmentRole());

        Optional<UserProfileSnapshot> profileOpt = userProfileClient.getUserProfile(targetUserId);
        if (profileOpt.isPresent() && profileOpt.get().isExplicitlyInactive()) {
            throw new BusinessException(ChatErrorCode.CHAT_COMPLAINT_ACCESS_DENIED);
        }
        String targetDisplayName = profileOpt
                .map(UserProfileSnapshot::displayName)
                .filter(name -> name != null && !name.isBlank())
                .orElse("Quản trị viên");
        String targetAvatarUrl = profileOpt.map(UserProfileSnapshot::avatarUrl).orElse(null);

        // Step 3: Lock conversation & idempotently persist/reactivate participant + SYSTEM message + outbox.
        try {
            return transactionTemplate.execute(tx ->
                    persistComplaintParticipantJoin(
                            conversationId, targetUserId, trustedRole, targetDisplayName, targetAvatarUrl
                    ));
        } catch (DataIntegrityViolationException conflict) {
            log.debug("Concurrent API 7 participant join detected on conv={} user={}, reloading idempotently",
                    conversationId, targetUserId);
            return transactionTemplate.execute(tx -> {
                ConversationParticipant winner = requireActiveParticipant(conversationId, targetUserId);
                return toParticipantResponse(winner);
            });
        }
    }

    private ConversationParticipantResponse persistComplaintParticipantJoin(
            UUID conversationId,
            UUID targetUserId,
            ChatParticipantRole trustedRole,
            String targetDisplayName,
            String targetAvatarUrl
    ) {
        Conversation locked = conversationRepository.findByIdForUpdate(conversationId)
                .orElseThrow(() -> new BusinessException(ChatErrorCode.CHAT_CONVERSATION_NOT_FOUND));
        if (locked.getChannelType() != ChatChannelType.COMPLAINT) {
            throw new BusinessException(ChatErrorCode.CHAT_PARTICIPANT_ADD_ONLY_FOR_COMPLAINT);
        }
        if (!locked.getStatus().allowsNewMessages()) {
            throw new BusinessException(ChatErrorCode.CHAT_CONVERSATION_CLOSED);
        }

        Instant now = clock.instant();
        Optional<ConversationParticipant> existingOpt =
                participantRepository.findByConversationIdAndUserId(conversationId, targetUserId);

        if (existingOpt.isPresent() && existingOpt.get().isActive()) {
            ConversationParticipant activeExisting = existingOpt.get();
            if (activeExisting.getParticipantRole() != trustedRole) {
                activeExisting.syncStaffRole(trustedRole, now);
                activeExisting = participantRepository.save(activeExisting);
            }
            return toParticipantResponse(activeExisting);
        }

        ConversationParticipant savedParticipant;
        if (existingOpt.isPresent()) {
            ConversationParticipant inactiveExisting = existingOpt.get();
            inactiveExisting.reactivateStaff(trustedRole, targetDisplayName, targetAvatarUrl, now);
            savedParticipant = participantRepository.save(inactiveExisting);
        } else {
            ConversationParticipant created = ConversationParticipant.create(
                    conversationId,
                    targetUserId,
                    trustedRole,
                    targetDisplayName,
                    targetAvatarUrl,
                    now
            );
            savedParticipant = participantRepository.save(created);
        }

        Objects.requireNonNull(messageRepository, "messageRepository is required for API 7");
        Objects.requireNonNull(outboxEventRepository, "outboxEventRepository is required for API 7");

        String sysContent = "Quản trị viên " + savedParticipant.getDisplayName()
                + " (" + trustedRole.name() + ") đã tham gia hỗ trợ phân xử khiếu nại.";
        long nextSeq = locked.allocateNextMessageSeq();
        ChatMessage systemMessage = ChatMessage.createSystemMessage(
                conversationId,
                sysContent,
                "sys-join-" + UUID.randomUUID(),
                nextSeq,
                now
        );
        ChatMessage persistedMessage = messageRepository.save(systemMessage);
        locked.recordLatestMessage(persistedMessage.getMessageId(), sysContent, persistedMessage.getCreatedAt());
        conversationRepository.save(locked);

        participantRepository.incrementUnreadCountForOtherActiveParticipants(
                conversationId, targetUserId, persistedMessage.getCreatedAt());

        UUID outboxEventId = UUID.randomUUID();
        ChatMessageResponse msgDto = ChatOutboxPayloadSerializer.toMessageResponse(persistedMessage, objectMapper);
        String outboxPayloadJson = ChatOutboxPayloadSerializer.serializeMessageCreatedPayload(
                outboxEventId, locked.getChannelType(), msgDto, objectMapper);
        ChatOutboxEvent outboxEvent = ChatOutboxEvent.reconstitute(
                outboxEventId,
                conversationId,
                persistedMessage.getMessageId(),
                ChatOutboxEventType.CHAT_MESSAGE_CREATED,
                outboxPayloadJson,
                ChatOutboxStatus.PENDING,
                null,
                null,
                0,
                persistedMessage.getCreatedAt(),
                null,
                persistedMessage.getCreatedAt(),
                null
        );
        outboxEventRepository.save(outboxEvent);
        if (applicationEventPublisher != null) {
            applicationEventPublisher.publishEvent(new ChatOutboxCreatedInternalEvent(outboxEventId));
        }

        return toParticipantResponse(savedParticipant);
    }

    private static String resolveComplaintDisputeKey(Conversation conversation) {
        if (conversation.getDisputeCode() != null && !conversation.getDisputeCode().isBlank()) {
            return conversation.getDisputeCode().trim();
        }
        if (conversation.getDisputeId() != null) {
            return conversation.getDisputeId().toString();
        }
        throw new BusinessException(ChatErrorCode.CHAT_INVALID_DOMAIN_STATE,
                "Hội thoại COMPLAINT thiếu mã hồ sơ khiếu nại");
    }

    private DirectOpenContext prepareDirectContext(
            UUID callerId,
            boolean callerIsAdmin,
            OpenConversationRequest request
    ) {
        if (callerIsAdmin) {
            throw new BusinessException(
                    ChatErrorCode.CHAT_FORBIDDEN,
                    "Quản trị viên không được mở hội thoại riêng tư COMMERCE/AUCTION"
            );
        }
        UUID targetSellerId = request.targetSellerId();
        if (targetSellerId == null) {
            throw new BusinessException(
                    ChatErrorCode.CHAT_INVALID_DOMAIN_STATE,
                    "targetSellerId bắt buộc phải có đối với kênh " + request.channelType()
            );
        }
        if (callerId.equals(targetSellerId)) {
            throw new BusinessException(ChatErrorCode.CHAT_SELF_CONVERSATION_NOT_ALLOWED);
        }

        // Pre-transaction HTTP lookups (outside DB transaction)
        UserProfileSnapshot sellerProfile = userProfileClient.getUserProfile(targetSellerId)
                .orElseThrow(() -> new BusinessException(ChatErrorCode.CHAT_INVALID_TARGET_SELLER));
        if (!sellerProfile.isSellerSystemRole() || sellerProfile.isExplicitlyInactive()) {
            throw new BusinessException(ChatErrorCode.CHAT_INVALID_TARGET_SELLER);
        }

        UserProfileSnapshot callerProfile = userProfileClient.getUserProfile(callerId)
                .filter(p -> !p.isExplicitlyInactive())
                .orElseThrow(() -> new BusinessException(ChatErrorCode.CHAT_FORBIDDEN));

        AttachedItemSnapshot attachedSnapshot = request.attachedItem() != null
                ? resolveAndVerifyAttachedItem(request.attachedItem(), targetSellerId)
                : null;

        return new DirectOpenContext(
                request.channelType(),
                callerId,
                callerProfile,
                targetSellerId,
                sellerProfile,
                attachedSnapshot
        );
    }

    private ComplaintOpenContext prepareComplaintContext(
            UUID callerId,
            boolean callerIsAdmin,
            OpenConversationRequest request
    ) {
        String rawDisputeId = request.disputeId();
        if (rawDisputeId == null || rawDisputeId.isBlank()) {
            throw new BusinessException(
                    ChatErrorCode.CHAT_INVALID_DOMAIN_STATE,
                    "disputeId bắt buộc phải có đối với hội thoại COMPLAINT"
            );
        }

        // Pre-transaction internal lookup in commerce-service (fail-closed on legacy seeds / missing dispute)
        DisputeSnapshot dispute = disputeClient.getDispute(rawDisputeId.trim());

        ComplaintJoinDecision joinDecision = complaintAuthorizationGuard
                .verifyAllowedToOpenOrJoinComplaint(callerId, callerIsAdmin, dispute);

        boolean isBuyer = callerId.equals(dispute.buyerId());
        boolean isSeller = callerId.equals(dispute.sellerId());

        UserProfileSnapshot callerProfile = userProfileClient.getUserProfile(callerId)
                .filter(p -> !p.isExplicitlyInactive())
                .orElseThrow(() -> new BusinessException(ChatErrorCode.CHAT_COMPLAINT_ACCESS_DENIED));

        UserProfileSnapshot buyerProfile = isBuyer
                ? callerProfile
                : resolveOptionalPeerProfile(dispute.buyerId(), dispute.buyerName(), "Người mua");
        UserProfileSnapshot sellerProfile = isSeller
                ? callerProfile
                : resolveOptionalPeerProfile(dispute.sellerId(), dispute.sellerName(), "Người bán");

        AttachedItemSnapshot attachedSnapshot = request.attachedItem() != null
                ? resolveAndVerifyAttachedItem(request.attachedItem(), dispute.sellerId())
                : null;

        return new ComplaintOpenContext(
                callerId,
                joinDecision,
                callerProfile,
                dispute,
                buyerProfile,
                sellerProfile,
                attachedSnapshot
        );
    }

    private UserProfileSnapshot resolveOptionalPeerProfile(UUID userId, String disputeFallbackName, String defaultLabel) {
        Optional<UserProfileSnapshot> profileOpt = userProfileClient.getUserProfile(userId);
        if (profileOpt.isPresent()) {
            UserProfileSnapshot p = profileOpt.get();
            if (p.isExplicitlyInactive()) {
                throw new BusinessException(ChatErrorCode.CHAT_INVALID_TARGET_SELLER, "Tài khoản đối tác đã bị khóa");
            }
            return p;
        }
        String fallbackName = (disputeFallbackName != null && !disputeFallbackName.isBlank())
                ? disputeFallbackName.trim()
                : defaultLabel;
        return new UserProfileSnapshot(userId, fallbackName, null, null, null, null, null);
    }

    private AttachedItemSnapshot resolveAndVerifyAttachedItem(AttachedItemRequest attached, UUID expectedSellerId) {
        return attachedItemResolver.resolveAndVerify(
                attached.itemType(),
                attached.itemId(),
                attached.variantId(),
                expectedSellerId
        );
    }

    private OpenConversationResult executeWithUniqueRetry(
            Supplier<OpenConversationResult> primaryAttempt,
            Supplier<OpenConversationResult> retryReload
    ) {
        try {
            return transactionTemplate.execute(status -> primaryAttempt.get());
        } catch (DataIntegrityViolationException conflict) {
            log.debug("Unique constraint conflict during concurrent openOrGetConversation, reloading winner: {}",
                    conflict.getMessage());
            return transactionTemplate.execute(status -> retryReload.get());
        }
    }

    private OpenConversationResult persistOrReuseDirectConversation(DirectOpenContext ctx, boolean mustExist) {
        Instant now = clock.instant();
        Optional<Conversation> existingOpt = conversationRepository.findDirectConversation(
                ctx.channelType(), ctx.callerId(), ctx.targetSellerId()
        );

        if (existingOpt.isPresent()) {
            Conversation existing = existingOpt.get();
            requireActiveParticipant(existing.getConversationId(), ctx.callerId());
            upsertAttachedItemIfPresent(existing.getConversationId(), ctx.attachedItem(), ctx.callerId(), now);
            List<ConversationParticipant> participants = loadActiveParticipants(existing.getConversationId());
            return new OpenConversationResult(toDetailResponse(existing, participants), false);
        }
        if (mustExist) {
            throw new BusinessException(ChatErrorCode.CHAT_INVALID_DOMAIN_STATE, "Không thể khởi tạo hội thoại");
        }

        Conversation created = conversationRepository.save(
                Conversation.openDirect(ctx.channelType(), ctx.callerId(), ctx.targetSellerId(), now)
        );
        List<ConversationParticipant> participants = List.of(
                ConversationParticipant.create(
                        created.getConversationId(),
                        ctx.callerId(),
                        ChatParticipantRole.BUYER,
                        ctx.callerProfile().displayName(),
                        ctx.callerProfile().avatarUrl(),
                        now
                ),
                ConversationParticipant.create(
                        created.getConversationId(),
                        ctx.targetSellerId(),
                        ChatParticipantRole.SELLER,
                        resolveSellerDisplayName(ctx.sellerProfile()),
                        ctx.sellerProfile().avatarUrl(),
                        now
                )
        );
        List<ConversationParticipant> savedParticipants = participantRepository.saveAll(participants);
        upsertAttachedItemIfPresent(created.getConversationId(), ctx.attachedItem(), ctx.callerId(), now);
        return new OpenConversationResult(toDetailResponse(created, savedParticipants), true);
    }

    private OpenConversationResult persistOrReuseComplaintConversation(ComplaintOpenContext ctx, boolean mustExist) {
        Instant now = clock.instant();
        DisputeSnapshot dispute = ctx.dispute();
        Optional<Conversation> existingOpt = conversationRepository.findComplaintByDisputeIdOrCode(
                dispute.disputeId(), dispute.disputeCode()
        );

        if (existingOpt.isPresent()) {
            Conversation existing = existingOpt.get();
            ensureAuthorizedComplaintParticipant(existing, ctx, now);
            upsertAttachedItemIfPresent(existing.getConversationId(), ctx.attachedItem(), ctx.callerId(), now);
            List<ConversationParticipant> participants = loadActiveParticipants(existing.getConversationId());
            return new OpenConversationResult(toDetailResponse(existing, participants), false);
        }
        if (mustExist) {
            throw new BusinessException(ChatErrorCode.CHAT_INVALID_DOMAIN_STATE, "Không thể khởi tạo hội thoại khiếu nại");
        }

        Conversation created = conversationRepository.save(Conversation.openComplaint(
                dispute.buyerId(),
                dispute.sellerId(),
                dispute.disputeId(),
                dispute.disputeCode(),
                dispute.orderId(),
                dispute.itemTitle(),
                dispute.reasonTitle(),
                dispute.status(),
                now
        ));

        List<ConversationParticipant> toSave = new ArrayList<>();
        toSave.add(ConversationParticipant.create(
                created.getConversationId(),
                dispute.buyerId(),
                ChatParticipantRole.BUYER,
                ctx.buyerProfile().displayName(),
                ctx.buyerProfile().avatarUrl(),
                now
        ));
        toSave.add(ConversationParticipant.create(
                created.getConversationId(),
                dispute.sellerId(),
                ChatParticipantRole.SELLER,
                resolveSellerDisplayName(ctx.sellerProfile()),
                ctx.sellerProfile().avatarUrl(),
                now
        ));
        if (ctx.joinDecision().staffParticipant()
                && !ctx.callerId().equals(dispute.buyerId())
                && !ctx.callerId().equals(dispute.sellerId())) {
            toSave.add(ConversationParticipant.create(
                    created.getConversationId(),
                    ctx.callerId(),
                    ctx.joinDecision().participantRole(),
                    ctx.callerProfile().displayName(),
                    ctx.callerProfile().avatarUrl(),
                    now
            ));
        }

        List<ConversationParticipant> savedParticipants = participantRepository.saveAll(toSave);
        upsertAttachedItemIfPresent(created.getConversationId(), ctx.attachedItem(), ctx.callerId(), now);
        return new OpenConversationResult(toDetailResponse(created, savedParticipants), true);
    }

    private void ensureAuthorizedComplaintParticipant(
            Conversation existing,
            ComplaintOpenContext ctx,
            Instant now
    ) {
        Optional<ConversationParticipant> participantOpt =
                participantRepository.findByConversationIdAndUserId(existing.getConversationId(), ctx.callerId());

        if (!ctx.joinDecision().staffParticipant()) {
            if (participantOpt.isPresent()) {
                if (!participantOpt.get().isActive()) {
                    throw new BusinessException(ChatErrorCode.CHAT_COMPLAINT_ACCESS_DENIED);
                }
                return;
            }
            if (ctx.callerId().equals(existing.getBuyerId()) || ctx.callerId().equals(existing.getSellerId())) {
                String displayName = ctx.joinDecision().participantRole() == ChatParticipantRole.SELLER
                        ? resolveSellerDisplayName(ctx.callerProfile())
                        : ctx.callerProfile().displayName();
                participantRepository.save(ConversationParticipant.create(
                        existing.getConversationId(),
                        ctx.callerId(),
                        ctx.joinDecision().participantRole(),
                        displayName,
                        ctx.callerProfile().avatarUrl(),
                        now
                ));
                return;
            }
            throw new BusinessException(ChatErrorCode.CHAT_COMPLAINT_ACCESS_DENIED);
        }

        // Caller is live-verified ACTIVE ADMIN with ACTIVE Commerce assignment on this Dispute.
        ChatParticipantRole targetRole = ctx.joinDecision().participantRole();
        if (participantOpt.isPresent()) {
            ConversationParticipant existingParticipant = participantOpt.get();
            if (!existingParticipant.isActive()) {
                existingParticipant.reactivateStaff(
                        targetRole,
                        ctx.callerProfile().displayName(),
                        ctx.callerProfile().avatarUrl(),
                        now
                );
                participantRepository.save(existingParticipant);
            } else if (existingParticipant.getParticipantRole() != targetRole) {
                existingParticipant.syncStaffRole(targetRole, now);
                participantRepository.save(existingParticipant);
            }
            return;
        }

        participantRepository.save(ConversationParticipant.create(
                existing.getConversationId(),
                ctx.callerId(),
                targetRole,
                ctx.callerProfile().displayName(),
                ctx.callerProfile().avatarUrl(),
                now
        ));
    }

    private void upsertAttachedItemIfPresent(
            UUID conversationId,
            AttachedItemSnapshot attachedItem,
            UUID callerId,
            Instant now
    ) {
        if (attachedItem != null) {
            itemRepository.upsertSharedItem(conversationId, attachedItem, callerId, now);
        }
    }

    private ConversationParticipant requireActiveParticipant(UUID conversationId, UUID userId) {
        return participantRepository.findByConversationIdAndUserId(conversationId, userId)
                .filter(ConversationParticipant::isActive)
                .orElseThrow(() -> new BusinessException(ChatErrorCode.CHAT_FORBIDDEN));
    }

    private List<ConversationParticipant> loadActiveParticipants(UUID conversationId) {
        return participantRepository.findByConversationId(conversationId).stream()
                .filter(ConversationParticipant::isActive)
                .toList();
    }

    private ChatChannelType parseChannelFilter(String channelType) {
        if (channelType == null || channelType.isBlank() || "ALL".equalsIgnoreCase(channelType.trim())) {
            return null;
        }
        try {
            return ChatChannelType.valueOf(channelType.trim().toUpperCase());
        } catch (IllegalArgumentException ex) {
            throw new BusinessException(
                    ChatErrorCode.CHAT_INVALID_DOMAIN_STATE,
                    "channelType không hợp lệ: " + channelType
            );
        }
    }

    private ChatParticipantRole parseRoleFilter(String role) {
        if (role == null || role.isBlank()) {
            return null;
        }
        try {
            return ChatParticipantRole.valueOf(role.trim().toUpperCase());
        } catch (IllegalArgumentException ex) {
            throw new BusinessException(
                    ChatErrorCode.CHAT_INVALID_DOMAIN_STATE,
                    "role lọc hội thoại không hợp lệ: " + role
            );
        }
    }

    private String resolveSellerDisplayName(UserProfileSnapshot seller) {
        if (seller.storeName() != null && !seller.storeName().isBlank()) {
            return seller.storeName().trim();
        }
        return seller.displayName();
    }

    private ConversationDetailResponse toDetailResponse(
            Conversation conv,
            List<ConversationParticipant> participants
    ) {
        ComplaintDetailResponse complaintDetail = conv.getChannelType() == ChatChannelType.COMPLAINT
                ? new ComplaintDetailResponse(
                        conv.getDisputeId(),
                        conv.getDisputeCode(),
                        conv.getOrderId(),
                        conv.getComplaintItemTitle(),
                        conv.getComplaintReason(),
                        conv.getComplaintStatus()
                )
                : null;

        return new ConversationDetailResponse(
                conv.getConversationId(),
                conv.getChannelType(),
                conv.getStatus(),
                participants.stream().map(this::toParticipantResponse).toList(),
                complaintDetail,
                conv.getLastMessagePreview(),
                conv.getLastMessageAt(),
                conv.getCreatedAt()
        );
    }

    private ConversationSummaryResponse toSummaryResponse(
            Conversation conv,
            List<ConversationParticipant> participants,
            UUID callerId
    ) {
        int callerUnreadCount = participants.stream()
                .filter(p -> p.getUserId().equals(callerId))
                .mapToInt(ConversationParticipant::getUnreadCount)
                .findFirst()
                .orElse(0);

        ComplaintSummaryResponse complaintSummary = conv.getChannelType() == ChatChannelType.COMPLAINT
                ? new ComplaintSummaryResponse(
                        conv.getDisputeId(),
                        conv.getDisputeCode(),
                        conv.getComplaintItemTitle(),
                        conv.getComplaintStatus()
                )
                : null;

        return new ConversationSummaryResponse(
                conv.getConversationId(),
                conv.getChannelType(),
                conv.getStatus(),
                participants.stream().map(this::toParticipantResponse).toList(),
                conv.getLastMessagePreview(),
                conv.getLastMessageAt(),
                callerUnreadCount,
                complaintSummary,
                conv.getCreatedAt()
        );
    }

    private ConversationParticipantResponse toParticipantResponse(ConversationParticipant participant) {
        return new ConversationParticipantResponse(
                participant.getUserId(),
                participant.getParticipantRole(),
                participant.getDisplayName(),
                participant.getAvatarUrl(),
                participant.getJoinedAt(),
                participant.getLastReadAt(),
                participant.getUnreadCount()
        );
    }

    private ConversationSharedItemResponse toSharedItemResponse(ConversationItem item) {
        JsonNode snapshotNode;
        try {
            snapshotNode = objectMapper.readTree(item.getItemSnapshotJson());
        } catch (JsonProcessingException ex) {
            throw new BusinessException(ChatErrorCode.CHAT_INVALID_DOMAIN_STATE, "Dữ liệu snapshot vật phẩm không hợp lệ");
        }
        return new ConversationSharedItemResponse(
                item.getItemType(),
                item.getItemId(),
                item.getVariantId(),
                snapshotNode,
                item.getFirstSharedAt(),
                item.getLastSharedAt(),
                item.getLastSharedBy(),
                item.getFirstSharedBy(),
                item.getShareCount()
        );
    }

    private record DirectOpenContext(
            ChatChannelType channelType,
            UUID callerId,
            UserProfileSnapshot callerProfile,
            UUID targetSellerId,
            UserProfileSnapshot sellerProfile,
            AttachedItemSnapshot attachedItem
    ) {
    }

    private record ComplaintOpenContext(
            UUID callerId,
            ComplaintJoinDecision joinDecision,
            UserProfileSnapshot callerProfile,
            DisputeSnapshot dispute,
            UserProfileSnapshot buyerProfile,
            UserProfileSnapshot sellerProfile,
            AttachedItemSnapshot attachedItem
    ) {
    }

    private record ConversationItemsAuthContext(
            Conversation conversation,
            ConversationParticipant participant
    ) {
    }
}
