package com.nexus.catalog.interfaces.rest;

import com.nexus.catalog.infrastructure.exception.CatalogErrorCode;
import com.nexus.common.api.ApiResponse;
import com.nexus.common.logging.TraceIdFilter;
import jakarta.servlet.http.HttpServletRequest;
import org.slf4j.MDC;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.multipart.MaxUploadSizeExceededException;

/**
 * Maps the servlet container's multipart size limit to the same 413 envelope as the service-level
 * check. Runs before the catch-all handler in nexus-common, which would otherwise answer 500.
 */
@RestControllerAdvice
@Order(Ordered.HIGHEST_PRECEDENCE)
public class MediaExceptionHandler {

    @ExceptionHandler(MaxUploadSizeExceededException.class)
    public ResponseEntity<ApiResponse<Void>> uploadTooLarge(
            MaxUploadSizeExceededException ex,
            HttpServletRequest request
    ) {
        String uri = request != null ? request.getRequestURI() : "";
        boolean isCvUpload = uri != null && uri.startsWith("/api/v1/job-applications");
        var code = isCvUpload ? CatalogErrorCode.CV_FILE_TOO_LARGE : CatalogErrorCode.MEDIA_FILE_TOO_LARGE;
        String message = isCvUpload
                ? "CV file exceeds the maximum allowed size of 10MB"
                : "Upload exceeds the size limit (10 MB per image, 50 MB per request)";
        return ResponseEntity.status(HttpStatus.PAYLOAD_TOO_LARGE).body(ApiResponse.fail(
                code.code(),
                message,
                null,
                MDC.get(TraceIdFilter.MDC_KEY)));
    }
}

