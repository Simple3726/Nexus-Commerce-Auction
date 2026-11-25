package com.nexus.notification.chat.infrastructure.persistence.adapter;

import com.nexus.notification.chat.domain.model.ChatChannelType;
import com.nexus.notification.chat.domain.model.ChatConversationStatus;
import com.nexus.notification.chat.domain.model.ChatParticipantRole;
import com.nexus.notification.chat.domain.model.Conversation;
import com.nexus.notification.chat.domain.repository.ConversationRepository;
import com.nexus.notification.chat.infrastructure.persistence.entity.ChatConversationJpaEntity;
import com.nexus.notification.chat.infrastructure.persistence.repository.ChatConversationSpringDataRepository;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

@Component
public class ConversationRepositoryAdapter implements ConversationRepository {

    private final ChatConversationSpringDataRepository repository;

    public ConversationRepositoryAdapter(ChatConversationSpringDataRepository repository) {
        this.repository = repository;
    }

    @Override
    @Transactional
    public Conversation save(Conversation conversation) {
        ChatConversationJpaEntity entity = toJpaEntity(conversation);
        ChatConversationJpaEntity saved = repository.saveAndFlush(entity);
        return toDomain(saved);
    }

    @Override
    public Optional<Conversation> findById(UUID conversationId) {
        return repository.findById(conversationId).map(this::toDomain);
    }

    @Override
    public Optional<Conversation> findByIdForUpdate(UUID conversationId) {
        return repository.findByIdForUpdate(conversationId).map(this::toDomain);
    }

    @Override
    public Optional<Conversation> findDirectConversation(ChatChannelType channelType, UUID buyerId, UUID sellerId) {
        return repository.findByChannelTypeAndBuyerIdAndSellerId(channelType.name(), buyerId, sellerId)
                .map(this::toDomain);
    }

    @Override
    public Optional<Conversation> findComplaintByDisputeCode(String disputeCode) {
        return repository.findByChannelTypeAndDisputeCodeIgnoreCase(ChatChannelType.COMPLAINT.name(), disputeCode)
                .map(this::toDomain);
    }

    @Override
    public Optional<Conversation> findComplaintByDisputeIdOrCode(UUID disputeId, String disputeCode) {
        if (disputeCode != null && !disputeCode.isBlank()) {
            Optional<Conversation> byCode = findComplaintByDisputeCode(disputeCode.trim());
            if (byCode.isPresent()) {
                return byCode;
            }
        }
        if (disputeId != null) {
            return repository.findByChannelTypeAndDisputeId(ChatChannelType.COMPLAINT.name(), disputeId)
                    .map(this::toDomain);
        }
        return Optional.empty();
    }

    @Override
    public List<Conversation> findActiveStaffComplaintConversations(UUID userId) {
        if (userId == null) {
            return List.of();
        }
        return repository.findActiveStaffComplaintConversations(userId).stream()
                .map(this::toDomain)
                .toList();
    }

    @Override
    public ConversationPageResult findUserConversations(
            UUID userId,
            ChatChannelType channelType,
            ChatParticipantRole role,
            String keyword,
            int page,
            int size
    ) {
        String channelParam = channelType != null ? channelType.name() : "";
        String roleParam = role != null ? role.name() : "";
        String keywordPattern = buildLikePattern(keyword);
        Page<ChatConversationJpaEntity> resultPage = repository.findUserConversations(
                userId,
                channelParam,
                roleParam,
                keywordPattern,
                PageRequest.of(page, size)
        );
        List<Conversation> items = resultPage.getContent().stream()
                .map(this::toDomain)
                .toList();
        return new ConversationPageResult(
                items,
                resultPage.getNumber(),
                resultPage.getSize(),
                resultPage.getTotalElements(),
                resultPage.getTotalPages(),
                resultPage.hasNext()
        );
    }

    private String buildLikePattern(String keyword) {
        if (keyword == null || keyword.isBlank()) {
            return "";
        }
        String escaped = keyword.trim()
                .replace("\\", "\\\\")
                .replace("%", "\\%")
                .replace("_", "\\_");
        return "%" + escaped + "%";
    }

    private ChatConversationJpaEntity toJpaEntity(Conversation domain) {
        return ChatConversationJpaEntity.builder()
                .conversationId(domain.getConversationId())
                .channelType(domain.getChannelType().name())
                .status(domain.getStatus().name())
                .buyerId(domain.getBuyerId())
                .sellerId(domain.getSellerId())
                .disputeId(domain.getDisputeId())
                .disputeCode(domain.getDisputeCode())
                .orderId(domain.getOrderId())
                .complaintItemTitle(domain.getComplaintItemTitle())
                .complaintReason(domain.getComplaintReason())
                .complaintStatus(domain.getComplaintStatus())
                .lastMessageId(domain.getLastMessageId())
                .lastMessagePreview(domain.getLastMessagePreview())
                .lastMessageAt(domain.getLastMessageAt())
                .lastMessageSeq(domain.getLastMessageSeq())
                .createdAt(domain.getCreatedAt())
                .updatedAt(domain.getUpdatedAt())
                .build();
    }

    private Conversation toDomain(ChatConversationJpaEntity entity) {
        return Conversation.reconstitute(
                entity.getConversationId(),
                ChatChannelType.valueOf(entity.getChannelType()),
                ChatConversationStatus.valueOf(entity.getStatus()),
                entity.getBuyerId(),
                entity.getSellerId(),
                entity.getDisputeId(),
                entity.getDisputeCode(),
                entity.getOrderId(),
                entity.getComplaintItemTitle(),
                entity.getComplaintReason(),
                entity.getComplaintStatus(),
                entity.getLastMessageId(),
                entity.getLastMessagePreview(),
                entity.getLastMessageAt(),
                entity.getLastMessageSeq(),
                entity.getCreatedAt(),
                entity.getUpdatedAt()
        );
    }
}
