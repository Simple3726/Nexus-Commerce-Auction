package com.nexus.commerce.domain.exception;

import com.nexus.common.exception.ErrorCode;
import org.springframework.http.HttpStatus;

/**
 * Business error codes for commerce-service (Cart, Order, Payment, Dispute, Promotion & Real Estate).
 */
public enum CommerceErrorCode implements ErrorCode {

    // Cart Management
    CART_NOT_FOUND("COMMERCE_CART_NOT_FOUND", HttpStatus.NOT_FOUND, "Active cart not found"),
    CART_ITEM_NOT_FOUND("COMMERCE_CART_ITEM_NOT_FOUND", HttpStatus.NOT_FOUND, "Cart item not found"),
    FORBIDDEN_BUYER_ONLY("COMMERCE_FORBIDDEN_BUYER_ONLY", HttpStatus.FORBIDDEN, "Only buyers are authorized for cart operations"),
    PRODUCT_NOT_AVAILABLE("COMMERCE_PRODUCT_NOT_AVAILABLE", HttpStatus.BAD_REQUEST, "Product is not available for purchase"),
    VARIANT_NOT_FOUND("COMMERCE_VARIANT_NOT_FOUND", HttpStatus.NOT_FOUND, "Product variant not found or inactive"),
    VARIANT_NOT_MATCH_PRODUCT("COMMERCE_VARIANT_NOT_MATCH_PRODUCT", HttpStatus.BAD_REQUEST, "Variant does not belong to the requested product"),
    INVALID_QUANTITY("COMMERCE_INVALID_QUANTITY", HttpStatus.BAD_REQUEST, "Quantity must be greater than zero"),
    CATALOG_SERVICE_UNAVAILABLE("COMMERCE_CATALOG_UNAVAILABLE", HttpStatus.SERVICE_UNAVAILABLE, "Catalog service is temporarily unavailable"),
    INTERNAL_ERROR("COMMERCE_INTERNAL_ERROR", HttpStatus.INTERNAL_SERVER_ERROR, "An internal error occurred"),

    // Dispute & Promotion Management
    COM_DISPUTE_NOT_FOUND(
            "COM_DISPUTE_NOT_FOUND",
            HttpStatus.NOT_FOUND,
            "Dispute case not found"
    ),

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

    // Order & Payment
    COMMERCE_ORDER_NOT_FOUND(
            "COMMERCE_ORDER_NOT_FOUND",
            HttpStatus.NOT_FOUND,
            "Order not found"
    ),

    COMMERCE_ORDER_FORBIDDEN(
            "COMMERCE_ORDER_FORBIDDEN",
            HttpStatus.FORBIDDEN,
            "You do not have permission to access or pay for this order"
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
    ),

    // Real Estate Buyer Operations
    RE_OFFER_NOT_FOUND(
            "COM_RE_OFFER_NOT_FOUND",
            HttpStatus.NOT_FOUND,
            "Real estate property offer not found"
    ),
    RE_DEPOSIT_NOT_FOUND(
            "COM_RE_DEPOSIT_NOT_FOUND",
            HttpStatus.NOT_FOUND,
            "Real estate deposit record not found"
    ),
    RE_TRANSACTION_NOT_FOUND(
            "COM_RE_TRANSACTION_NOT_FOUND",
            HttpStatus.NOT_FOUND,
            "Real estate transaction not found"
    ),
    RE_DOCUMENT_NOT_FOUND(
            "COM_RE_DOCUMENT_NOT_FOUND",
            HttpStatus.NOT_FOUND,
            "Real estate transaction document not found"
    ),
    RE_FORBIDDEN_ACCESS(
            "COM_RE_FORBIDDEN_ACCESS",
            HttpStatus.FORBIDDEN,
            "You do not have permission to access this real estate resource"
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
