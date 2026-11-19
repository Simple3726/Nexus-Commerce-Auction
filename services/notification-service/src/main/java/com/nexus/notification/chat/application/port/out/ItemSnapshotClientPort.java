package com.nexus.notification.chat.application.port.out;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.nexus.common.exception.BusinessException;
import com.nexus.notification.chat.domain.exception.ChatErrorCode;
import com.nexus.notification.chat.domain.model.AttachedItemSnapshot;
import com.nexus.notification.chat.domain.model.ChatItemType;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * Outbound port for server-verified Product/Variant (Catalog) and Auction snapshots.
 */
public interface ItemSnapshotClientPort {

    ProductSnapshot fetchProductSnapshot(UUID productId, UUID variantId);

    AuctionSnapshot fetchAuctionSnapshot(UUID auctionId);

    record VariantAttributeSnapshot(
            UUID attributeId,
            String value
    ) {
    }

    record ProductSnapshot(
            UUID productId,
            UUID variantId,
            UUID sellerId,
            String title,
            String imageUrl,
            BigDecimal price,
            String currency,
            String productStatus,
            String variantName,
            String variantSku,
            String variantStatus,
            List<VariantAttributeSnapshot> attributes
    ) {
        public ProductSnapshot {
            attributes = attributes != null ? List.copyOf(attributes) : List.of();
        }

        public AttachedItemSnapshot toAttachedItemSnapshot(ObjectMapper objectMapper) {
            Map<String, Object> payload = new LinkedHashMap<>();
            payload.put("itemType", ChatItemType.PRODUCT.name());
            payload.put("productId", productId);
            if (variantId != null) {
                payload.put("variantId", variantId);
            }
            payload.put("sellerId", sellerId);
            payload.put("title", title);
            if (imageUrl != null) {
                payload.put("imageUrl", imageUrl);
            }
            if (price != null) {
                payload.put("price", price);
            }
            if (currency != null) {
                payload.put("currency", currency);
            }
            payload.put("status", productStatus);
            if (variantName != null) {
                payload.put("variantName", variantName);
            }
            if (variantSku != null) {
                payload.put("variantSku", variantSku);
            }
            if (variantStatus != null) {
                payload.put("variantStatus", variantStatus);
            }
            if (!attributes.isEmpty()) {
                payload.put("attributes", attributes);
            }
            return new AttachedItemSnapshot(
                    ChatItemType.PRODUCT,
                    productId,
                    variantId,
                    title,
                    serializeSnapshot(objectMapper, payload)
            );
        }
    }

    record AuctionSnapshot(
            UUID auctionId,
            UUID productId,
            UUID skuId,
            UUID sellerId,
            String title,
            String imageUrl,
            BigDecimal currentPrice,
            BigDecimal startingPrice,
            BigDecimal buyNowPrice,
            String status,
            String visibility,
            Instant startTime,
            Instant endTime
    ) {
        public AttachedItemSnapshot toAttachedItemSnapshot(ObjectMapper objectMapper) {
            Map<String, Object> payload = new LinkedHashMap<>();
            payload.put("itemType", ChatItemType.AUCTION.name());
            payload.put("auctionId", auctionId);
            if (productId != null) {
                payload.put("productId", productId);
            }
            if (skuId != null) {
                payload.put("skuId", skuId);
            }
            payload.put("sellerId", sellerId);
            payload.put("title", title);
            if (imageUrl != null) {
                payload.put("imageUrl", imageUrl);
            }
            if (currentPrice != null) {
                payload.put("currentPrice", currentPrice);
            }
            if (startingPrice != null) {
                payload.put("startingPrice", startingPrice);
            }
            if (buyNowPrice != null) {
                payload.put("buyNowPrice", buyNowPrice);
            }
            payload.put("status", status);
            payload.put("visibility", visibility);
            if (startTime != null) {
                payload.put("startTime", startTime);
            }
            if (endTime != null) {
                payload.put("endTime", endTime);
            }
            return new AttachedItemSnapshot(
                    ChatItemType.AUCTION,
                    auctionId,
                    skuId,
                    title,
                    serializeSnapshot(objectMapper, payload)
            );
        }
    }

    private static String serializeSnapshot(ObjectMapper objectMapper, Map<String, Object> payload) {
        try {
            return objectMapper.writeValueAsString(payload);
        } catch (JsonProcessingException ex) {
            throw new BusinessException(ChatErrorCode.CHAT_INVALID_DOMAIN_STATE, "Không thể đóng gói snapshot vật phẩm");
        }
    }
}
