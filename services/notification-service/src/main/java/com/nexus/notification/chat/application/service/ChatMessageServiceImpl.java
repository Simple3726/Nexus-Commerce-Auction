package com.nexus.notification.chat.application.service;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.nexus.common.exception.BusinessException;
import com.nexus.notification.chat.application.dto.event.ChatOutboxCreatedInternalEvent;
import com.nexus.notification.chat.application.dto.request.OpenConversationRequest.AttachedItemRequest;
import com.nexus.notification.chat.application.dto.request.SendMessageRequest;
import com.nexus.notification.chat.application.dto.request.SendMessageRequest.AttachmentRefRequest;
import com.nexus.notification.chat.application.dto.response.ChatAttachmentResponse;
import com.nexus.notification.chat.application.dto.response.ChatMessageResponse;
import com.nexus.notification.chat.application.dto.response.MessageCursorPageResponse;
import com.nexus.notification.chat.application.dto.response.UploadedAttachmentResponse;
import com.nexus.notification.chat.application.port.in.ChatMessageUseCase;
import com.nexus.notification.chat.application.port.out.ChatAttachmentStoragePort;
import com.nexus.notification.chat.application.port.out.ChatAttachmentStoragePort.StoredAttachmentObject;
import com.nexus.notification.chat.application.service.ChatAttachmentSecurityHelper.StagedAttachmentClaims;
import com.nexus.notification.chat.application.service.ChatAttachmentSecurityHelper.ValidatedUploadFile;
import com.nexus.notification.chat.application.service.ChatMembershipVerifier.VerifiedMembership;
import com.nexus.notification.chat.application.util.ChatCursorCodec;
import com.nexus.notification.chat.application.util.ChatCursorCodec.DecodedCursor;
import com.nexus.notification.chat.domain.exception.ChatErrorCode;
import com.nexus.notification.chat.domain.model.AttachedItemSnapshot;
import com.nexus.notification.chat.domain.model.ChatChannelType;
import com.nexus.notification.chat.domain.model.ChatMessage;
import com.nexus.notification.chat.domain.model.ChatMessageAttachment;
import com.nexus.notification.chat.domain.model.ChatMessageType;
import com.nexus.notification.chat.domain.model.ChatOutboxEvent;
import com.nexus.notification.chat.domain.model.ChatOutboxEventType;
import com.nexus.notification.chat.domain.model.ChatOutboxStatus;
import com.nexus.notification.chat.domain.model.ChatParticipantRole;
import com.nexus.notification.chat.domain.model.Conversation;
import com.nexus.notification.chat.domain.model.ConversationParticipant;
import com.nexus.notification.chat.domain.repository.ChatMessageRepository;
import com.nexus.notification.chat.domain.repository.ChatOutboxEventRepository;
import com.nexus.notification.chat.domain.repository.ConversationItemRepository;
import com.nexus.notification.chat.domain.repository.ConversationParticipantRepository;
import com.nexus.notification.chat.domain.repository.ConversationRepository;
import java.time.Clock;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * Phase E application service for Message History (API 3), Send Message (API 4),
 * and Private Attachments upload/download.
 * All external HTTP/S3 calls strictly execute OUTSIDE DB transactions; all local writes
 * (message, attachments, shared item, conversation lastMessageAt, unread increments, PENDING outbox)
 * execute atomically inside a single TransactionTemplate transaction.
 */
@Service
public class ChatMessageServiceImpl implements ChatMessageUseCase {

    private static final Logger log = LoggerFactory.getLogger(ChatMessageServiceImpl.class);
    private static final int MAX_HISTORY_PAGE_SIZE = 100;
    private static final String IDEMPOTENCY_CONSTRAINT_NAME = "uq_chat_msg_idempotency";

    private final ConversationRepository conversationRepository;
    private final ConversationParticipantRepository participantRepository;
    private final ChatMessageRepository messageRepository;
    private final ConversationItemRepository itemRepository;
    private final ChatOutboxEventRepository outboxEventRepository;
    private final ChatMembershipVerifier membershipVerifier;
    private final ChatAttachedItemResolver attachedItemResolver;
    private final ChatAttachmentStoragePort attachmentStorage;
    private final ChatAttachmentSecurityHelper attachmentSecurityHelper;
    private final ObjectMapper objectMapper;
    private final TransactionTemplate transactionTemplate;
    private final Clock clock;
    private ApplicationEventPublisher applicationEventPublisher;

