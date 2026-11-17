package com.nexus.notification.chat.application.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.nexus.common.exception.BusinessException;
import com.nexus.notification.chat.application.port.out.ItemSnapshotClientPort;
import com.nexus.notification.chat.application.port.out.ItemSnapshotClientPort.AuctionSnapshot;
import com.nexus.notification.chat.application.port.out.ItemSnapshotClientPort.ProductSnapshot;
import com.nexus.notification.chat.domain.exception.ChatErrorCode;
import com.nexus.notification.chat.domain.model.AttachedItemSnapshot;
import com.nexus.notification.chat.domain.model.ChatItemType;
import java.util.UUID;
import org.springframework.stereotype.Component;

/**
 * Shared server-verified Product/Auction snapshot resolver used across Conversation (Phase D)
 * and Send Message (Phase E). Never trusts client sellerId, price, or status.
 */
@Component
public class ChatAttachedItemResolver {

    private final ItemSnapshotClientPort itemSnapshotClient;
    private final ObjectMapper objectMapper;

    public ChatAttachedItemResolver(ItemSnapshotClientPort itemSnapshotClient, ObjectMapper objectMapper) {
        this.itemSnapshotClient = itemSnapshotClient;
        this.objectMapper = objectMapper;
    }

    public AttachedItemSnapshot resolveAndVerify(
            ChatItemType itemType,
            UUID itemId,
            UUID variantId,
            UUID expectedSellerId
    ) {
        if (itemType == null || itemId == null || expectedSellerId == null) {
            throw new BusinessException(ChatErrorCode.CHAT_INVALID_MESSAGE_PAYLOAD,
                    "Thiếu thông tin vật phẩm đính kèm");
        }
        if (itemType == ChatItemType.PRODUCT) {
            ProductSnapshot product = itemSnapshotClient.fetchProductSnapshot(itemId, variantId);
            if (!"ACTIVE".equalsIgnoreCase(product.productStatus())) {
                throw new BusinessException(ChatErrorCode.CHAT_ATTACHED_ITEM_NOT_FOUND);
            }
            if (variantId != null && product.variantStatus() != null
                    && !"ACTIVE".equalsIgnoreCase(product.variantStatus())) {
                throw new BusinessException(ChatErrorCode.CHAT_ATTACHED_ITEM_NOT_FOUND);
            }
            if (!expectedSellerId.equals(product.sellerId())) {
                throw new BusinessException(ChatErrorCode.CHAT_ATTACHED_ITEM_SELLER_MISMATCH);
            }
            return product.toAttachedItemSnapshot(objectMapper);
        }

        if (variantId != null) {
            throw new BusinessException(ChatErrorCode.CHAT_INVALID_MESSAGE_PAYLOAD,
                    "Vật phẩm AUCTION không hỗ trợ variantId");
        }
        AuctionSnapshot auction = itemSnapshotClient.fetchAuctionSnapshot(itemId);
        if ("DRAFT".equalsIgnoreCase(auction.status()) || "RESTRICTED".equalsIgnoreCase(auction.visibility())) {
            throw new BusinessException(ChatErrorCode.CHAT_ATTACHED_ITEM_NOT_FOUND);
        }
        if (!expectedSellerId.equals(auction.sellerId())) {
            throw new BusinessException(ChatErrorCode.CHAT_ATTACHED_ITEM_SELLER_MISMATCH);
        }
        return auction.toAttachedItemSnapshot(objectMapper);
    }
}
