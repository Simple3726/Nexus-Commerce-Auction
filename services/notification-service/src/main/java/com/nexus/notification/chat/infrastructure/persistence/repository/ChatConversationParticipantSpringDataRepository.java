package com.nexus.notification.chat.infrastructure.persistence.repository;

import com.nexus.notification.chat.infrastructure.persistence.entity.ChatConversationParticipantJpaEntity;
import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface ChatConversationParticipantSpringDataRepository
        extends JpaRepository<ChatConversationParticipantJpaEntity, UUID> {

    Optional<ChatConversationParticipantJpaEntity> findByConversationIdAndUserId(UUID conversationId, UUID userId);

    List<ChatConversationParticipantJpaEntity> findByConversationIdOrderByJoinedAtAsc(UUID conversationId);

    List<ChatConversationParticipantJpaEntity> findByConversationIdInOrderByJoinedAtAsc(Collection<UUID> conversationIds);

    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("""
            UPDATE ChatConversationParticipantJpaEntity p
            SET p.isActive = FALSE,
                p.updatedAt = :now
            WHERE p.conversationId IN :conversationIds
              AND p.userId = :userId
              AND p.participantRole IN ('ADMIN', 'MODERATOR')
              AND p.isActive = TRUE
            """)
    int deactivateStaffParticipants(
            @Param("conversationIds") Collection<UUID> conversationIds,
            @Param("userId") UUID userId,
            @Param("now") Instant now
    );

    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query(value = """
            UPDATE notification_svc.chat_conversation_participants
            SET unread_count = unread_count + 1,
                updated_at = :now
            WHERE conversation_id = :conversationId
              AND user_id <> :senderId
              AND is_active = TRUE
            """, nativeQuery = true)
    int incrementUnreadCountForOtherActiveParticipants(
            @Param("conversationId") UUID conversationId,
            @Param("senderId") UUID senderId,
            @Param("now") Instant now
    );

    @Query("""
            SELECT p.isActive AS active,
                   p.lastReadAt AS lastReadAt,
                   p.lastReadMessageId AS lastReadMessageId
            FROM ChatConversationParticipantJpaEntity p
            WHERE p.conversationId = :conversationId
              AND p.userId = :userId
            """)
    Optional<ParticipantWatermarkView> findWatermarkView(
            @Param("conversationId") UUID conversationId,
            @Param("userId") UUID userId
    );

    @Query(value = """
            WITH current_state AS (
                SELECT
                    p.id,
                    p.conversation_id,
                    p.user_id,
                    p.joined_at,
                    p.last_read_at,
                    p.last_read_message_id,
                    (
                        p.last_read_at IS NULL
                        OR (CAST(:candidateAt AS timestamptz), :candidateMessageId) >
                           (p.last_read_at, COALESCE(p.last_read_message_id, '00000000-0000-0000-0000-000000000000'::uuid))
                    ) AS should_advance
                FROM notification_svc.chat_conversation_participants p
                WHERE p.conversation_id = :conversationId
                  AND p.user_id = :userId
                  AND p.is_active = TRUE
            ),
            effective AS (
                SELECT
                    cs.id,
                    CASE WHEN cs.should_advance THEN CAST(:candidateAt AS timestamptz) ELSE cs.last_read_at END AS eff_read_at,
                    CASE WHEN cs.should_advance THEN :candidateMessageId ELSE cs.last_read_message_id END AS eff_read_msg_id,
                    cs.joined_at,
                    cs.conversation_id,
                    cs.user_id
                FROM current_state cs
            )
            UPDATE notification_svc.chat_conversation_participants p
            SET last_read_at = e.eff_read_at,
                last_read_message_id = e.eff_read_msg_id,
                unread_count = COALESCE((
                    SELECT COUNT(*)::int
                    FROM notification_svc.chat_messages m
                    WHERE m.conversation_id = e.conversation_id
                      AND m.sender_id <> e.user_id
                      AND m.is_deleted = FALSE
                      AND m.created_at >= e.joined_at
                      AND (m.created_at, m.message_id) >
                          (e.eff_read_at, COALESCE(e.eff_read_msg_id, '00000000-0000-0000-0000-000000000000'::uuid))
                ), 0),
                updated_at = CAST(:now AS timestamptz)
            FROM effective e
            WHERE p.id = e.id
            RETURNING p.*
            """, nativeQuery = true)
    Optional<ChatConversationParticipantJpaEntity> advanceReadWatermarkAndRecount(
            @Param("conversationId") UUID conversationId,
            @Param("userId") UUID userId,
            @Param("candidateAt") Instant candidateAt,
            @Param("candidateMessageId") UUID candidateMessageId,
            @Param("now") Instant now
    );

    interface ParticipantWatermarkView {
        Boolean getActive();

        Instant getLastReadAt();

        UUID getLastReadMessageId();
    }
}
