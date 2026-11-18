package com.nexus.notification.chat.infrastructure.persistence.adapter;

import com.nexus.notification.chat.domain.model.AttachedItemSnapshot;
import com.nexus.notification.chat.domain.model.ChatItemType;
import com.nexus.notification.chat.domain.model.ConversationItem;
import com.nexus.notification.chat.domain.repository.ConversationItemRepository;
import com.nexus.notification.chat.infrastructure.persistence.entity.ChatConversationItemJpaEntity;
import com.nexus.notification.chat.infrastructure.persistence.repository.ChatConversationItemSpringDataRepository;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

@Component
public class ConversationItemRepositoryAdapter implements ConversationItemRepository {

    private final ChatConversationItemSpringDataRepository repository;

    public ConversationItemRepositoryAdapter(ChatConversationItemSpringDataRepository repository) {
        this.repository = repository;
    }

    @Override
    @Transactional
    public ConversationItem save(ConversationItem item) {
        ChatConversationItemJpaEntity entity = ChatConversationItemJpaEntity.builder()
                .id(item.getId())
                .conversationId(item.getConversationId())
                .itemType(item.getItemType().name())
                .itemId(item.getItemId())
                .variantId(item.getVariantId())
                .normalizedVariantId(item.getNormalizedVariantId())
                .itemTitle(item.getItemTitle())
                .itemSnapshot(item.getItemSnapshotJson())
                .firstSharedAt(item.getFirstSharedAt())
                .lastSharedAt(item.getLastSharedAt())
                .firstSharedBy(item.getFirstSharedBy())
                .lastSharedBy(item.getLastSharedBy())
                .shareCount(item.getShareCount())
                .build();
        return toDomain(repository.saveAndFlush(entity));
    }

    @Override
    @Transactional
    public ConversationItem upsertSharedItem(
            UUID conversationId,
            AttachedItemSnapshot snapshot,
            UUID sharedBy,
            Instant sharedAt
    ) {
        Instant ts = sharedAt != null ? sharedAt : Instant.now();
        UUID normalizedVariantId = ConversationItem.normalizeVariantId(snapshot.variantId());
        ChatConversationItemJpaEntity entity = repository.upsertSharedItem(
                UUID.randomUUID(),
                conversationId,
                snapshot.itemType().name(),
                snapshot.itemId(),
                snapshot.variantId(),
                normalizedVariantId,
                snapshot.itemTitle(),
                snapshot.snapshotJson(),
                ts,
                sharedBy
        );
        return toDomain(entity);
    }

    @Override
    public List<ConversationItem> findByConversationIdOrderByLastSharedAtDesc(UUID conversationId) {
        return repository.findByConversationIdOrderByLastSharedAtDescIdDesc(conversationId).stream()
                .map(this::toDomain)
                .toList();
    }

    private ConversationItem toDomain(ChatConversationItemJpaEntity entity) {
        return ConversationItem.reconstitute(
                entity.getId(),
                entity.getConversationId(),
                ChatItemType.valueOf(entity.getItemType()),
                entity.getItemId(),
                entity.getVariantId(),
                entity.getItemTitle(),
                entity.getItemSnapshot(),
                entity.getFirstSharedAt(),
                entity.getLastSharedAt(),
                entity.getFirstSharedBy(),
                entity.getLastSharedBy(),
                entity.getShareCount()
        );
    }
}
