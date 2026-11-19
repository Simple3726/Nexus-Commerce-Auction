package com.nexus.notification.chat.domain.model;

import com.nexus.common.exception.BusinessException;
import com.nexus.notification.chat.domain.exception.ChatErrorCode;
import java.util.UUID;

/**
 * Immutable server-verified snapshot value object representing an attached Product or Auction.
 */
public record AttachedItemSnapshot(
        ChatItemType itemType,
        UUID itemId,
        UUID variantId,
        String itemTitle,
        String snapshotJson
) {
    public AttachedItemSnapshot {
        if (itemType == null) {
            throw new BusinessException(ChatErrorCode.CHAT_INVALID_DOMAIN_STATE, "itemType không được để trống");
        }
        if (itemId == null) {
            throw new BusinessException(ChatErrorCode.CHAT_INVALID_DOMAIN_STATE, "itemId không được để trống");
        }
        if (itemTitle == null || itemTitle.isBlank()) {
            throw new BusinessException(ChatErrorCode.CHAT_INVALID_DOMAIN_STATE, "itemTitle không được để trống");
        }
        if (itemTitle.trim().length() > 255) {
            throw new BusinessException(ChatErrorCode.CHAT_INVALID_DOMAIN_STATE, "itemTitle vượt quá 255 ký tự");
        }
        if (snapshotJson == null || snapshotJson.isBlank()) {
            throw new BusinessException(ChatErrorCode.CHAT_INVALID_DOMAIN_STATE, "snapshotJson không được để trống");
        }
        itemTitle = itemTitle.trim();
    }
}
