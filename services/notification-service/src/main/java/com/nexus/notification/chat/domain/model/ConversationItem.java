package com.nexus.notification.chat.domain.model;

import com.nexus.common.exception.BusinessException;
import com.nexus.notification.chat.domain.exception.ChatErrorCode;
import java.time.Instant;
import java.util.Objects;
import java.util.UUID;
import lombok.Getter;

/**
 * Domain entity tracking distinct Product/Auction items shared in a conversation.
 * Normalizes nullable variantId to ZERO_VARIANT_ID for PostgreSQL ON CONFLICT uniqueness.
 */
@Getter
public class ConversationItem {

    public static final UUID ZERO_VARIANT_ID = UUID.fromString("00000000-0000-0000-0000-000000000000");

    private final UUID id;
    private final UUID conversationId;
    private final ChatItemType itemType;
    private final UUID itemId;
    private final UUID variantId;
    private final UUID normalizedVariantId;
    private String itemTitle;
    private String itemSnapshotJson;
    private final Instant firstSharedAt;
    private Instant lastSharedAt;
    private final UUID firstSharedBy;
    private UUID lastSharedBy;
    private int shareCount;

    private ConversationItem(
            UUID id,
            UUID conversationId,
            ChatItemType itemType,
            UUID itemId,
            UUID variantId,
            String itemTitle,
            String itemSnapshotJson,
            Instant firstSharedAt,
            Instant lastSharedAt,
            UUID firstSharedBy,
            UUID lastSharedBy,
            int shareCount
    ) {
        this.id = Objects.requireNonNull(id, "id must not be null");
        if (conversationId == null || itemType == null || itemId == null) {
            throw new BusinessException(ChatErrorCode.CHAT_INVALID_DOMAIN_STATE, "Định danh vật phẩm chia sẻ không hợp lệ");
        }
        if (itemTitle == null || itemTitle.isBlank()) {
            throw new BusinessException(ChatErrorCode.CHAT_INVALID_DOMAIN_STATE, "itemTitle không được để trống");
        }
        if (itemSnapshotJson == null || itemSnapshotJson.isBlank()) {
            throw new BusinessException(ChatErrorCode.CHAT_INVALID_DOMAIN_STATE, "itemSnapshotJson không được để trống");
        }
        if (firstSharedBy == null || lastSharedBy == null) {
            throw new BusinessException(ChatErrorCode.CHAT_INVALID_DOMAIN_STATE, "Người chia sẻ vật phẩm không được để trống");
        }
        if (shareCount < 1) {
            throw new BusinessException(ChatErrorCode.CHAT_INVALID_DOMAIN_STATE, "shareCount phải >= 1");
        }
        Instant first = firstSharedAt != null ? firstSharedAt : Instant.now();
        Instant last = lastSharedAt != null ? lastSharedAt : first;
        if (last.isBefore(first)) {
            throw new BusinessException(ChatErrorCode.CHAT_INVALID_DOMAIN_STATE, "lastSharedAt không thể nhỏ hơn firstSharedAt");
        }

        this.conversationId = conversationId;
        this.itemType = itemType;
        this.itemId = itemId;
        this.variantId = variantId;
        this.normalizedVariantId = normalizeVariantId(variantId);
        String trimmedTitle = itemTitle.trim();
        this.itemTitle = trimmedTitle.length() <= 255 ? trimmedTitle : trimmedTitle.substring(0, 255);
        this.itemSnapshotJson = itemSnapshotJson;
        this.firstSharedAt = first;
        this.lastSharedAt = last;
        this.firstSharedBy = firstSharedBy;
        this.lastSharedBy = lastSharedBy;
        this.shareCount = shareCount;
    }

    public static UUID normalizeVariantId(UUID variantId) {
        return variantId != null ? variantId : ZERO_VARIANT_ID;
    }

    public static ConversationItem create(
            UUID conversationId,
            AttachedItemSnapshot snapshot,
            UUID sharedBy,
            Instant sharedAt
    ) {
        if (snapshot == null) {
            throw new BusinessException(ChatErrorCode.CHAT_INVALID_DOMAIN_STATE, "snapshot không được để trống");
        }
        Instant ts = sharedAt != null ? sharedAt : Instant.now();
        return new ConversationItem(
                UUID.randomUUID(),
                conversationId,
                snapshot.itemType(),
                snapshot.itemId(),
                snapshot.variantId(),
                snapshot.itemTitle(),
                snapshot.snapshotJson(),
                ts,
                ts,
                sharedBy,
                sharedBy,
                1
        );
    }

    public static ConversationItem reconstitute(
            UUID id,
            UUID conversationId,
            ChatItemType itemType,
            UUID itemId,
            UUID variantId,
            String itemTitle,
            String itemSnapshotJson,
            Instant firstSharedAt,
            Instant lastSharedAt,
            UUID firstSharedBy,
            UUID lastSharedBy,
            int shareCount
    ) {
        return new ConversationItem(
                id,
                conversationId,
                itemType,
                itemId,
                variantId,
                itemTitle,
                itemSnapshotJson,
                firstSharedAt,
                lastSharedAt,
                firstSharedBy,
                lastSharedBy,
                shareCount
        );
    }

    public void recordReshare(AttachedItemSnapshot snapshot, UUID sharedBy, Instant sharedAt) {
        if (snapshot == null || sharedBy == null) {
            throw new BusinessException(ChatErrorCode.CHAT_INVALID_DOMAIN_STATE, "snapshot và sharedBy không được để trống");
        }
        if (!this.itemType.equals(snapshot.itemType())
                || !this.itemId.equals(snapshot.itemId())
                || !this.normalizedVariantId.equals(normalizeVariantId(snapshot.variantId()))) {
            throw new BusinessException(ChatErrorCode.CHAT_INVALID_DOMAIN_STATE, "Vật phẩm chia sẻ lại không khớp khóa định danh");
        }
        Instant ts = sharedAt != null ? sharedAt : Instant.now();
        if (ts.isAfter(this.lastSharedAt)) {
            this.lastSharedAt = ts;
        }
        String trimmedTitle = snapshot.itemTitle().trim();
        this.itemTitle = trimmedTitle.length() <= 255 ? trimmedTitle : trimmedTitle.substring(0, 255);
        this.itemSnapshotJson = snapshot.snapshotJson();
        this.lastSharedBy = sharedBy;
        this.shareCount++;
    }
}
