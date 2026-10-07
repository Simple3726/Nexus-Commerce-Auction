package com.nexus.user.common.exception;

import com.nexus.common.exception.ErrorCode;
import org.springframework.http.HttpStatus;

public enum UserErrorCode implements ErrorCode {

    // TODO: define error codes

    ;

    @Override public String     code()           { return null; }
    @Override public HttpStatus status()         { return null; }
    @Override public String     defaultMessage() { return null; }
}
