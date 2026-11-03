package com.nexus.commerce.domain.exception;

import com.nexus.common.exception.ErrorCode;
import org.springframework.http.HttpStatus;

/**
 * Mã lỗi nghiệp vụ cho phân hệ commerce-service & payment-service.
 * Convention: COMMERCE_XXX kết hợp với BusinessException để trả về ApiResponse chuẩn.
 */
public enum CommerceErrorCode implements ErrorCode {

    COMMERCE_ORDER_NOT_FOUND(
            "COMMERCE_ORDER_NOT_FOUND",
            HttpStatus.NOT_FOUND,
            "Order not found"
    ),

    COMMERCE_ORDER_ALREADY_PAID(
            "COMMERCE_ORDER_ALREADY_PAID",
            HttpStatus.BAD_REQUEST,
            "Order has already been paid"
    ),

    COMMERCE_ORDER_CANCELLED(
            "COMMERCE_ORDER_CANCELLED",
            HttpStatus.BAD_REQUEST,
            "Order has been cancelled"
    ),

    COMMERCE_ORDER_FORBIDDEN(
            "COMMERCE_ORDER_FORBIDDEN",
            HttpStatus.FORBIDDEN,
            "You do not have permission to access or pay for this order"
    ),

    COMMERCE_PAYMENT_NOT_FOUND(
            "COMMERCE_PAYMENT_NOT_FOUND",
            HttpStatus.NOT_FOUND,
            "Payment transaction not found"
    ),

    COMMERCE_PAYMENT_ALREADY_SUCCEEDED(
            "COMMERCE_PAYMENT_ALREADY_SUCCEEDED",
            HttpStatus.BAD_REQUEST,
            "Payment has already succeeded"
    ),

    COMMERCE_PAYMENT_MAX_ATTEMPTS_EXCEEDED(
            "COMMERCE_PAYMENT_MAX_ATTEMPTS_EXCEEDED",
            HttpStatus.BAD_REQUEST,
            "Maximum payment attempts exceeded for this order"
    ),

    COMMERCE_PAYMENT_EXPIRED(
            "COMMERCE_PAYMENT_EXPIRED",
            HttpStatus.BAD_REQUEST,
            "Payment session has expired. Please initiate a new payment."
    ),

    COMMERCE_PAYMENT_IDEMPOTENCY_CONFLICT(
            "COMMERCE_PAYMENT_IDEMPOTENCY_CONFLICT",
            HttpStatus.CONFLICT,
            "A payment request with this idempotency key is currently processing"
    ),

    COMMERCE_INVALID_CHECKSUM(
            "COMMERCE_INVALID_CHECKSUM",
            HttpStatus.BAD_REQUEST,
            "Invalid checksum signature from payment gateway"
    ),

    COMMERCE_INVALID_PAYMENT_AMOUNT(
            "COMMERCE_INVALID_PAYMENT_AMOUNT",
            HttpStatus.BAD_REQUEST,
            "Payment amount does not match order amount"
    ),

    COMMERCE_PAYMENT_PROVIDER_NOT_SUPPORTED(
            "COMMERCE_PAYMENT_PROVIDER_NOT_SUPPORTED",
            HttpStatus.BAD_REQUEST,
            "Payment provider is not supported"
    ),

    COMMERCE_REFUND_AMOUNT_EXCEEDED(
            "COMMERCE_REFUND_AMOUNT_EXCEEDED",
            HttpStatus.BAD_REQUEST,
            "Total refund amount exceeds original payment amount"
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