    @Autowired(required = false)
    public void setApplicationEventPublisher(ApplicationEventPublisher applicationEventPublisher) {
        this.applicationEventPublisher = applicationEventPublisher;
    }

    @Autowired
    public ChatMessageServiceImpl(
            ConversationRepository conversationRepository,
            ConversationParticipantRepository participantRepository,
            ChatMessageRepository messageRepository,
            ConversationItemRepository itemRepository,
            ChatOutboxEventRepository outboxEventRepository,
            ComplaintAuthorizationGuard complaintAuthorizationGuard,
            ChatAttachedItemResolver attachedItemResolver,
            ChatAttachmentStoragePort attachmentStorage,
            ChatAttachmentSecurityHelper attachmentSecurityHelper,
            ObjectMapper objectMapper,
            TransactionTemplate transactionTemplate
    ) {
        this(
                conversationRepository,
                participantRepository,
                messageRepository,
                itemRepository,
                outboxEventRepository,
                complaintAuthorizationGuard,
                attachedItemResolver,
                attachmentStorage,
                attachmentSecurityHelper,
                objectMapper,
                transactionTemplate,
                Clock.systemUTC()
        );
    }

    public ChatMessageServiceImpl(
            ConversationRepository conversationRepository,
            ConversationParticipantRepository participantRepository,
            ChatMessageRepository messageRepository,
            ConversationItemRepository itemRepository,
            ChatOutboxEventRepository outboxEventRepository,
            ComplaintAuthorizationGuard complaintAuthorizationGuard,
            ChatAttachedItemResolver attachedItemResolver,
            ChatAttachmentStoragePort attachmentStorage,
            ChatAttachmentSecurityHelper attachmentSecurityHelper,
            ObjectMapper objectMapper,
            TransactionTemplate transactionTemplate,
            Clock clock
    ) {
        this.conversationRepository = conversationRepository;
        this.participantRepository = participantRepository;
        this.messageRepository = messageRepository;
        this.itemRepository = itemRepository;
        this.outboxEventRepository = outboxEventRepository;
        this.attachedItemResolver = attachedItemResolver;
        this.attachmentStorage = attachmentStorage;
        this.attachmentSecurityHelper = attachmentSecurityHelper;
        this.objectMapper = objectMapper;
        this.transactionTemplate = transactionTemplate;
        Clock resolvedClock = clock != null ? clock : Clock.systemUTC();
        this.clock = resolvedClock;
        this.membershipVerifier = new ChatMembershipVerifier(
                conversationRepository,
                participantRepository,
                complaintAuthorizationGuard,
                transactionTemplate,
                resolvedClock
        );
    }

    @Override
    public MessageCursorPageResponse getMessageHistory(
            UUID callerId,
            UUID conversationId,
            String beforeCursor,
            int size
    ) {
        assertNoActiveTransaction("getMessageHistory");
        if (callerId == null) {
            throw new BusinessException(ChatErrorCode.CHAT_FORBIDDEN);
        }
        if (conversationId == null || size < 1 || size > MAX_HISTORY_PAGE_SIZE) {
            throw new BusinessException(
                    ChatErrorCode.CHAT_INVALID_DOMAIN_STATE,
                    "Tham số phân trang tin nhắn không hợp lệ (1 <= size <= " + MAX_HISTORY_PAGE_SIZE + ")"
            );
        }
        DecodedCursor cursor = (beforeCursor != null && !beforeCursor.isBlank())
                ? ChatCursorCodec.decode(beforeCursor)
                : null;

        verifyActiveMembershipAndLiveAccess(conversationId, callerId);

        List<ChatMessage> fetched = transactionTemplate.execute(tx ->
                messageRepository.findHistoryBeforeCursor(
                        conversationId,
                        cursor != null ? cursor.createdAt() : null,
                        cursor != null ? cursor.messageId() : null,
                        size + 1
                )
        );
        if (fetched == null || fetched.isEmpty()) {
            return new MessageCursorPageResponse(List.of(), null, false, size);
        }
        boolean hasMore = fetched.size() > size;
        List<ChatMessage> pageMessages = hasMore ? fetched.subList(0, size) : fetched;
        List<ChatMessageResponse> responses = pageMessages.stream()
                .map(this::toMessageResponse)
                .toList();

        ChatMessage oldestInPage = pageMessages.get(pageMessages.size() - 1);
        String nextCursor = hasMore
                ? ChatCursorCodec.encode(oldestInPage.getCreatedAt(), oldestInPage.getMessageId())
                : null;
        return new MessageCursorPageResponse(responses, nextCursor, hasMore, size);
    }

