package com.nexus.catalog.interfaces.rest.support;

import com.nexus.catalog.infrastructure.exception.CatalogErrorCode;
import com.nexus.common.api.ApiResponse;
import com.nexus.common.logging.TraceIdFilter;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.ConstraintViolationException;
import java.util.List;
import org.slf4j.MDC;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.MissingServletRequestParameterException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.method.annotation.HandlerMethodValidationException;
import org.springframework.web.multipart.MultipartException;
import org.springframework.web.multipart.support.MissingServletRequestPartException;

/**
 * Translates BE2-04 missing multipart parts and method-level parameter validation errors into
 * structured HTTP 4xx envelopes instead of HTTP 500.
 */
@RestControllerAdvice
@Order(Ordered.HIGHEST_PRECEDENCE + 1)
public class Be204ExceptionHandler {

    @ExceptionHandler(MissingServletRequestPartException.class)
    public ResponseEntity<ApiResponse<Void>> handleMissingPart(
            MissingServletRequestPartException ex,
            HttpServletRequest request
    ) {
        String uri = request != null ? request.getRequestURI() : "";
        if (uri != null && uri.startsWith("/api/v1/job-applications")) {
            return ResponseEntity.badRequest().body(ApiResponse.fail(
                    CatalogErrorCode.CV_FILE_REQUIRED.code(),
                    CatalogErrorCode.CV_FILE_REQUIRED.defaultMessage(),
                    null,
                    MDC.get(TraceIdFilter.MDC_KEY)));
        }
        return ResponseEntity.badRequest().body(ApiResponse.fail(
                "COMMON_VALIDATION",
                "Missing required multipart part: " + ex.getRequestPartName(),
                null,
                MDC.get(TraceIdFilter.MDC_KEY)));
    }

    @ExceptionHandler(MultipartException.class)
    public ResponseEntity<ApiResponse<Void>> handleMultipartError(
            MultipartException ex,
            HttpServletRequest request
    ) {
        String uri = request != null ? request.getRequestURI() : "";
        String code = (uri != null && uri.startsWith("/api/v1/job-applications"))
                ? CatalogErrorCode.CV_FILE_REQUIRED.code()
                : "COMMON_VALIDATION";
        return ResponseEntity.badRequest().body(ApiResponse.fail(
                code,
                "Invalid multipart upload request",
                null,
                MDC.get(TraceIdFilter.MDC_KEY)));
    }

    @ExceptionHandler(MissingServletRequestParameterException.class)
    public ResponseEntity<ApiResponse<Void>> handleMissingParam(MissingServletRequestParameterException ex) {
        return ResponseEntity.badRequest().body(ApiResponse.fail(
                "COMMON_VALIDATION",
                "Missing required query parameter: " + ex.getParameterName(),
                null,
                MDC.get(TraceIdFilter.MDC_KEY)));
    }

    @ExceptionHandler(ConstraintViolationException.class)
    public ResponseEntity<ApiResponse<Void>> handleConstraintViolation(ConstraintViolationException ex) {
        List<String> details = ex.getConstraintViolations().stream()
                .map(v -> v.getPropertyPath() + ": " + v.getMessage())
                .toList();
        return ResponseEntity.badRequest().body(ApiResponse.fail(
                "COMMON_VALIDATION",
                "Validation failed",
                details,
                MDC.get(TraceIdFilter.MDC_KEY)));
    }

    @ExceptionHandler(HandlerMethodValidationException.class)
    public ResponseEntity<ApiResponse<Void>> handleMethodValidation(HandlerMethodValidationException ex) {
        List<String> details = ex.getAllValidationResults().stream()
                .flatMap(r -> r.getResolvableErrors().stream()
                        .map(err -> r.getMethodParameter().getParameterName() + ": " + err.getDefaultMessage()))
                .toList();
        return ResponseEntity.badRequest().body(ApiResponse.fail(
                "COMMON_VALIDATION",
                "Validation failed",
                details,
                MDC.get(TraceIdFilter.MDC_KEY)));
    }
}
