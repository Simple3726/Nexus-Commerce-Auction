package com.nexus.notification.chat.application.port.in;

import com.nexus.notification.chat.application.dto.request.SendMessageRequest;
import com.nexus.notification.chat.application.dto.response.ChatMessageResponse;
import com.nexus.notification.chat.application.dto.response.MessageCursorPageResponse;
import com.nexus.notification.chat.application.dto.response.UploadedAttachmentResponse;
import java.util.List;
import java.util.UUID;

/**
 * Inbound application use-case port for Phase E Chat Message History, Send Message,
 * and Private Attachment Upload/Download.
 */
public interface ChatMessageUseCase {

    MessageCursorPageResponse getMessageHistory(
            UUID callerId,
            UUID conversationId,
            String beforeCursor,
            int size
    );

    SendMessageResult sendMessage(
            UUID callerId,
            UUID conversationId,
            SendMessageRequest request
    );

    List<UploadedAttachmentResponse> uploadAttachments(
            UUID callerId,
            UUID conversationId,
            List<AttachmentUploadInput> files
    );

    DownloadedAttachment downloadAttachment(
            UUID callerId,
            UUID conversationId,
            UUID attachmentId
    );

    record SendMessageResult(ChatMessageResponse message, boolean created) {
    }

    record AttachmentUploadInput(String originalFilename, String contentType, byte[] bytes) {
    }

    record DownloadedAttachment(
            byte[] bytes,
            String contentType,
            String fileName,
            long fileSizeBytes
    ) {
    }
}
