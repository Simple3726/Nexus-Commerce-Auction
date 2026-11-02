package com.nexus.commerce.infrastructure.exception;

import com.nexus.common.exception.ErrorCode;
import org.springframework.http.HttpStatus;

public enum CommerceErrorCode implements ErrorCode {

    COM_PROMOTION_NOT_FOUND(
            "COM_PROMOTION_NOT_FOUND",
            HttpStatus.NOT_FOUND,
            "Promotion campaign not found"
    ),

    COM_PROMOTION_CODE_EXISTS(
            "COM_PROMOTION_CODE_EXISTS",
            HttpStatus.CONFLICT,
            "Promotion code already exists"
    ),

    COM_INVALID_REQUEST(
            "COM_INVALID_REQUEST",
            HttpStatus.BAD_REQUEST,
            "Invalid request parameters"
    ),

    COM_DISPUTE_NOT_FOUND(
            "COM_DISPUTE_NOT_FOUND",
            HttpStatus.NOT_FOUND,
            "Dispute case not found"
    );

    private final String code;
    private final HttpStatus status;
    private final String defaultMessage;

    CommerceErrorCode(String code, HttpStatus status, String defaultMessage) {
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

