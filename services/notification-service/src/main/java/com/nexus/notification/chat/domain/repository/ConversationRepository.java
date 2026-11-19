package com.nexus.notification.chat.domain.repository;

import com.nexus.notification.chat.domain.model.ChatChannelType;
import com.nexus.notification.chat.domain.model.ChatParticipantRole;
import com.nexus.notification.chat.domain.model.Conversation;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

/**
 * Domain repository port for {@link Conversation}.
 */
public interface ConversationRepository {

    Conversation save(Conversation conversation);

    Optional<Conversation> findById(UUID conversationId);

    Optional<Conversation> findByIdForUpdate(UUID conversationId);

    Optional<Conversation> findDirectConversation(ChatChannelType channelType, UUID buyerId, UUID sellerId);

    Optional<Conversation> findComplaintByDisputeCode(String disputeCode);

    Optional<Conversation> findComplaintByDisputeIdOrCode(UUID disputeId, String disputeCode);

    List<Conversation> findActiveStaffComplaintConversations(UUID userId);

    ConversationPageResult findUserConversations(
            UUID userId,
            ChatChannelType channelType,
            ChatParticipantRole role,
            String keyword,
            int page,
            int size
    );

    record ConversationPageResult(
            List<Conversation> items,
            int page,
            int size,
            long totalElements,
            int totalPages,
            boolean hasNext
    ) {
    }
}
