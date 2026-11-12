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
    CATEGORY_HIERARCHY_INVALID("CAT_CATEGORY_HIERARCHY_INVALID", HttpStatus.BAD_REQUEST, "Category hierarchy is invalid"),
    CATEGORY_SCOPE_UNCLASSIFIED("CAT_CATEGORY_SCOPE_UNCLASSIFIED", HttpStatus.CONFLICT, "Category scope has not been classified"),
    STORE_CATEGORY_OWNER_MISMATCH("CAT_STORE_CATEGORY_OWNER_MISMATCH", HttpStatus.FORBIDDEN, "Product seller does not own the store category"),
    PRODUCT_CATEGORY_MEMBERSHIP_CONFLICT("CAT_PRODUCT_CATEGORY_MEMBERSHIP_CONFLICT", HttpStatus.CONFLICT, "Product category membership conflict"),
    PRODUCT_HIDE_CONFLICT("CAT_PRODUCT_HIDE_CONFLICT", HttpStatus.CONFLICT,
            "Product Hide state does not allow this transition"),
    TARGET_SELLER_NOT_FOUND("CAT_TARGET_SELLER_NOT_FOUND", HttpStatus.NOT_FOUND, "Target seller not found"),
    STORE_NOT_FOUND("CAT_STORE_NOT_FOUND", HttpStatus.NOT_FOUND, "Store not found for seller"),
    TARGET_SELLER_INVALID("CAT_TARGET_SELLER_INVALID", HttpStatus.BAD_REQUEST, "Target user is not an active seller"),
    SELLER_VERIFICATION_UNAVAILABLE("CAT_SELLER_VERIFICATION_UNAVAILABLE", HttpStatus.SERVICE_UNAVAILABLE, "Seller verification is temporarily unavailable"),
    CATEGORY_MAPPING_NOT_FOUND("CAT_CATEGORY_MAPPING_NOT_FOUND", HttpStatus.NOT_FOUND, "Store category mapping not found"),
    CATEGORY_MAPPING_REVIEW_CONFLICT("CAT_CATEGORY_MAPPING_REVIEW_CONFLICT", HttpStatus.CONFLICT,
            "Store category mapping has already been reviewed"),
    CATEGORY_DELETE_CONFLICT("CAT_CATEGORY_DELETE_CONFLICT", HttpStatus.CONFLICT,
            "Category cannot be deleted because it still has active references or associations"),
    UNAUTHENTICATED_CATEGORY_ACCESS("CAT_CATEGORY_UNAUTHENTICATED", HttpStatus.UNAUTHORIZED,
            "A valid JWT is required to manage categories"),
    UNAUTHORIZED_CATEGORY_ACCESS("CAT_CATEGORY_UNAUTHORIZED", HttpStatus.FORBIDDEN,
            "You do not have permission to manage this category"),
    UNAUTHENTICATED_PRODUCT_ACCESS("CAT_UNAUTHENTICATED", HttpStatus.UNAUTHORIZED, "A valid JWT is required to modify products"),
    UNAUTHORIZED_PRODUCT_ACCESS("CAT_UNAUTHORIZED_ACCESS", HttpStatus.FORBIDDEN, "You do not have permission to modify this product"),
    UNAUTHENTICATED_PRODUCT_MODERATION_ACCESS("CAT_PRODUCT_MODERATION_UNAUTHENTICATED", HttpStatus.UNAUTHORIZED,
            "A valid JWT is required to moderate products"),
    UNAUTHORIZED_PRODUCT_MODERATION_ACCESS("CAT_PRODUCT_MODERATION_UNAUTHORIZED", HttpStatus.FORBIDDEN,
            "Only an administrator may moderate products"),
    UNAUTHENTICATED_MEDIA_ACCESS("CAT_MEDIA_UNAUTHENTICATED", HttpStatus.UNAUTHORIZED,
            "A valid JWT is required to upload media"),
    UNAUTHORIZED_MEDIA_ACCESS("CAT_MEDIA_UNAUTHORIZED", HttpStatus.FORBIDDEN,
            "Only a seller or an administrator may upload or delete product images"),
    MEDIA_FILES_REQUIRED("CAT_MEDIA_FILES_REQUIRED", HttpStatus.BAD_REQUEST,
            "At least one non-empty image file is required in the 'files' field"),
    MEDIA_TOO_MANY_FILES("CAT_MEDIA_TOO_MANY_FILES", HttpStatus.BAD_REQUEST,
            "Too many files in a single upload request"),
    MEDIA_FILE_TOO_LARGE("CAT_MEDIA_FILE_TOO_LARGE", HttpStatus.PAYLOAD_TOO_LARGE,
            "Image file exceeds the maximum allowed size"),
    MEDIA_UNSUPPORTED_TYPE("CAT_MEDIA_UNSUPPORTED_TYPE", HttpStatus.UNSUPPORTED_MEDIA_TYPE,
            "Only JPEG, PNG and WEBP images are supported"),
    MEDIA_STORAGE_UNAVAILABLE("CAT_MEDIA_STORAGE_UNAVAILABLE", HttpStatus.SERVICE_UNAVAILABLE,
            "Object storage is temporarily unavailable"),
    MEDIA_NOT_FOUND("CAT_MEDIA_NOT_FOUND", HttpStatus.NOT_FOUND,
            "Image not found or already deleted"),
    VARIANT_NOT_FOUND("CAT_VARIANT_NOT_FOUND", HttpStatus.NOT_FOUND,
            "Product variant not found"),
    VARIANT_SKU_DUPLICATE("CAT_VARIANT_SKU_DUPLICATE", HttpStatus.CONFLICT,
            "Variant SKU already exists in the system"),
    VARIANT_COMBINATION_DUPLICATE("CAT_VARIANT_COMBINATION_DUPLICATE", HttpStatus.CONFLICT,
            "Another variant of this product already has the same attribute combination"),
    ATTRIBUTE_INVALID("CAT_ATTRIBUTE_INVALID", HttpStatus.BAD_REQUEST,
            "Attribute is not a valid VARIANT attribute of the product category"),
    ATTRIBUTE_VALUE_INVALID("CAT_ATTRIBUTE_VALUE_INVALID", HttpStatus.BAD_REQUEST,
            "Attribute value is not allowed for this attribute"),
    INVALID_INTERNAL_TOKEN("CAT_INVALID_INTERNAL_TOKEN", HttpStatus.UNAUTHORIZED,
            "Invalid or missing internal service token");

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
