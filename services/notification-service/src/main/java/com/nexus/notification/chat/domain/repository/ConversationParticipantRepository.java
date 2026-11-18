package com.nexus.notification.chat.domain.repository;

import com.nexus.notification.chat.domain.model.ConversationParticipant;
import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

/**
 * Domain repository port for {@link ConversationParticipant}.
 */
public interface ConversationParticipantRepository {

    ConversationParticipant save(ConversationParticipant participant);

    List<ConversationParticipant> saveAll(Collection<ConversationParticipant> participants);

    Optional<ConversationParticipant> findByConversationIdAndUserId(UUID conversationId, UUID userId);

    List<ConversationParticipant> findByConversationId(UUID conversationId);

    List<ConversationParticipant> findByConversationIds(Collection<UUID> conversationIds);

    int deactivateStaffParticipantsByConversationIdsAndUserId(Collection<UUID> conversationIds, UUID userId, Instant now);

    int incrementUnreadCountForOtherActiveParticipants(UUID conversationId, UUID senderId, Instant now);

    Optional<ReadWatermarkUpdateResult> advanceReadWatermark(
            UUID conversationId,
            UUID userId,
            Instant candidateAt,
            UUID candidateMessageId,
            Instant now
    );

    record ReadWatermarkUpdateResult(
            ConversationParticipant participant,
            boolean advanced
    ) {
    }
}
