package com.nexus.catalog.infrastructure.exception;

import com.nexus.common.exception.ErrorCode;
import org.springframework.http.HttpStatus;

/**
 * Error codes of catalog-service.
 */
public enum CatalogErrorCode implements ErrorCode {
    INVALID_REQUEST("INVALID_REQUEST", HttpStatus.BAD_REQUEST, "Invalid query parameters"),
    DISCOVERY_RULE_NOT_READY("DISCOVERY_RULE_NOT_READY", HttpStatus.SERVICE_UNAVAILABLE, "Discovery sorting rule is not ready"),
    CATALOG_DATA_INVALID("CATALOG_DATA_INVALID", HttpStatus.INTERNAL_SERVER_ERROR, "Catalog data integrity error"),
    CATALOG_UNAVAILABLE("CATALOG_UNAVAILABLE", HttpStatus.SERVICE_UNAVAILABLE, "Catalog service temporarily unavailable"),
    PRODUCT_NOT_FOUND("CAT_PRODUCT_NOT_FOUND", HttpStatus.NOT_FOUND, "Product not found"),
    CATEGORY_NOT_FOUND("CAT_CATEGORY_NOT_FOUND", HttpStatus.NOT_FOUND, "Category not found"),
    CATEGORY_INACTIVE("CAT_CATEGORY_INACTIVE", HttpStatus.BAD_REQUEST, "Category is not active"),
    UNAUTHORIZED_PRODUCT_ACCESS("CAT_UNAUTHORIZED_ACCESS", HttpStatus.FORBIDDEN, "You do not have permission to modify this product");

    private final String code;
    private final HttpStatus status;
    private final String defaultMessage;

    CatalogErrorCode(String code, HttpStatus status, String defaultMessage) {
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
