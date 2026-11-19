package com.nexus.notification.chat.interfaces.rest;

import com.nexus.common.api.ApiResponse;
import com.nexus.common.logging.TraceIdFilter;
import com.nexus.notification.chat.domain.exception.ChatErrorCode;
import org.slf4j.MDC;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.multipart.MaxUploadSizeExceededException;
import org.springframework.web.multipart.support.MissingServletRequestPartException;

/**
 * Translates multipart upload boundary exceptions scoped to chat controllers into CHAT_INVALID_ATTACHMENT (400)
 * instead of falling through to generic 500 Internal Server Error.
 */
@Order(Ordered.HIGHEST_PRECEDENCE)
@RestControllerAdvice(assignableTypes = ChatMessageController.class)
public class ChatUploadExceptionHandler {

    @ExceptionHandler(MaxUploadSizeExceededException.class)
    public ResponseEntity<ApiResponse<Void>> handleMaxUploadSizeExceeded(MaxUploadSizeExceededException ex) {
        return ResponseEntity.status(ChatErrorCode.CHAT_INVALID_ATTACHMENT.status())
                .body(ApiResponse.fail(
                        ChatErrorCode.CHAT_INVALID_ATTACHMENT.code(),
                        "Kích thước tệp ảnh vượt quá giới hạn tối đa 10 MB",
                        null,
                        MDC.get(TraceIdFilter.MDC_KEY)
                ));
    }

    @ExceptionHandler(MissingServletRequestPartException.class)
    public ResponseEntity<ApiResponse<Void>> handleMissingPart(MissingServletRequestPartException ex) {
        return ResponseEntity.status(ChatErrorCode.CHAT_INVALID_ATTACHMENT.status())
                .body(ApiResponse.fail(
                        ChatErrorCode.CHAT_INVALID_ATTACHMENT.code(),
                        "Thiếu trường dữ liệu tệp ảnh tải lên: " + ex.getRequestPartName(),
                        null,
                        MDC.get(TraceIdFilter.MDC_KEY)
                ));
    }
}
