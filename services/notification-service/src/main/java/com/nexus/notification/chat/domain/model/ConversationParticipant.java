package com.nexus.notification.chat.domain.model;

import com.nexus.common.exception.BusinessException;
import com.nexus.notification.chat.domain.exception.ChatErrorCode;
import java.time.Instant;
import java.util.Objects;
import java.util.UUID;
import lombok.Getter;

/**
 * Domain entity representing an active or historical participant in a conversation.
 */
@Getter
public class ConversationParticipant {

    private final UUID id;
    private final UUID conversationId;
    private final UUID userId;
    private ChatParticipantRole participantRole;
    private String displayName;
    private String avatarUrl;
    private final Instant joinedAt;
    private Instant lastReadAt;
    private UUID lastReadMessageId;
    private int unreadCount;
    private boolean active;
    private final Instant createdAt;
    private Instant updatedAt;

    private ConversationParticipant(
            UUID id,
            UUID conversationId,
            UUID userId,
            ChatParticipantRole participantRole,
            String displayName,
            String avatarUrl,
            Instant joinedAt,
            Instant lastReadAt,
            UUID lastReadMessageId,
            int unreadCount,
            boolean active,
            Instant createdAt,
            Instant updatedAt
    ) {
        this.id = Objects.requireNonNull(id, "id must not be null");
        if (conversationId == null) {
            throw new BusinessException(ChatErrorCode.CHAT_INVALID_DOMAIN_STATE, "conversationId không được để trống");
        }
        if (userId == null) {
            throw new BusinessException(ChatErrorCode.CHAT_INVALID_DOMAIN_STATE, "userId không được để trống");
        }
        if (participantRole == null) {
            throw new BusinessException(ChatErrorCode.CHAT_PARTICIPANT_ROLE_INVALID);
        }
        if (unreadCount < 0) {
            throw new BusinessException(ChatErrorCode.CHAT_INVALID_DOMAIN_STATE, "unreadCount không thể âm");
        }
        this.conversationId = conversationId;
        this.userId = userId;
        this.participantRole = participantRole;
        this.displayName = normalizeDisplayName(displayName);
        this.avatarUrl = avatarUrl;
        Instant joinTs = joinedAt != null ? joinedAt : Instant.now();
        this.joinedAt = joinTs;
        this.lastReadAt = lastReadAt;
        this.lastReadMessageId = lastReadMessageId;
        this.unreadCount = unreadCount;
        this.active = active;
        this.createdAt = createdAt != null ? createdAt : joinTs;
        this.updatedAt = updatedAt != null ? updatedAt : this.createdAt;
    }

    public static ConversationParticipant create(
            UUID conversationId,
            UUID userId,
            ChatParticipantRole participantRole,
            String displayName,
            String avatarUrl,
            Instant now
    ) {
        Instant ts = now != null ? now : Instant.now();
        return new ConversationParticipant(
                UUID.randomUUID(),
                conversationId,
                userId,
                participantRole,
                displayName,
                avatarUrl,
                ts,
                null,
                null,
                0,
                true,
                ts,
                ts
        );
    }

    public static ConversationParticipant reconstitute(
            UUID id,
            UUID conversationId,
            UUID userId,
            ChatParticipantRole participantRole,
            String displayName,
            String avatarUrl,
            Instant joinedAt,
            Instant lastReadAt,
            UUID lastReadMessageId,
            int unreadCount,
            boolean active,
            Instant createdAt,
            Instant updatedAt
    ) {
        return new ConversationParticipant(
                id,
                conversationId,
                userId,
                participantRole,
                displayName,
                avatarUrl,
                joinedAt,
                lastReadAt,
                lastReadMessageId,
                unreadCount,
                active,
                createdAt,
                updatedAt
        );
    }

