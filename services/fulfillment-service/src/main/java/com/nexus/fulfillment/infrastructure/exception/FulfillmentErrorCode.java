package com.nexus.fulfillment.infrastructure.exception;

import com.nexus.common.exception.ErrorCode;
import org.springframework.http.HttpStatus;

public enum FulfillmentErrorCode implements ErrorCode {
    INVALID_INTERNAL_TOKEN("FUL_INVALID_INTERNAL_TOKEN", HttpStatus.UNAUTHORIZED, "Invalid or missing internal token"),
    INVALID_EVENT_PAYLOAD("FUL_INVALID_EVENT_PAYLOAD", HttpStatus.BAD_REQUEST, "Invalid event payload");

    private final String code;
    private final HttpStatus status;
    private final String defaultMessage;

    FulfillmentErrorCode(String code, HttpStatus status, String defaultMessage) {
        this.code = code;
        this.status = status;
        this.defaultMessage = defaultMessage;
    }

    @Override
    public String code() {
        return code;
    }

    @Override
    public HttpStatus status() {
        return status;
    }

    @Override
    public String defaultMessage() {
        return defaultMessage;
    }
}

