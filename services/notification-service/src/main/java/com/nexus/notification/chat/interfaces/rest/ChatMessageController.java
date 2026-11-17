package com.nexus.notification.chat.interfaces.rest;

import com.nexus.common.api.ApiResponse;
import com.nexus.common.exception.BusinessException;
import com.nexus.common.logging.TraceIdFilter;
import com.nexus.common.security.CurrentUser;
import com.nexus.notification.chat.application.dto.request.SendMessageRequest;
import com.nexus.notification.chat.application.dto.response.ChatMessageResponse;
import com.nexus.notification.chat.application.dto.response.MessageCursorPageResponse;
import com.nexus.notification.chat.application.dto.response.UploadedAttachmentResponse;
import com.nexus.notification.chat.application.port.in.ChatMessageUseCase;
import com.nexus.notification.chat.application.port.in.ChatMessageUseCase.AttachmentUploadInput;
import com.nexus.notification.chat.application.port.in.ChatMessageUseCase.DownloadedAttachment;
import com.nexus.notification.chat.application.port.in.ChatMessageUseCase.SendMessageResult;
import com.nexus.notification.chat.domain.exception.ChatErrorCode;
import com.nexus.notification.chat.domain.model.ChatMessage;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import java.io.IOException;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import org.slf4j.MDC;
import org.springframework.http.CacheControl;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

/**
 * REST Controller for Phase E Chat Message History (API 3), Send Message (API 4),
 * Private Attachment Upload, and Authenticated Private Attachment Download.
 */
@RestController
@RequestMapping("/api/v1/chat/conversations")
@Tag(name = "Chat Messages", description = "Keyset message history, idempotent send, and private attachments")
@SecurityRequirement(name = "bearerAuth")
public class ChatMessageController {

    private final ChatMessageUseCase messageUseCase;

    public ChatMessageController(ChatMessageUseCase messageUseCase) {
        this.messageUseCase = messageUseCase;
    }

    @GetMapping("/{conversationId}/messages")
    @Operation(summary = "Fetch message history with deterministic keyset pagination (before cursor, size)")
    public ResponseEntity<ApiResponse<MessageCursorPageResponse>> getMessageHistory(
            Authentication authentication,
            @PathVariable UUID conversationId,
            @RequestParam(required = false) String before,
            @RequestParam(defaultValue = "30") int size
    ) {
        UUID callerId = CurrentUser.id(authentication);
        MessageCursorPageResponse page = messageUseCase.getMessageHistory(callerId, conversationId, before, size);
        return ResponseEntity.ok(ApiResponse.ok(page, traceId()));
    }

    @PostMapping("/{conversationId}/messages")
    @Operation(summary = "Send a message (TEXT, IMAGE, ITEM_SHARE) with idempotency and transactional outbox")
    public ResponseEntity<ApiResponse<ChatMessageResponse>> sendMessage(
            Authentication authentication,
            @PathVariable UUID conversationId,
            @Valid @RequestBody SendMessageRequest request
    ) {
        UUID callerId = CurrentUser.id(authentication);
        SendMessageResult result = messageUseCase.sendMessage(callerId, conversationId, request);
        HttpStatus status = result.created() ? HttpStatus.CREATED : HttpStatus.OK;
        return ResponseEntity.status(status).body(ApiResponse.ok(result.message(), traceId()));
    }

    @PostMapping(value = "/{conversationId}/attachments", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @Operation(summary = "Upload up to 6 private chat images (JPEG, PNG, WEBP <= 10 MB) returning signed attachment tokens")
    public ResponseEntity<ApiResponse<List<UploadedAttachmentResponse>>> uploadAttachments(
            Authentication authentication,
            @PathVariable UUID conversationId,
            @RequestPart("files") List<MultipartFile> files
    ) {
        UUID callerId = CurrentUser.id(authentication);
        if (files == null || files.isEmpty() || files.size() > ChatMessage.MAX_ATTACHMENTS_PER_MESSAGE) {
            throw new BusinessException(ChatErrorCode.CHAT_INVALID_ATTACHMENT,
                    "Số lượng tệp ảnh tải lên phải từ 1 đến " + ChatMessage.MAX_ATTACHMENTS_PER_MESSAGE + " tệp");
        }
        List<AttachmentUploadInput> inputs = new ArrayList<>(files.size());
        for (MultipartFile file : files) {
            if (file == null) {
                throw new BusinessException(ChatErrorCode.CHAT_INVALID_ATTACHMENT, "Tệp ảnh không hợp lệ");
            }
            try {
                inputs.add(new AttachmentUploadInput(
                        file.getOriginalFilename(),
                        file.getContentType(),
                        file.getBytes()
                ));
            } catch (IOException ex) {
                throw new BusinessException(ChatErrorCode.CHAT_INVALID_ATTACHMENT, "Không thể đọc dữ liệu tệp ảnh");
            }
        }
        List<UploadedAttachmentResponse> uploaded = messageUseCase.uploadAttachments(callerId, conversationId, inputs);
        return ResponseEntity.status(HttpStatus.CREATED).body(ApiResponse.ok(uploaded, traceId()));
    }

    @GetMapping("/{conversationId}/attachments/{attachmentId}/download")
    @Operation(summary = "Download private chat attachment after verifying active participant / live COMPLAINT staff assignment")
    public ResponseEntity<byte[]> downloadAttachment(
            Authentication authentication,
            @PathVariable UUID conversationId,
            @PathVariable UUID attachmentId
    ) {
        UUID callerId = CurrentUser.id(authentication);
        DownloadedAttachment attachment = messageUseCase.downloadAttachment(callerId, conversationId, attachmentId);

        MediaType mediaType = MediaType.parseMediaType(attachment.contentType());
        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(mediaType);
        headers.setContentLength(attachment.bytes().length);
        headers.setCacheControl(CacheControl.noStore().mustRevalidate());
        headers.set("Pragma", "no-cache");
        headers.set("X-Content-Type-Options", "nosniff");
        headers.setContentDisposition(ContentDisposition.inline()
                .filename(attachment.fileName())
                .build());

        return ResponseEntity.ok().headers(headers).body(attachment.bytes());
    }

    private String traceId() {
        String traceId = MDC.get(TraceIdFilter.MDC_KEY);
        return traceId != null ? traceId : UUID.randomUUID().toString();
    }
}