    @Override
    public SendMessageResult sendMessage(
            UUID callerId,
            UUID conversationId,
            SendMessageRequest request
    ) {
        assertNoActiveTransaction("sendMessage");
        if (callerId == null) {
            throw new BusinessException(ChatErrorCode.CHAT_FORBIDDEN);
        }
        if (conversationId == null || request == null) {
            throw new BusinessException(ChatErrorCode.CHAT_INVALID_MESSAGE_PAYLOAD);
        }

        ValidatedMessageInput input = validateMessageInput(callerId, conversationId, request);
        VerifiedMembership membership = verifyActiveMembershipAndLiveAccess(conversationId, callerId);
        Conversation conversation = membership.conversation();
        if (!conversation.getStatus().allowsNewMessages()) {
            throw new BusinessException(ChatErrorCode.CHAT_CONVERSATION_CLOSED);
        }

        // Fast idempotency check (read-only TX) before any external S3/Catalog/Auction calls
        Optional<ChatMessage> existingPreCheck = transactionTemplate.execute(tx ->
                messageRepository.findByIdempotencyKey(conversationId, callerId, input.clientMessageId()));
        if (existingPreCheck != null && existingPreCheck.isPresent()) {
            return handleExistingIdempotentMessage(existingPreCheck.get(), input);
        }

        // For a brand-new logical message: enforce upload token expiry and verify S3 + item snapshots OUTSIDE TX
        long nowEpoch = clock.instant().getEpochSecond();
        for (StagedAttachmentClaims claims : input.attachmentClaims()) {
            if (nowEpoch > claims.expiresAtEpochSeconds()) {
                throw new BusinessException(ChatErrorCode.CHAT_INVALID_ATTACHMENT,
                        "Phiên tải tệp đính kèm đã hết hạn, vui lòng tải lại ảnh");
            }
            try {
                attachmentStorage.verifyPrivateObjectExists(
                        claims.mediaId(), claims.contentType(), claims.fileSizeBytes());
            } catch (BusinessException ex) {
                if (ex.getErrorCode() == ChatErrorCode.CHAT_ATTACHMENT_NOT_FOUND) {
                    throw new BusinessException(ChatErrorCode.CHAT_INVALID_ATTACHMENT,
                            "Tệp đính kèm chưa được tải lên hoặc không còn tồn tại");
                }
                throw ex;
            }
        }

        AttachedItemSnapshot resolvedItemSnapshot = input.attachedItem() != null
                ? attachedItemResolver.resolveAndVerify(
                        input.attachedItem().itemType(),
                        input.attachedItem().itemId(),
                        input.attachedItem().variantId(),
                        conversation.getSellerId()
                )
                : null;

        try {
            return transactionTemplate.execute(tx ->
                    persistNewMessageAtomically(conversationId, callerId, membership.resolvedRole(), input, resolvedItemSnapshot));
        } catch (DataIntegrityViolationException conflict) {
            if (!isMessageIdempotencyConstraintViolation(conflict)) {
                throw conflict;
            }
            log.debug("Concurrent idempotency constraint hit on message ({}, {}, {}); reloading winner",
                    conversationId, callerId, input.clientMessageId());
            ChatMessage winner = transactionTemplate.execute(tx ->
                    messageRepository.findByIdempotencyKey(conversationId, callerId, input.clientMessageId())
                            .orElseThrow(() -> conflict));
            return handleExistingIdempotentMessage(winner, input);
        }
    }

