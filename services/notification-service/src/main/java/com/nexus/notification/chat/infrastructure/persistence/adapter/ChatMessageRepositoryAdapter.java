package com.nexus.notification.chat.infrastructure.persistence.adapter;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.nexus.notification.chat.domain.model.AttachedItemSnapshot;
import com.nexus.notification.chat.domain.model.ChatItemType;
import com.nexus.notification.chat.domain.model.ChatMessage;
import com.nexus.notification.chat.domain.model.ChatMessageAttachment;
import com.nexus.notification.chat.domain.model.ChatMessageType;
import com.nexus.notification.chat.domain.model.ChatSenderRole;
import com.nexus.notification.chat.domain.repository.ChatMessageRepository;
import com.nexus.notification.chat.infrastructure.persistence.entity.ChatMessageAttachmentJpaEntity;
import com.nexus.notification.chat.infrastructure.persistence.entity.ChatMessageJpaEntity;
import com.nexus.notification.chat.infrastructure.persistence.repository.ChatMessageAttachmentSpringDataRepository;
import com.nexus.notification.chat.infrastructure.persistence.repository.ChatMessageSpringDataRepository;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.stream.Collectors;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

@Component
public class ChatMessageRepositoryAdapter implements ChatMessageRepository {

    private final ChatMessageSpringDataRepository messageRepository;
    private final ChatMessageAttachmentSpringDataRepository attachmentRepository;
    private final ObjectMapper objectMapper;

    public ChatMessageRepositoryAdapter(
            ChatMessageSpringDataRepository messageRepository,
            ChatMessageAttachmentSpringDataRepository attachmentRepository,
            ObjectMapper objectMapper
    ) {
        this.messageRepository = messageRepository;
        this.attachmentRepository = attachmentRepository;
        this.objectMapper = objectMapper;
    }

    @Override
    @Transactional
    public ChatMessage save(ChatMessage message) {
        ChatMessageJpaEntity savedMessage = messageRepository.saveAndFlush(toMessageJpaEntity(message));
        List<ChatMessageAttachmentJpaEntity> attachmentEntities = message.getAttachments().stream()
                .map(this::toAttachmentJpaEntity)
                .toList();
        List<ChatMessageAttachmentJpaEntity> savedAttachments = attachmentEntities.isEmpty()
                ? List.of()
                : attachmentRepository.saveAllAndFlush(attachmentEntities);
        return toDomain(savedMessage, savedAttachments);
    }

    @Override
    public Optional<ChatMessage> findById(UUID messageId) {
        return messageRepository.findById(messageId).map(entity -> {
            List<ChatMessageAttachmentJpaEntity> attachments = attachmentRepository.findByMessageIdOrderBySortOrderAsc(messageId);
            return toDomain(entity, attachments);
        });
    }

    @Override
    public Optional<ChatMessage> findActiveByMessageIdAndConversationId(UUID messageId, UUID conversationId) {
        if (messageId == null || conversationId == null) {
            return Optional.empty();
        }
        return messageRepository.findByMessageIdAndConversationIdAndIsDeletedFalse(messageId, conversationId)
                .map(entity -> toDomain(entity, List.of()));
    }

    @Override
    public Optional<ChatMessage> findLatestActiveMessage(UUID conversationId) {
        if (conversationId == null) {
            return Optional.empty();
        }
        return messageRepository.findLatestActiveMessages(conversationId, 1).stream()
                .findFirst()
                .map(entity -> toDomain(entity, List.of()));
    }

    @Override
    public Optional<ChatMessage> findByIdempotencyKey(UUID conversationId, UUID senderId, String clientMessageId) {
        return messageRepository.findByConversationIdAndSenderIdAndClientMessageId(conversationId, senderId, clientMessageId)
                .map(entity -> {
                    List<ChatMessageAttachmentJpaEntity> attachments =
                            attachmentRepository.findByMessageIdOrderBySortOrderAsc(entity.getMessageId());
                    return toDomain(entity, attachments);
                });
    }

    @Override
    public List<ChatMessage> findHistoryBeforeCursor(
            UUID conversationId,
            Instant cursorCreatedAt,
            UUID cursorMessageId,
            int limit
    ) {
        List<ChatMessageJpaEntity> entities = (cursorCreatedAt == null || cursorMessageId == null)
                ? messageRepository.findLatestActiveMessages(conversationId, limit)
                : messageRepository.findActiveMessagesBeforeCursor(conversationId, cursorCreatedAt, cursorMessageId, limit);

        if (entities.isEmpty()) {
            return List.of();
        }
        List<UUID> messageIds = entities.stream().map(ChatMessageJpaEntity::getMessageId).toList();
        Map<UUID, List<ChatMessageAttachmentJpaEntity>> attachmentsByMsgId = attachmentRepository
                .findByMessageIdInOrderByMessageIdAscSortOrderAsc(messageIds)
                .stream()
                .collect(Collectors.groupingBy(ChatMessageAttachmentJpaEntity::getMessageId));

        return entities.stream()
                .map(e -> toDomain(e, attachmentsByMsgId.getOrDefault(e.getMessageId(), List.of())))
                .toList();
    }

