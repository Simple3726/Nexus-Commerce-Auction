package com.nexus.commerce.domain.exception;

import com.nexus.common.exception.ErrorCode;
import org.springframework.http.HttpStatus;

public enum CommerceErrorCode implements ErrorCode {
    CART_NOT_FOUND("COMMERCE_CART_NOT_FOUND", HttpStatus.NOT_FOUND, "Active cart not found"),
    CART_ITEM_NOT_FOUND("COMMERCE_CART_ITEM_NOT_FOUND", HttpStatus.NOT_FOUND, "Cart item not found"),
    FORBIDDEN_BUYER_ONLY("COMMERCE_FORBIDDEN_BUYER_ONLY", HttpStatus.FORBIDDEN, "Only buyers are authorized for cart operations"),
    PRODUCT_NOT_AVAILABLE("COMMERCE_PRODUCT_NOT_AVAILABLE", HttpStatus.BAD_REQUEST, "Product is not available for purchase"),
    VARIANT_NOT_FOUND("COMMERCE_VARIANT_NOT_FOUND", HttpStatus.NOT_FOUND, "Product variant not found or inactive"),
    VARIANT_NOT_MATCH_PRODUCT("COMMERCE_VARIANT_NOT_MATCH_PRODUCT", HttpStatus.BAD_REQUEST, "Variant does not belong to the requested product"),
    INVALID_QUANTITY("COMMERCE_INVALID_QUANTITY", HttpStatus.BAD_REQUEST, "Quantity must be greater than zero"),
    CATALOG_SERVICE_UNAVAILABLE("COMMERCE_CATALOG_UNAVAILABLE", HttpStatus.SERVICE_UNAVAILABLE, "Catalog service is temporarily unavailable"),
    INTERNAL_ERROR("COMMERCE_INTERNAL_ERROR", HttpStatus.INTERNAL_SERVER_ERROR, "An internal error occurred");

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
