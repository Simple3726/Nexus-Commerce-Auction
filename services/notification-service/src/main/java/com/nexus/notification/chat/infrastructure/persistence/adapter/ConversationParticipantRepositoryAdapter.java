package com.nexus.notification.chat.infrastructure.persistence.adapter;

import com.nexus.notification.chat.domain.model.ChatParticipantRole;
import com.nexus.notification.chat.domain.model.ConversationParticipant;
import com.nexus.notification.chat.domain.repository.ConversationParticipantRepository;
import com.nexus.notification.chat.infrastructure.persistence.entity.ChatConversationParticipantJpaEntity;
import com.nexus.notification.chat.infrastructure.persistence.repository.ChatConversationParticipantSpringDataRepository;
import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.Objects;
import java.util.Optional;
import java.util.UUID;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

@Component
public class ConversationParticipantRepositoryAdapter implements ConversationParticipantRepository {

    private final ChatConversationParticipantSpringDataRepository repository;

    public ConversationParticipantRepositoryAdapter(ChatConversationParticipantSpringDataRepository repository) {
        this.repository = repository;
    }

    @Override
    @Transactional
    public ConversationParticipant save(ConversationParticipant participant) {
        ChatConversationParticipantJpaEntity saved = repository.saveAndFlush(toJpaEntity(participant));
        return toDomain(saved);
    }

    @Override
    @Transactional
    public List<ConversationParticipant> saveAll(Collection<ConversationParticipant> participants) {
        List<ChatConversationParticipantJpaEntity> entities = participants.stream()
                .map(this::toJpaEntity)
                .toList();
        return repository.saveAllAndFlush(entities).stream()
                .map(this::toDomain)
                .toList();
    }

    @Override
    public Optional<ConversationParticipant> findByConversationIdAndUserId(UUID conversationId, UUID userId) {
        return repository.findByConversationIdAndUserId(conversationId, userId).map(this::toDomain);
    }

    @Override
    public List<ConversationParticipant> findByConversationId(UUID conversationId) {
        return repository.findByConversationIdOrderByJoinedAtAsc(conversationId).stream()
                .map(this::toDomain)
                .toList();
    }

    @Override
    public List<ConversationParticipant> findByConversationIds(Collection<UUID> conversationIds) {
        if (conversationIds == null || conversationIds.isEmpty()) {
            return List.of();
        }
        return repository.findByConversationIdInOrderByJoinedAtAsc(conversationIds).stream()
                .map(this::toDomain)
                .toList();
    }

    @Override
    @Transactional
    public int deactivateStaffParticipantsByConversationIdsAndUserId(
            Collection<UUID> conversationIds,
            UUID userId,
            Instant now
    ) {
        if (conversationIds == null || conversationIds.isEmpty() || userId == null) {
            return 0;
        }
        return repository.deactivateStaffParticipants(conversationIds, userId, now != null ? now : Instant.now());
    }

    @Override
    @Transactional
    public int incrementUnreadCountForOtherActiveParticipants(UUID conversationId, UUID senderId, Instant now) {
        if (conversationId == null || senderId == null) {
            return 0;
        }
        return repository.incrementUnreadCountForOtherActiveParticipants(
                conversationId, senderId, now != null ? now : Instant.now());
    }

    @Override
    @Transactional
    public Optional<ReadWatermarkUpdateResult> advanceReadWatermark(
            UUID conversationId,
            UUID userId,
            Instant candidateAt,
            UUID candidateMessageId,
            Instant now
    ) {
        if (conversationId == null || userId == null || candidateAt == null || candidateMessageId == null) {
            return Optional.empty();
        }
        var viewOpt = repository.findWatermarkView(conversationId, userId);
        if (viewOpt.isEmpty() || !Boolean.TRUE.equals(viewOpt.get().getActive())) {
            return Optional.empty();
        }
        Instant prevAt = viewOpt.get().getLastReadAt();
        UUID prevMsgId = viewOpt.get().getLastReadMessageId();

        Instant ts = now != null ? now : Instant.now();
        Optional<ChatConversationParticipantJpaEntity> updatedOpt = repository.advanceReadWatermarkAndRecount(
                conversationId, userId, candidateAt, candidateMessageId, ts);
        if (updatedOpt.isEmpty()) {
            return Optional.empty();
        }
        ConversationParticipant updated = toDomain(updatedOpt.get());
        boolean advanced = !Objects.equals(prevAt, updated.getLastReadAt())
                || !Objects.equals(prevMsgId, updated.getLastReadMessageId());
        return Optional.of(new ReadWatermarkUpdateResult(updated, advanced));
    }

    private ChatConversationParticipantJpaEntity toJpaEntity(ConversationParticipant domain) {
        return ChatConversationParticipantJpaEntity.builder()
                .id(domain.getId())
                .conversationId(domain.getConversationId())
                .userId(domain.getUserId())
                .participantRole(domain.getParticipantRole().name())
                .displayName(domain.getDisplayName())
                .avatarUrl(domain.getAvatarUrl())
                .joinedAt(domain.getJoinedAt())
                .lastReadAt(domain.getLastReadAt())
                .lastReadMessageId(domain.getLastReadMessageId())
                .unreadCount(domain.getUnreadCount())
                .isActive(domain.isActive())
                .createdAt(domain.getCreatedAt())
                .updatedAt(domain.getUpdatedAt())
                .build();
    }

    private ConversationParticipant toDomain(ChatConversationParticipantJpaEntity entity) {
        return ConversationParticipant.reconstitute(
                entity.getId(),
                entity.getConversationId(),
                entity.getUserId(),
                ChatParticipantRole.valueOf(entity.getParticipantRole()),
                entity.getDisplayName(),
                entity.getAvatarUrl(),
                entity.getJoinedAt(),
                entity.getLastReadAt(),
                entity.getLastReadMessageId(),
                entity.getUnreadCount(),
                entity.isActive(),
                entity.getCreatedAt(),
                entity.getUpdatedAt()
        );
    }
}
