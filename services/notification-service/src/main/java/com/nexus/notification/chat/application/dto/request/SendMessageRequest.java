package com.nexus.notification.chat.application.dto.request;

import com.nexus.notification.chat.application.dto.request.OpenConversationRequest.AttachedItemRequest;
import com.nexus.notification.chat.domain.model.ChatMessageType;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.List;

/**
 * Request contract for API 4: POST /api/v1/chat/conversations/{conversationId}/messages.
 * senderId and senderRole are strictly derived server-side from JWT + active participant record.
 */
public record SendMessageRequest(
        @NotNull(message = "messageType không được để trống")
        ChatMessageType messageType,
        @Size(max = 4000, message = "Nội dung tin nhắn không được vượt quá 4000 ký tự")
        String content,
        @Valid
        @Size(max = 6, message = "Mỗi tin nhắn chỉ được đính kèm tối đa 6 ảnh")
        List<AttachmentRefRequest> attachments,
        @Valid
        AttachedItemRequest attachedItem,
        @NotBlank(message = "clientMessageId không được để trống")
        @Size(max = 100, message = "clientMessageId tối đa 100 ký tự")
        String clientMessageId
) {
    public record AttachmentRefRequest(
            @NotBlank(message = "attachmentToken không được để trống")
            String attachmentToken
    ) {
    }
}