    @Override
    public List<UploadedAttachmentResponse> uploadAttachments(
            UUID callerId,
            UUID conversationId,
            List<AttachmentUploadInput> files
    ) {
        assertNoActiveTransaction("uploadAttachments");
        if (callerId == null) {
            throw new BusinessException(ChatErrorCode.CHAT_FORBIDDEN);
        }
        if (conversationId == null || files == null || files.isEmpty()
                || files.size() > ChatMessage.MAX_ATTACHMENTS_PER_MESSAGE) {
            throw new BusinessException(ChatErrorCode.CHAT_INVALID_ATTACHMENT,
                    "Số lượng tệp ảnh tải lên phải từ 1 đến " + ChatMessage.MAX_ATTACHMENTS_PER_MESSAGE + " tệp");
        }

        VerifiedMembership membership = verifyActiveMembershipAndLiveAccess(conversationId, callerId);
        if (!membership.conversation().getStatus().allowsNewMessages()) {
            throw new BusinessException(ChatErrorCode.CHAT_CONVERSATION_CLOSED);
        }

        // Validate ALL files in the batch before uploading any to S3 to avoid partial orphan uploads on bad input
        List<ValidatedUploadFile> validatedFiles = new ArrayList<>(files.size());
        for (AttachmentUploadInput file : files) {
            if (file == null) {
                throw new BusinessException(ChatErrorCode.CHAT_INVALID_ATTACHMENT, "Tệp ảnh không hợp lệ");
            }
            validatedFiles.add(attachmentSecurityHelper.validateUploadBytes(
                    conversationId,
                    file.originalFilename(),
                    file.contentType(),
                    file.bytes()
            ));
        }

        List<String> uploadedKeys = new ArrayList<>(validatedFiles.size());
        List<UploadedAttachmentResponse> responses = new ArrayList<>(validatedFiles.size());
        try {
            for (ValidatedUploadFile validated : validatedFiles) {
                attachmentStorage.uploadPrivateObject(validated.objectKey(), validated.bytes(), validated.contentType());
                uploadedKeys.add(validated.objectKey());
                String token = attachmentSecurityHelper.issueUploadToken(conversationId, callerId, validated);
                responses.add(new UploadedAttachmentResponse(
                        token,
                        validated.objectKey(),
                        validated.fileName(),
                        validated.contentType(),
                        validated.sizeBytes()
                ));
            }
            return List.copyOf(responses);
        } catch (RuntimeException ex) {
            // Roll back already-uploaded S3 objects in this batch if a later upload fails
            for (String uploadedKey : uploadedKeys) {
                attachmentStorage.deleteObjectQuietly(uploadedKey);
            }
            throw ex;
        }
    }

    @Override
    public DownloadedAttachment downloadAttachment(
            UUID callerId,
            UUID conversationId,
            UUID attachmentId
    ) {
        assertNoActiveTransaction("downloadAttachment");
        if (callerId == null) {
            throw new BusinessException(ChatErrorCode.CHAT_FORBIDDEN);
        }
        if (conversationId == null || attachmentId == null) {
            throw new BusinessException(ChatErrorCode.CHAT_ATTACHMENT_NOT_FOUND);
        }

        // Enforces live active membership & live COMPLAINT staff authorization on every download
        verifyActiveMembershipAndLiveAccess(conversationId, callerId);

        ChatMessageAttachment attachment = transactionTemplate.execute(tx ->
                messageRepository.findActiveAttachment(conversationId, attachmentId)
                        .orElseThrow(() -> new BusinessException(ChatErrorCode.CHAT_ATTACHMENT_NOT_FOUND)));

        if (attachment == null || attachment.getMediaId() == null
                || !attachment.getMediaId().startsWith("chat/" + conversationId + "/")) {
            throw new BusinessException(ChatErrorCode.CHAT_ATTACHMENT_NOT_FOUND);
        }

        StoredAttachmentObject stored = attachmentStorage.downloadPrivateObject(attachment.getMediaId());
        return new DownloadedAttachment(
                stored.bytes(),
                attachment.getContentType(),
                attachment.getFileName(),
                stored.contentLength()
        );
    }

