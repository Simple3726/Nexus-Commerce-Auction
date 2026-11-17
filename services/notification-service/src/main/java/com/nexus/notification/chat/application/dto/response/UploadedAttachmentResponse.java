package com.nexus.notification.chat.application.dto.response;

/**
 * Response item returned by POST /api/v1/chat/conversations/{conversationId}/attachments
 * containing the server-signed HMAC staged attachment token bound to uploader & conversation.
 */
public record UploadedAttachmentResponse(
        String attachmentToken,
        String mediaId,
        String fileName,
        String contentType,
        long fileSizeBytes
) {
}
