package com.nexus.user.infrastructure.exception;

import com.nexus.common.exception.ErrorCode;
import org.springframework.http.HttpStatus;

/**
 * Error codes của user-service. Convention: USR_XXX
 */
public enum UserErrorCode implements ErrorCode {

    // TODO: define error codes
    ;

    @Override public String     code()           { return null; }
    @Override public HttpStatus status()         { return null; }
    @Override public String     defaultMessage() { return null; }
}