    private VerifiedMembership verifyActiveMembershipAndLiveAccess(UUID conversationId, UUID callerId) {
        return membershipVerifier.verifyActiveMembershipAndLiveAccess(conversationId, callerId);
    }

    private ValidatedMessageInput validateMessageInput(
            UUID callerId,
            UUID conversationId,
            SendMessageRequest request
    ) {
        if (request.messageType() == null || !request.messageType().isUserGenerated()) {
            throw new BusinessException(ChatErrorCode.CHAT_INVALID_MESSAGE_TYPE,
                    "Người dùng không thể gửi tin nhắn loại SYSTEM");
        }
        if (request.clientMessageId() == null || request.clientMessageId().isBlank()
                || request.clientMessageId().trim().length() > 100) {
            throw new BusinessException(ChatErrorCode.CHAT_INVALID_MESSAGE_PAYLOAD, "clientMessageId không hợp lệ");
        }
        String normalizedClientMessageId = request.clientMessageId().trim();

        String normalizedContent = request.content() != null ? request.content().trim() : null;
        if (normalizedContent != null && normalizedContent.isEmpty()) {
            normalizedContent = null;
        }
        if (normalizedContent != null && normalizedContent.length() > ChatMessage.MAX_CONTENT_LENGTH) {
            throw new BusinessException(ChatErrorCode.CHAT_INVALID_MESSAGE_PAYLOAD,
                    "Nội dung tin nhắn không được vượt quá " + ChatMessage.MAX_CONTENT_LENGTH + " ký tự");
        }

        List<AttachmentRefRequest> rawAttachments = request.attachments() != null ? request.attachments() : List.of();
        if (rawAttachments.size() > ChatMessage.MAX_ATTACHMENTS_PER_MESSAGE) {
            throw new BusinessException(ChatErrorCode.CHAT_INVALID_ATTACHMENT,
                    "Mỗi tin nhắn chỉ được đính kèm tối đa " + ChatMessage.MAX_ATTACHMENTS_PER_MESSAGE + " ảnh");
        }

        List<StagedAttachmentClaims> parsedClaims = new ArrayList<>(rawAttachments.size());
        Set<String> seenMediaIds = new HashSet<>();
        for (AttachmentRefRequest ref : rawAttachments) {
            if (ref == null) {
                throw new BusinessException(ChatErrorCode.CHAT_INVALID_ATTACHMENT, "attachmentToken không được để trống");
            }
            StagedAttachmentClaims claims = attachmentSecurityHelper.verifyUploadToken(
                    ref.attachmentToken(), callerId, conversationId, false);
            if (!seenMediaIds.add(claims.mediaId())) {
                throw new BusinessException(ChatErrorCode.CHAT_INVALID_ATTACHMENT,
                        "Không thể đính kèm trùng lặp cùng một tệp ảnh trong một tin nhắn");
            }
            parsedClaims.add(claims);
        }

        switch (request.messageType()) {
            case TEXT -> {
                if (normalizedContent == null) {
                    throw new BusinessException(ChatErrorCode.CHAT_INVALID_MESSAGE_PAYLOAD,
                            "Tin nhắn TEXT bắt buộc phải có nội dung");
                }
            }
            case IMAGE -> {
                if (parsedClaims.isEmpty()) {
                    throw new BusinessException(ChatErrorCode.CHAT_INVALID_MESSAGE_PAYLOAD,
                            "Tin nhắn IMAGE bắt buộc phải có ít nhất 1 tệp ảnh");
                }
            }
            case ITEM_SHARE -> {
                if (request.attachedItem() == null) {
                    throw new BusinessException(ChatErrorCode.CHAT_INVALID_MESSAGE_PAYLOAD,
                            "Tin nhắn ITEM_SHARE bắt buộc phải có attachedItem");
                }
            }
            case SYSTEM -> throw new BusinessException(ChatErrorCode.CHAT_INVALID_MESSAGE_TYPE);
        }

        return new ValidatedMessageInput(
                request.messageType(),
                normalizedContent,
                List.copyOf(parsedClaims),
                request.attachedItem(),
                normalizedClientMessageId
        );
    }

