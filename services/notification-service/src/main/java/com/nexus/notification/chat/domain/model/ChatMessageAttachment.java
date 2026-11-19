package com.nexus.notification.chat.domain.model;

import com.nexus.common.exception.BusinessException;
import com.nexus.notification.chat.domain.exception.ChatErrorCode;
import java.time.Instant;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import lombok.Getter;

/**
 * Domain entity representing an image attachment on a chat message.
 */
@Getter
public class ChatMessageAttachment {

    public static final long MAX_FILE_SIZE_BYTES = 10L * 1024L * 1024L;
    public static final Set<String> ALLOWED_CONTENT_TYPES = Set.of("image/jpeg", "image/png", "image/webp");

    private final UUID attachmentId;
    private final UUID messageId;
    private final UUID conversationId;
    private final String mediaId;
    private final String fileName;
    private final String fileUrl;
    private final String contentType;
    private final long fileSizeBytes;
    private final int sortOrder;
    private final Instant createdAt;

    private ChatMessageAttachment(
            UUID attachmentId,
            UUID messageId,
            UUID conversationId,
            String mediaId,
            String fileName,
            String fileUrl,
            String contentType,
            long fileSizeBytes,
            int sortOrder,
            Instant createdAt
    ) {
        this.attachmentId = Objects.requireNonNull(attachmentId, "attachmentId must not be null");
        if (messageId == null || conversationId == null) {
            throw new BusinessException(ChatErrorCode.CHAT_INVALID_ATTACHMENT, "messageId và conversationId không được để trống");
        }
        if (fileName == null || fileName.isBlank() || fileName.trim().length() > 255) {
            throw new BusinessException(ChatErrorCode.CHAT_INVALID_ATTACHMENT, "Tên tệp không hợp lệ");
        }
        if (fileUrl == null || fileUrl.isBlank()) {
            throw new BusinessException(ChatErrorCode.CHAT_INVALID_ATTACHMENT, "URL tệp đính kèm không được để trống");
        }
        String normalizedContentType = contentType != null ? contentType.trim().toLowerCase() : "";
        if (!ALLOWED_CONTENT_TYPES.contains(normalizedContentType)) {
            throw new BusinessException(ChatErrorCode.CHAT_INVALID_ATTACHMENT,
                    "Chỉ hỗ trợ định dạng ảnh JPEG, PNG hoặc WEBP");
        }
        if (fileSizeBytes <= 0 || fileSizeBytes > MAX_FILE_SIZE_BYTES) {
            throw new BusinessException(ChatErrorCode.CHAT_INVALID_ATTACHMENT,
                    "Kích thước tệp đính kèm phải từ 1 byte đến 10 MB");
        }
        if (sortOrder < 0) {
            throw new BusinessException(ChatErrorCode.CHAT_INVALID_ATTACHMENT, "sortOrder không thể âm");
        }

        this.messageId = messageId;
        this.conversationId = conversationId;
        this.mediaId = mediaId != null && !mediaId.isBlank() ? mediaId.trim() : null;
        this.fileName = fileName.trim();
        this.fileUrl = fileUrl.trim();
        this.contentType = normalizedContentType;
        this.fileSizeBytes = fileSizeBytes;
        this.sortOrder = sortOrder;
        this.createdAt = createdAt != null ? createdAt : Instant.now();
    }

    public static ChatMessageAttachment create(
            UUID messageId,
            UUID conversationId,
            String mediaId,
            String fileName,
            String fileUrl,
            String contentType,
            long fileSizeBytes,
            int sortOrder,
            Instant now
    ) {
        return new ChatMessageAttachment(
                UUID.randomUUID(),
                messageId,
                conversationId,
                mediaId,
                fileName,
                fileUrl,
                contentType,
                fileSizeBytes,
                sortOrder,
                now
        );
    }

    public static ChatMessageAttachment reconstitute(
            UUID attachmentId,
            UUID messageId,
            UUID conversationId,
            String mediaId,
            String fileName,
            String fileUrl,
            String contentType,
            long fileSizeBytes,
            int sortOrder,
            Instant createdAt
    ) {
        return new ChatMessageAttachment(
                attachmentId,
                messageId,
                conversationId,
                mediaId,
                fileName,
                fileUrl,
                contentType,
                fileSizeBytes,
                sortOrder,
                createdAt
        );
    }
}
