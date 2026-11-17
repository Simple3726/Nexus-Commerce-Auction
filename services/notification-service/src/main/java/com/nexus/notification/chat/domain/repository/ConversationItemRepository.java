package com.nexus.notification.chat.domain.repository;

import com.nexus.notification.chat.domain.model.AttachedItemSnapshot;
import com.nexus.notification.chat.domain.model.ConversationItem;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

/**
 * Domain repository port for {@link ConversationItem}.
 */
public interface ConversationItemRepository {

    ConversationItem save(ConversationItem item);

    ConversationItem upsertSharedItem(UUID conversationId, AttachedItemSnapshot snapshot, UUID sharedBy, Instant sharedAt);

    List<ConversationItem> findByConversationIdOrderByLastSharedAtDesc(UUID conversationId);
}