    private SendMessageResult persistNewMessageAtomically(
            UUID conversationId,
            UUID callerId,
            ChatParticipantRole verifiedRole,
            ValidatedMessageInput input,
            AttachedItemSnapshot resolvedItemSnapshot
    ) {
        Conversation lockedConversation = conversationRepository.findByIdForUpdate(conversationId)
                .orElseThrow(() -> new BusinessException(ChatErrorCode.CHAT_CONVERSATION_NOT_FOUND));
        if (!lockedConversation.getStatus().allowsNewMessages()) {
            throw new BusinessException(ChatErrorCode.CHAT_CONVERSATION_CLOSED);
        }

        ConversationParticipant activeParticipant = participantRepository
                .findByConversationIdAndUserId(conversationId, callerId)
                .filter(ConversationParticipant::isActive)
                .orElseThrow(() -> new BusinessException(ChatErrorCode.CHAT_FORBIDDEN));

        // Double-check idempotency after acquiring conversation lock
        Optional<ChatMessage> existingAfterLock = messageRepository.findByIdempotencyKey(
                conversationId, callerId, input.clientMessageId());
        if (existingAfterLock.isPresent()) {
            return handleExistingIdempotentMessage(existingAfterLock.get(), input);
        }

        for (StagedAttachmentClaims claims : input.attachmentClaims()) {
            if (messageRepository.existsAttachmentByMediaId(claims.mediaId())) {
                throw new BusinessException(ChatErrorCode.CHAT_INVALID_ATTACHMENT,
                        "Tệp ảnh này đã được sử dụng trong một tin nhắn khác");
            }
        }

        Instant now = clock.instant().truncatedTo(ChronoUnit.MICROS);
        if (lockedConversation.getChannelType() == ChatChannelType.COMPLAINT
                && activeParticipant.getParticipantRole().isStaffParticipant()
                && activeParticipant.getParticipantRole() != verifiedRole) {
            activeParticipant.syncStaffRole(verifiedRole, now);
            participantRepository.save(activeParticipant);
        }
        ChatParticipantRole effectiveRole = (lockedConversation.getChannelType() == ChatChannelType.COMPLAINT
                && activeParticipant.getParticipantRole().isStaffParticipant())
                ? verifiedRole
                : activeParticipant.getParticipantRole();

        UUID messageId = UUID.randomUUID();
        List<ChatMessageAttachment> domainAttachments = new ArrayList<>(input.attachmentClaims().size());
        for (int i = 0; i < input.attachmentClaims().size(); i++) {
            StagedAttachmentClaims claims = input.attachmentClaims().get(i);
            UUID attachmentId = UUID.randomUUID();
            String privateDownloadUrl = buildPrivateDownloadUrl(conversationId, attachmentId);
            domainAttachments.add(ChatMessageAttachment.reconstitute(
                    attachmentId,
                    messageId,
                    conversationId,
                    claims.mediaId(),
                    claims.fileName(),
                    privateDownloadUrl,
                    claims.contentType(),
                    claims.fileSizeBytes(),
                    i,
                    now
            ));
        }

        long nextSeq = lockedConversation.allocateNextMessageSeq();
        ChatMessage messageToPersist = ChatMessage.createUserMessage(
                messageId,
                conversationId,
                callerId,
                effectiveRole,
                input.messageType(),
                input.content(),
                input.clientMessageId(),
                resolvedItemSnapshot,
                domainAttachments,
                nextSeq,
                now
        );

        ChatMessage persisted = messageRepository.save(messageToPersist);
        if (resolvedItemSnapshot != null) {
            itemRepository.upsertSharedItem(conversationId, resolvedItemSnapshot, callerId, now);
        }

        lockedConversation.recordLatestMessage(persisted.getMessageId(), buildLastMessagePreview(persisted), persisted.getCreatedAt());
        conversationRepository.save(lockedConversation);

        participantRepository.incrementUnreadCountForOtherActiveParticipants(conversationId, callerId, persisted.getCreatedAt());

        UUID outboxEventId = UUID.randomUUID();
        ChatMessageResponse responseDto = toMessageResponse(persisted);
        String outboxPayloadJson = serializeOutboxPayload(outboxEventId, lockedConversation.getChannelType(), responseDto);
        ChatOutboxEvent outboxEvent = ChatOutboxEvent.reconstitute(
                outboxEventId,
                conversationId,
                persisted.getMessageId(),
                ChatOutboxEventType.CHAT_MESSAGE_CREATED,
                outboxPayloadJson,
                ChatOutboxStatus.PENDING,
                null,
                null,
                0,
                persisted.getCreatedAt(),
                null,
                persisted.getCreatedAt(),
                null
        );
        outboxEventRepository.save(outboxEvent);
        if (applicationEventPublisher != null) {
            applicationEventPublisher.publishEvent(new ChatOutboxCreatedInternalEvent(outboxEventId));
        }

        return new SendMessageResult(responseDto, true);
    }

