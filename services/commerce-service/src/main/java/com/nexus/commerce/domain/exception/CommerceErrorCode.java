package com.nexus.commerce.domain.exception;

import com.nexus.common.exception.ErrorCode;
import org.springframework.http.HttpStatus;

/**
 * Business error codes for commerce-service (Cart, Checkout, Order, Payment, Dispute, Promotion & Real Estate).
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

    // Checkout Management
    CHECKOUT_NOT_FOUND("COMMERCE_CHECKOUT_NOT_FOUND", HttpStatus.NOT_FOUND, "Checkout session not found"),
    CHECKOUT_EXPIRED("COMMERCE_CHECKOUT_EXPIRED", HttpStatus.BAD_REQUEST, "Checkout session has expired"),
    CHECKOUT_ALREADY_COMPLETED("COMMERCE_CHECKOUT_ALREADY_COMPLETED", HttpStatus.BAD_REQUEST, "Checkout session has already been completed"),
    CART_EMPTY("COMMERCE_CART_EMPTY", HttpStatus.BAD_REQUEST, "Cannot checkout with an empty cart"),
    NO_ITEMS_SELECTED("COMMERCE_NO_ITEMS_SELECTED", HttpStatus.BAD_REQUEST, "At least one cart item must be selected for checkout"),
    CHECKOUT_NOT_CONFIRMED("COMMERCE_CHECKOUT_NOT_CONFIRMED", HttpStatus.BAD_REQUEST, "Checkout session has not been confirmed"),
    INSUFFICIENT_STOCK("COMMERCE_INSUFFICIENT_STOCK", HttpStatus.BAD_REQUEST, "One or more items in the order are out of stock"),
    FULFILLMENT_SERVICE_UNAVAILABLE("COMMERCE_FULFILLMENT_UNAVAILABLE", HttpStatus.SERVICE_UNAVAILABLE, "Fulfillment service is temporarily unavailable"),
    SHIPPING_FEE_NOT_CONFIRMED("COMMERCE_SHIPPING_FEE_NOT_CONFIRMED", HttpStatus.BAD_REQUEST, "Shipping fee has not been confirmed for this checkout session"),
    SHIPPING_QUOTE_EXPIRED("COMMERCE_SHIPPING_QUOTE_EXPIRED", HttpStatus.BAD_REQUEST, "Shipping quote has expired. Please refresh shipping options."),
    SHIPPING_ADDRESS_CHANGED("COMMERCE_SHIPPING_ADDRESS_CHANGED", HttpStatus.BAD_REQUEST, "Shipping address has changed. Please refresh shipping options."),
    COUPON_NOT_FOUND("COMMERCE_COUPON_NOT_FOUND", HttpStatus.NOT_FOUND, "Coupon code not found"),
    COUPON_INVALID("COMMERCE_COUPON_INVALID", HttpStatus.BAD_REQUEST, "Coupon code is invalid or has expired"),
    COUPON_MIN_SPEND_NOT_MET("COMMERCE_COUPON_MIN_SPEND_NOT_MET", HttpStatus.BAD_REQUEST, "Order subtotal does not meet the minimum spend for this coupon"),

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

    COM_PROMOTION_FORBIDDEN(
            "COM_PROMOTION_FORBIDDEN",
            HttpStatus.FORBIDDEN,
            "You do not have permission to access or modify this promotion"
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

    DISPUTE_ALREADY_EXISTS(
            "COMMERCE_DISPUTE_ALREADY_EXISTS",
            HttpStatus.CONFLICT,
            "An active dispute or refund request already exists for this order"
    ),

    CHAT_DISPUTE_LEGACY_PARTICIPANT_UNRESOLVED(
            "CHAT_DISPUTE_LEGACY_PARTICIPANT_UNRESOLVED",
            HttpStatus.UNPROCESSABLE_ENTITY,
            "Hồ sơ khiếu nại mẫu không có định danh UUID người mua/người bán hợp lệ để mở hội thoại"
    ),

    COMMERCE_INVALID_INTERNAL_TOKEN(
            "COMMERCE_INVALID_INTERNAL_TOKEN",
            HttpStatus.UNAUTHORIZED,
            "Invalid or missing internal authentication token"
    ),

    DISPUTE_ASSIGNMENT_SELF_NOT_ALLOWED(
            "COMMERCE_DISPUTE_ASSIGNMENT_SELF_NOT_ALLOWED",
            HttpStatus.BAD_REQUEST,
            "Admin cannot self-assign to a dispute"
    ),

    DISPUTE_ASSIGNMENT_LIMIT_EXCEEDED(
            "COMMERCE_DISPUTE_ASSIGNMENT_LIMIT_EXCEEDED",
            HttpStatus.CONFLICT,
            "Dispute has reached the maximum of 3 active assigned admins"
    ),

    DISPUTE_ASSIGNMENT_ALREADY_ACTIVE(
            "COMMERCE_DISPUTE_ASSIGNMENT_ALREADY_ACTIVE",
            HttpStatus.CONFLICT,
            "Admin is already actively assigned to this dispute"
    ),

    DISPUTE_ASSIGNMENT_NOT_FOUND(
            "COMMERCE_DISPUTE_ASSIGNMENT_NOT_FOUND",
            HttpStatus.NOT_FOUND,
            "Active dispute assignment not found"
    ),

    DISPUTE_ASSIGNMENT_INVALID_TARGET(
            "COMMERCE_DISPUTE_ASSIGNMENT_INVALID_TARGET",
            HttpStatus.BAD_REQUEST,
            "Target user is not an active ADMIN eligible for dispute assignment"
    ),

    DISPUTE_ASSIGNMENT_FORBIDDEN(
            "COMMERCE_DISPUTE_ASSIGNMENT_FORBIDDEN",
            HttpStatus.FORBIDDEN,
            "Caller lacks verified authority to assign or revoke dispute admins"
    ),

    USER_SERVICE_UNAVAILABLE(
            "COMMERCE_USER_SERVICE_UNAVAILABLE",
            HttpStatus.SERVICE_UNAVAILABLE,
            "User authorization service is temporarily unavailable"
    ),

    ORDER_NOT_ELIGIBLE_FOR_REFUND(
            "COMMERCE_ORDER_NOT_ELIGIBLE_FOR_REFUND",
            HttpStatus.BAD_REQUEST,
            "Order is not in an eligible status for refund request"
    ),

    WALLET_ESCROW_FAILED(
            "COMMERCE_WALLET_ESCROW_FAILED",
            HttpStatus.UNPROCESSABLE_ENTITY,
            "Failed to process wallet escrow transaction"
    ),

    INSUFFICIENT_WALLET_BALANCE(
            "COMMERCE_INSUFFICIENT_WALLET_BALANCE",
            HttpStatus.BAD_REQUEST,
            "Insufficient available balance in buyer wallet"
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

    ORDER_IDEMPOTENCY_CONFLICT(
            "COMMERCE_ORDER_IDEMPOTENCY_CONFLICT",
            HttpStatus.CONFLICT,
            "An order with this idempotency key already exists or is currently processing"
    ),

    INVALID_PAYMENT_METHOD(
            "COMMERCE_INVALID_PAYMENT_METHOD",
            HttpStatus.BAD_REQUEST,
            "Invalid payment method specified"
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

    COMMERCE_ORDER_PAYMENT_EXPIRED(
            "COMMERCE_ORDER_PAYMENT_EXPIRED",
            HttpStatus.BAD_REQUEST,
            "Order payment deadline has expired. The order is no longer payable."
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
    ),
    RE_PROPERTY_NOT_FOUND(
            "COM_RE_PROPERTY_NOT_FOUND",
            HttpStatus.NOT_FOUND,
            "Real estate property not found"
    ),
    RE_FAVORITE_NOT_FOUND(
            "COM_RE_FAVORITE_NOT_FOUND",
            HttpStatus.NOT_FOUND,
            "Favorite property record not found"
    ),
    RE_FAVORITE_ALREADY_EXISTS(
            "COM_RE_FAVORITE_ALREADY_EXISTS",
            HttpStatus.CONFLICT,
            "Property is already in favorites list"
    ),
    RE_PROPERTY_NOT_AVAILABLE(
            "COM_RE_PROPERTY_NOT_AVAILABLE",
            HttpStatus.BAD_REQUEST,
            "Property is not available for favorites"
    ),
    RE_APPOINTMENT_NOT_FOUND(
            "COM_RE_APPOINTMENT_NOT_FOUND",
            HttpStatus.NOT_FOUND,
            "Real estate appointment not found"
    ),
    RE_APPOINTMENT_SLOT_UNAVAILABLE(
            "COM_RE_APPOINTMENT_SLOT_UNAVAILABLE",
            HttpStatus.CONFLICT,
            "Selected viewing time slot is already booked"
    ),
    RE_APPOINTMENT_INVALID_STATE(
            "COM_RE_APPOINTMENT_INVALID_STATE",
            HttpStatus.BAD_REQUEST,
            "Appointment cannot be modified in its current status"
    ),
    RE_APPOINTMENT_SLOTS_NOT_CONFIGURED(
            "COM_RE_APPOINTMENT_SLOTS_NOT_CONFIGURED",
            HttpStatus.BAD_REQUEST,
            "Viewing time slots are not configured for this property"
    ),
    RE_SELF_BOOKING_NOT_ALLOWED(
            "COM_RE_SELF_BOOKING_NOT_ALLOWED",
            HttpStatus.BAD_REQUEST,
            "Cannot book a viewing appointment for your own property"
    ),

    // Product Review Operations
    REVIEW_NOT_FOUND(
            "COMMERCE_REVIEW_NOT_FOUND",
            HttpStatus.NOT_FOUND,
            "Không tìm thấy đánh giá sản phẩm"
    ),
    REVIEW_ORDER_NOT_DELIVERED(
            "COMMERCE_REVIEW_ORDER_NOT_DELIVERED",
            HttpStatus.BAD_REQUEST,
            "Chỉ có thể đánh giá sản phẩm khi đơn hàng đã giao thành công"
    ),
    REVIEW_ALREADY_EXISTS(
            "COMMERCE_REVIEW_ALREADY_EXISTS",
            HttpStatus.CONFLICT,
            "Sản phẩm trong đơn hàng này đã được đánh giá"
    ),
    REVIEW_NOT_OWNER(
            "COMMERCE_REVIEW_NOT_OWNER",
            HttpStatus.FORBIDDEN,
            "Bạn không có quyền đánh giá sản phẩm của đơn hàng này"
    ),
    REVIEW_SELF_NOT_ALLOWED(
            "COMMERCE_REVIEW_SELF_NOT_ALLOWED",
            HttpStatus.FORBIDDEN,
            "Chủ cửa hàng không thể tự đánh giá sản phẩm của chính mình"
    ),
    REVIEW_ORDER_ITEM_NOT_FOUND(
            "COMMERCE_REVIEW_ORDER_ITEM_NOT_FOUND",
            HttpStatus.NOT_FOUND,
            "Không tìm thấy chi tiết sản phẩm trong đơn hàng"
    ),
    REVIEW_INVALID_RATING(
            "COMMERCE_REVIEW_INVALID_RATING",
            HttpStatus.BAD_REQUEST,
            "Điểm đánh giá phải từ 1 đến 5 sao"
    ),
    REVIEW_TOO_MANY_IMAGES(
            "COMMERCE_REVIEW_TOO_MANY_IMAGES",
            HttpStatus.BAD_REQUEST,
            "Chỉ được đính kèm tối đa 5 hình ảnh"
    ),
    REVIEW_COMMENT_TOO_LONG(
            "COMMERCE_REVIEW_COMMENT_TOO_LONG",
            HttpStatus.BAD_REQUEST,
            "Nội dung đánh giá không được vượt quá 2000 ký tự"
    ),
    FORBIDDEN_SELLER_ONLY(
            "COMMERCE_FORBIDDEN_SELLER_ONLY",
            HttpStatus.FORBIDDEN,
            "Chỉ người bán mới có quyền thực hiện thao tác này"
    ),
    REVIEW_NOT_SELLER_OWNER(
            "COMMERCE_REVIEW_NOT_SELLER_OWNER",
            HttpStatus.FORBIDDEN,
            "Bạn không có quyền phản hồi đánh giá của cửa hàng khác"
    ),
    REVIEW_REPLY_EMPTY(
            "COMMERCE_REVIEW_REPLY_EMPTY",
            HttpStatus.BAD_REQUEST,
            "Nội dung phản hồi không được để trống"
    ),
    REVIEW_REPLY_TOO_LONG(
            "COMMERCE_REVIEW_REPLY_TOO_LONG",
            HttpStatus.BAD_REQUEST,
            "Nội dung phản hồi không được vượt quá 2000 ký tự"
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
