package com.nexus.fulfillment.infrastructure.exception;

import com.nexus.common.exception.ErrorCode;
import org.springframework.http.HttpStatus;

public enum FulfillmentErrorCode implements ErrorCode {
    INVALID_INTERNAL_TOKEN("FUL_INVALID_INTERNAL_TOKEN", HttpStatus.UNAUTHORIZED, "Invalid or missing internal token"),
    INVALID_EVENT_PAYLOAD("FUL_INVALID_EVENT_PAYLOAD", HttpStatus.BAD_REQUEST, "Invalid event payload"),
    GHN_API_ERROR("FUL_GHN_API_ERROR", HttpStatus.BAD_GATEWAY, "GHN API returned an error"),
    GHN_UNAVAILABLE("FUL_GHN_UNAVAILABLE", HttpStatus.SERVICE_UNAVAILABLE, "GHN is temporarily unavailable"),
    INVALID_SHIPPING_ADDRESS("FUL_INVALID_SHIPPING_ADDRESS", HttpStatus.BAD_REQUEST, "Shipping address must include province and ward (2-level)"),
    SHIPMENT_NOT_FOUND("FUL_SHIPMENT_NOT_FOUND", HttpStatus.NOT_FOUND, "Shipment not found"),
    SHIPMENT_NOT_CANCELLABLE("FUL_SHIPMENT_NOT_CANCELLABLE", HttpStatus.CONFLICT, "Shipment can no longer be cancelled"),
    WEBHOOK_UNAUTHORIZED("FUL_WEBHOOK_UNAUTHORIZED", HttpStatus.UNAUTHORIZED, "Invalid webhook token"),
    CARRIER_NOT_CONFIGURED("FUL_CARRIER_NOT_CONFIGURED", HttpStatus.INTERNAL_SERVER_ERROR, "Carrier / warehouse seed data is missing"),
    INSUFFICIENT_STOCK("FUL_INSUFFICIENT_STOCK", HttpStatus.CONFLICT, "One or more items in your order are out of stock"),
    RESERVATION_NOT_FOUND("FUL_RESERVATION_NOT_FOUND", HttpStatus.NOT_FOUND, "Inventory reservation not found"),
    UNAUTHORIZED("FUL_UNAUTHORIZED", HttpStatus.UNAUTHORIZED, "Authentication required for seller inventory operations"),
    FORBIDDEN("FUL_FORBIDDEN", HttpStatus.FORBIDDEN, "Access denied to inventory resources"),
    SKU_NOT_FOUND("FUL_SKU_NOT_FOUND", HttpStatus.NOT_FOUND, "Product SKU not found in inventory");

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