    private SendMessageResult handleExistingIdempotentMessage(ChatMessage existing, ValidatedMessageInput input) {
        if (!isSameSemanticPayload(existing, input)) {
            throw new BusinessException(ChatErrorCode.CHAT_IDEMPOTENCY_CONFLICT);
        }
        return new SendMessageResult(toMessageResponse(existing), false);
    }

    private static boolean isSameSemanticPayload(ChatMessage existing, ValidatedMessageInput input) {
        if (existing.getMessageType() != input.messageType()) {
            return false;
        }
        String existingContent = (existing.getContent() != null && !existing.getContent().isBlank())
                ? existing.getContent().trim()
                : null;
        if (!Objects.equals(existingContent, input.content())) {
            return false;
        }
        List<String> existingMediaIds = existing.getAttachments().stream()
                .map(ChatMessageAttachment::getMediaId)
                .toList();
        List<String> requestedMediaIds = input.attachmentClaims().stream()
                .map(StagedAttachmentClaims::mediaId)
                .toList();
        if (!existingMediaIds.equals(requestedMediaIds)) {
            return false;
        }

        AttachedItemSnapshot existingItem = existing.getAttachedItemSnapshot();
        AttachedItemRequest requestedItem = input.attachedItem();
        if (existingItem == null && requestedItem == null) {
            return true;
        }
        if (existingItem == null || requestedItem == null) {
            return false;
        }
        return existingItem.itemType() == requestedItem.itemType()
                && Objects.equals(existingItem.itemId(), requestedItem.itemId())
                && Objects.equals(existingItem.variantId(), requestedItem.variantId());
    }

    private ChatMessageResponse toMessageResponse(ChatMessage msg) {
        return ChatOutboxPayloadSerializer.toMessageResponse(msg, objectMapper);
    }

    private String serializeOutboxPayload(UUID eventId, ChatChannelType channelType, ChatMessageResponse msg) {
        return ChatOutboxPayloadSerializer.serializeMessageCreatedPayload(eventId, channelType, msg, objectMapper);
    }

    private static String buildLastMessagePreview(ChatMessage msg) {
        if (msg.getContent() != null && !msg.getContent().isBlank()) {
            return msg.getContent();
        }
        return switch (msg.getMessageType()) {
            case IMAGE -> "[Hình ảnh]";
            case ITEM_SHARE -> "[Sản phẩm đính kèm]";
            default -> "[Tin nhắn]";
        };
    }

    private static String buildPrivateDownloadUrl(UUID conversationId, UUID attachmentId) {
        return "/api/v1/chat/conversations/" + conversationId + "/attachments/" + attachmentId + "/download";
    }

    private static boolean isMessageIdempotencyConstraintViolation(Throwable error) {
        Throwable curr = error;
        while (curr != null) {
            String msg = curr.getMessage();
            if (msg != null && msg.toLowerCase().contains(IDEMPOTENCY_CONSTRAINT_NAME)) {
                return true;
            }
            curr = curr.getCause();
        }
        return false;
    }

    private static void assertNoActiveTransaction(String op) {
        if (TransactionSynchronizationManager.isActualTransactionActive()) {
            throw new IllegalStateException(op + " must not run inside an outer DB transaction");
        }
    }

    private record ValidatedMessageInput(
            ChatMessageType messageType,
            String content,
            List<StagedAttachmentClaims> attachmentClaims,
            AttachedItemRequest attachedItem,
            String clientMessageId
    ) {
    }
}
