package com.nexus.common.api;

import com.fasterxml.jackson.annotation.JsonInclude;
import java.time.Instant;

/** Envelope thống nhất cho mọi REST response của 6 service. */
@JsonInclude(JsonInclude.Include.NON_NULL)
public record ApiResponse<T>(boolean success, T data, ApiError error, String traceId, Instant timestamp) {

    public record ApiError(String code, String message, Object details) {}

    public static <T> ApiResponse<T> ok(T data, String traceId) {
        return new ApiResponse<>(true, data, null, traceId, Instant.now());
    }

    public static <T> ApiResponse<T> fail(String code, String message, Object details, String traceId) {
        return new ApiResponse<>(false, null, new ApiError(code, message, details), traceId, Instant.now());
    }
}
