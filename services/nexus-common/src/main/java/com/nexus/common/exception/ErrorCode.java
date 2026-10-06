package com.nexus.common.exception;

import org.springframework.http.HttpStatus;

/** Mỗi service tự định nghĩa enum implements ErrorCode (vd: AuctionErrorCode: AUC_xxx). */
public interface ErrorCode {
    String code();
    HttpStatus status();
    String defaultMessage();
}