    @Override
    public Optional<ChatMessageAttachment> findActiveAttachment(UUID conversationId, UUID attachmentId) {
        if (conversationId == null || attachmentId == null) {
            return Optional.empty();
        }
        return attachmentRepository.findActiveAttachment(conversationId, attachmentId)
                .map(this::toAttachmentDomain);
    }

    @Override
    public boolean existsAttachmentByMediaId(String mediaId) {
        if (mediaId == null || mediaId.isBlank()) {
            return false;
        }
        return attachmentRepository.existsByMediaId(mediaId.trim());
    }

    private ChatMessageJpaEntity toMessageJpaEntity(ChatMessage domain) {
        AttachedItemSnapshot snapshot = domain.getAttachedItemSnapshot();
        return ChatMessageJpaEntity.builder()
                .messageId(domain.getMessageId())
                .conversationId(domain.getConversationId())
                .senderId(domain.getSenderId())
                .senderRole(domain.getSenderRole().name())
                .messageType(domain.getMessageType().name())
                .content(domain.getContent())
                .clientMessageId(domain.getClientMessageId())
                .attachedItemType(snapshot != null ? snapshot.itemType().name() : null)
                .attachedItemId(snapshot != null ? snapshot.itemId() : null)
                .attachedVariantId(snapshot != null ? snapshot.variantId() : null)
                .attachedItemSnapshot(snapshot != null ? snapshot.snapshotJson() : null)
                .isDeleted(domain.isDeleted())
                .createdAt(domain.getCreatedAt())
                .build();
    }

    private ChatMessageAttachmentJpaEntity toAttachmentJpaEntity(ChatMessageAttachment domain) {
        return ChatMessageAttachmentJpaEntity.builder()
                .attachmentId(domain.getAttachmentId())
                .messageId(domain.getMessageId())
                .conversationId(domain.getConversationId())
                .mediaId(domain.getMediaId())
                .fileName(domain.getFileName())
                .fileUrl(domain.getFileUrl())
                .contentType(domain.getContentType())
                .fileSizeBytes(domain.getFileSizeBytes())
                .sortOrder(domain.getSortOrder())
                .createdAt(domain.getCreatedAt())
                .build();
    }

    private ChatMessage toDomain(
            ChatMessageJpaEntity entity,
            List<ChatMessageAttachmentJpaEntity> attachmentEntities
    ) {
        AttachedItemSnapshot snapshot = null;
        if (entity.getAttachedItemType() != null && entity.getAttachedItemId() != null && entity.getAttachedItemSnapshot() != null) {
            String title = extractTitleFromSnapshot(entity.getAttachedItemSnapshot());
            snapshot = new AttachedItemSnapshot(
                    ChatItemType.valueOf(entity.getAttachedItemType()),
                    entity.getAttachedItemId(),
                    entity.getAttachedVariantId(),
                    title,
                    entity.getAttachedItemSnapshot()
            );
        }

        List<ChatMessageAttachment> domainAttachments = attachmentEntities.stream()
                .map(this::toAttachmentDomain)
                .toList();

        return ChatMessage.reconstitute(
                entity.getMessageId(),
                entity.getConversationId(),
                entity.getSenderId(),
                ChatSenderRole.valueOf(entity.getSenderRole()),
                ChatMessageType.valueOf(entity.getMessageType()),
                entity.getContent(),
                entity.getClientMessageId(),
                snapshot,
                domainAttachments,
                entity.isDeleted(),
                entity.getCreatedAt()
        );
    }

    private String extractTitleFromSnapshot(String json) {
        try {
            JsonNode node = objectMapper.readTree(json);
            if (node.hasNonNull("name")) {
                return node.get("name").asText();
            }
            if (node.hasNonNull("productName")) {
                return node.get("productName").asText();
            }
            if (node.hasNonNull("title")) {
                return node.get("title").asText();
            }
        } catch (Exception ignored) {
        }
        return "Shared Item";
    }

    private ChatMessageAttachment toAttachmentDomain(ChatMessageAttachmentJpaEntity att) {
        return ChatMessageAttachment.reconstitute(
                att.getAttachmentId(),
                att.getMessageId(),
                att.getConversationId(),
                att.getMediaId(),
                att.getFileName(),
                att.getFileUrl(),
                att.getContentType(),
                att.getFileSizeBytes(),
                att.getSortOrder(),
                att.getCreatedAt()
        );
    }
}