    /**
     * Validates that staff roles inside a conversation are only assigned to users holding system role ADMIN.
     */
    public static void validateSystemRoleCompatibility(ChatParticipantRole participantRole, String systemUserRole) {
        if (participantRole == null) {
            throw new BusinessException(ChatErrorCode.CHAT_PARTICIPANT_ROLE_INVALID);
        }
        if (participantRole.requiresSystemAdminRole() && !"ADMIN".equalsIgnoreCase(systemUserRole)) {
            throw new BusinessException(ChatErrorCode.CHAT_PARTICIPANT_ROLE_INVALID,
                    "Chỉ tài khoản có system role ADMIN mới có thể giữ vai trò " + participantRole + " trong hội thoại");
        }
    }

    /**
     * Decision D5: In COMPLAINT channels, assigned ADMIN/MODERATOR participants can read messages
     * sent prior to their joinedAt timestamp for dispute evidence review.
     */
    public boolean canViewComplaintHistoryBeforeJoin(ChatChannelType channelType) {
        return active && channelType == ChatChannelType.COMPLAINT && participantRole.isStaffParticipant();
    }

    public void incrementUnread(Instant now) {
        if (!active) {
            return;
        }
        this.unreadCount++;
        this.updatedAt = now != null ? now : Instant.now();
    }

    public boolean advanceReadWatermark(Instant watermarkTime, UUID watermarkMessageId, int remainingUnread, Instant now) {
        if (!active) {
            throw new BusinessException(ChatErrorCode.CHAT_FORBIDDEN);
        }
        if (watermarkTime == null) {
            throw new BusinessException(ChatErrorCode.CHAT_INVALID_DOMAIN_STATE, "watermarkTime không được để trống");
        }
        if (remainingUnread < 0) {
            throw new BusinessException(ChatErrorCode.CHAT_INVALID_DOMAIN_STATE, "unreadCount không thể âm");
        }
        boolean advanced = this.lastReadAt == null || watermarkTime.isAfter(this.lastReadAt);
        if (this.lastReadAt == null || !watermarkTime.isBefore(this.lastReadAt)) {
            this.lastReadAt = watermarkTime;
            if (watermarkMessageId != null) {
                this.lastReadMessageId = watermarkMessageId;
            }
        }
        this.unreadCount = remainingUnread;
        this.updatedAt = now != null ? now : Instant.now();
        return advanced;
    }

    public void deactivate(Instant now) {
        this.active = false;
        this.updatedAt = now != null ? now : Instant.now();
    }

    /**
     * Re-activates or role-syncs an authorized staff participant when reassigned in Commerce.
     */
    public void reactivateStaff(ChatParticipantRole targetRole, String displayName, String avatarUrl, Instant now) {
        if (targetRole == null || !targetRole.isStaffParticipant()) {
            throw new BusinessException(ChatErrorCode.CHAT_PARTICIPANT_ROLE_INVALID);
        }
        Instant ts = now != null ? now : Instant.now();
        this.participantRole = targetRole;
        if (displayName != null && !displayName.isBlank()) {
            this.displayName = normalizeDisplayName(displayName);
        }
        if (avatarUrl != null && !avatarUrl.isBlank()) {
            this.avatarUrl = avatarUrl;
        }
        this.active = true;
        this.unreadCount = 0;
        this.updatedAt = ts;
    }

    public void syncStaffRole(ChatParticipantRole targetRole, Instant now) {
        if (targetRole == null || !targetRole.isStaffParticipant()) {
            throw new BusinessException(ChatErrorCode.CHAT_PARTICIPANT_ROLE_INVALID);
        }
        if (this.participantRole != targetRole) {
            this.participantRole = targetRole;
            this.updatedAt = now != null ? now : Instant.now();
        }
    }

    private static String normalizeDisplayName(String displayName) {
        if (displayName == null || displayName.isBlank()) {
            return "Nexus User";
        }
        String trimmed = displayName.trim();
        return trimmed.length() <= 150 ? trimmed : trimmed.substring(0, 150);
    }
}
