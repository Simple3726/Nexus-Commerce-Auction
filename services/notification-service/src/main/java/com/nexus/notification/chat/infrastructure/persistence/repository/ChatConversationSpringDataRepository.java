package com.nexus.notification.chat.infrastructure.persistence.repository;

import com.nexus.notification.chat.infrastructure.persistence.entity.ChatConversationJpaEntity;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface ChatConversationSpringDataRepository extends JpaRepository<ChatConversationJpaEntity, UUID> {

    @Query(value = """
            SELECT *
            FROM notification_svc.chat_conversations
            WHERE conversation_id = :conversationId
            FOR UPDATE
            """, nativeQuery = true)
    Optional<ChatConversationJpaEntity> findByIdForUpdate(@Param("conversationId") UUID conversationId);

    Optional<ChatConversationJpaEntity> findByChannelTypeAndBuyerIdAndSellerId(
            String channelType,
            UUID buyerId,
            UUID sellerId
    );

    Optional<ChatConversationJpaEntity> findByChannelTypeAndDisputeCodeIgnoreCase(
            String channelType,
            String disputeCode
    );

    Optional<ChatConversationJpaEntity> findByChannelTypeAndDisputeId(
            String channelType,
            UUID disputeId
    );

    @Query(
            value = """
                    SELECT c.*
                    FROM notification_svc.chat_conversations c
                    INNER JOIN notification_svc.chat_conversation_participants me
                        ON me.conversation_id = c.conversation_id
                       AND me.user_id = :userId
                       AND me.is_active = TRUE
                    WHERE (:channelType = '' OR c.channel_type = :channelType)
                      AND (:role = '' OR me.participant_role = :role)
                      AND (
                          :keywordPattern = ''
                          OR COALESCE(c.dispute_code, '') ILIKE :keywordPattern ESCAPE '\\'
                          OR COALESCE(c.complaint_item_title, '') ILIKE :keywordPattern ESCAPE '\\'
                          OR EXISTS (
                              SELECT 1
                              FROM notification_svc.chat_conversation_participants p
                              WHERE p.conversation_id = c.conversation_id
                                AND p.is_active = TRUE
                                AND p.display_name ILIKE :keywordPattern ESCAPE '\\'
                          )
                          OR EXISTS (
                              SELECT 1
                              FROM notification_svc.chat_conversation_items ci
                              WHERE ci.conversation_id = c.conversation_id
                                AND ci.item_title ILIKE :keywordPattern ESCAPE '\\'
                          )
                      )
                    ORDER BY COALESCE(c.last_message_at, c.created_at) DESC, c.conversation_id DESC
                    """,
            countQuery = """
                    SELECT COUNT(*)
                    FROM notification_svc.chat_conversations c
                    INNER JOIN notification_svc.chat_conversation_participants me
                        ON me.conversation_id = c.conversation_id
                       AND me.user_id = :userId
                       AND me.is_active = TRUE
                    WHERE (:channelType = '' OR c.channel_type = :channelType)
                      AND (:role = '' OR me.participant_role = :role)
                      AND (
                          :keywordPattern = ''
                          OR COALESCE(c.dispute_code, '') ILIKE :keywordPattern ESCAPE '\\'
                          OR COALESCE(c.complaint_item_title, '') ILIKE :keywordPattern ESCAPE '\\'
                          OR EXISTS (
                              SELECT 1
                              FROM notification_svc.chat_conversation_participants p
                              WHERE p.conversation_id = c.conversation_id
                                AND p.is_active = TRUE
                                AND p.display_name ILIKE :keywordPattern ESCAPE '\\'
                          )
                          OR EXISTS (
                              SELECT 1
                              FROM notification_svc.chat_conversation_items ci
                              WHERE ci.conversation_id = c.conversation_id
                                AND ci.item_title ILIKE :keywordPattern ESCAPE '\\'
                          )
                      )
                    """,
            nativeQuery = true
    )
    Page<ChatConversationJpaEntity> findUserConversations(
            @Param("userId") UUID userId,
            @Param("channelType") String channelType,
            @Param("role") String role,
            @Param("keywordPattern") String keywordPattern,
            Pageable pageable
    );

    @Query(
            value = """
                    SELECT c.*
                    FROM notification_svc.chat_conversations c
                    INNER JOIN notification_svc.chat_conversation_participants me
                        ON me.conversation_id = c.conversation_id
                       AND me.user_id = :userId
                       AND me.is_active = TRUE
                       AND me.participant_role IN ('ADMIN', 'MODERATOR')
                    WHERE c.channel_type = 'COMPLAINT'
                    """,
            nativeQuery = true
    )
    List<ChatConversationJpaEntity> findActiveStaffComplaintConversations(@Param("userId") UUID userId);
}
