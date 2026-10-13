package com.nexus.common.api;

import com.fasterxml.jackson.annotation.JsonInclude;
import java.time.Instant;

/** Envelope thống nhất cho mọi REST response của 6 service. */
@JsonInclude(JsonInclude.Include.NON_NULL)
public record ApiResponse<T>(
        boolean success,
        String message,
        T data,
        ApiError error,
        String traceId,
        Instant timestamp
) {

    public record ApiError(String code, String message, Object details) {}

    /** Backward-compatible constructor for 5-parameter calls without message. */
    public ApiResponse(boolean success, T data, ApiError error, String traceId, Instant timestamp) {
        this(success, null, data, error, traceId, timestamp);
    }

    public static <T> ApiResponse<T> ok(T data, String traceId) {
        return new ApiResponse<>(true, null, data, null, traceId, Instant.now());
    }

    public static <T> ApiResponse<T> ok(String message, T data, String traceId) {
        return new ApiResponse<>(true, message, data, null, traceId, Instant.now());
    }

    public static ApiResponse<Void> okMsg(String message, String traceId) {
        return new ApiResponse<>(true, message, null, null, traceId, Instant.now());
    }

    public static <T> ApiResponse<T> fail(String code, String message, Object details, String traceId) {
        return new ApiResponse<>(false, null, null, new ApiError(code, message, details), traceId, Instant.now());
    }
}
