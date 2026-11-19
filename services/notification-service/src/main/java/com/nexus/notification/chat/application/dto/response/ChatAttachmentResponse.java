package com.nexus.notification.chat.application.dto.response;

import java.util.UUID;

public record ChatAttachmentResponse(
        UUID attachmentId,
        String fileName,
        String fileUrl,
        String contentType,
        long fileSizeBytes,
        int sortOrder
) {
}
