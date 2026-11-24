package com.nexus.common.api;

import com.nexus.common.exception.BusinessException;
import com.nexus.common.logging.TraceIdFilter;
import java.util.List;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.slf4j.MDC;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.web.HttpRequestMethodNotSupportedException;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;
import org.springframework.web.servlet.resource.NoResourceFoundException;

@RestControllerAdvice
public class GlobalExceptionHandler {
    private static final Logger log = LoggerFactory.getLogger(GlobalExceptionHandler.class);

    @ExceptionHandler(BusinessException.class)
    public ResponseEntity<ApiResponse<Void>> business(BusinessException ex) {
        var ec = ex.getErrorCode();
        return ResponseEntity.status(ec.status())
                .body(ApiResponse.fail(ec.code(), ex.getMessage(), ex.getDetails(), MDC.get(TraceIdFilter.MDC_KEY)));
    }

    @ExceptionHandler(MethodArgumentNotValidException.class)
    public ResponseEntity<ApiResponse<Void>> validation(MethodArgumentNotValidException ex) {
        List<String> details = ex.getBindingResult().getFieldErrors().stream()
                .map(f -> f.getField() + ": " + f.getDefaultMessage()).toList();
        return ResponseEntity.badRequest()
                .body(ApiResponse.fail("COMMON_VALIDATION", "Validation failed", details, MDC.get(TraceIdFilter.MDC_KEY)));
    }

    @ExceptionHandler(MethodArgumentTypeMismatchException.class)
    public ResponseEntity<ApiResponse<Void>> typeMismatch(MethodArgumentTypeMismatchException ex) {
        return ResponseEntity.badRequest()
                .body(ApiResponse.fail("COMMON_VALIDATION", "Invalid parameter: " + ex.getName(), null, MDC.get(TraceIdFilter.MDC_KEY)));
    }

    @ExceptionHandler(HttpMessageNotReadableException.class)
    public ResponseEntity<ApiResponse<Void>> messageNotReadable(HttpMessageNotReadableException ex) {
        log.warn("Malformed HTTP request body: {}", ex.getMessage());
        return ResponseEntity.badRequest()
                .body(ApiResponse.fail("COMMON_VALIDATION", "Malformed request body or invalid data format", null, MDC.get(TraceIdFilter.MDC_KEY)));
    }

    @ExceptionHandler(NoResourceFoundException.class)
    public ResponseEntity<ApiResponse<Void>> noResourceFound(NoResourceFoundException ex) {
        log.warn("Endpoint not found on this service: {} {}", ex.getHttpMethod(), ex.getResourcePath());
        return ResponseEntity.status(HttpStatus.NOT_FOUND)
                .body(ApiResponse.fail("COMMON_NOT_FOUND", "Endpoint not found: " + ex.getResourcePath(), null, MDC.get(TraceIdFilter.MDC_KEY)));
    }

    @ExceptionHandler(HttpRequestMethodNotSupportedException.class)
    public ResponseEntity<ApiResponse<Void>> methodNotSupported(HttpRequestMethodNotSupportedException ex) {
        return ResponseEntity.status(HttpStatus.METHOD_NOT_ALLOWED)
                .body(ApiResponse.fail("COMMON_METHOD_NOT_ALLOWED", ex.getMessage(), null, MDC.get(TraceIdFilter.MDC_KEY)));
    }

    @ExceptionHandler(AccessDeniedException.class)
    public ResponseEntity<ApiResponse<Void>> accessDenied(AccessDeniedException ex) {
        return ResponseEntity.status(HttpStatus.FORBIDDEN)
                .body(ApiResponse.fail("COMMON_FORBIDDEN", "Access denied", null, MDC.get(TraceIdFilter.MDC_KEY)));
    }

    @ExceptionHandler(Exception.class)
    public ResponseEntity<ApiResponse<Void>> unexpected(Exception ex) {
        if (isClientAbort(ex)) {
            log.debug("Client closed or aborted HTTP connection prematurely: {}", ex.getMessage());
            return null;
        }
        log.error("Unexpected error", ex);
        return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                .body(ApiResponse.fail("COMMON_INTERNAL", "Internal server error", null, MDC.get(TraceIdFilter.MDC_KEY)));
    }

    boolean isClientAbort(Throwable ex) {
        Throwable curr = ex;
        while (curr != null) {
            String name = curr.getClass().getName();
            if (curr instanceof java.net.SocketException ||
                name.equals("org.apache.catalina.connector.ClientAbortException") ||
                name.equals("org.springframework.web.context.request.async.AsyncRequestNotUsableException") ||
                name.endsWith("ClientAbortException") ||
                name.endsWith("AsyncRequestNotUsableException")) {
                return true;
            }
            curr = curr.getCause();
        }
        return false;
    }
}
