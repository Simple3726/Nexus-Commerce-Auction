package com.nexus.user.infrastructure.exception;

import com.nexus.common.exception.ErrorCode;
import org.springframework.http.HttpStatus;

/**
 * Mã lỗi nghiệp vụ của user-service.
 * Convention: USR_XXX – mỗi entry map đến một HTTP status và message mặc định.
 * Được dùng kết hợp với BusinessException → GlobalExceptionHandler để trả về ApiResponse chuẩn.
 */
public enum UserErrorCode implements ErrorCode {

    USR_EMAIL_ALREADY_EXISTS(
            "USR_EMAIL_ALREADY_EXISTS",
            HttpStatus.CONFLICT,
            "Email is already registered"
    ),

    USR_PHONE_ALREADY_EXISTS(
            "USR_PHONE_ALREADY_EXISTS",
            HttpStatus.CONFLICT,
            "Phone number is already registered"
    ),

    USR_INVALID_CREDENTIALS(
            "USR_INVALID_CREDENTIALS",
            HttpStatus.UNAUTHORIZED,
            "Invalid email/phone or password"
    ),

    USR_ACCOUNT_INACTIVE(
            "USR_ACCOUNT_INACTIVE",
            HttpStatus.FORBIDDEN,
            "Account has been disabled"
    ),

    USR_FORBIDDEN(
            "USR_FORBIDDEN",
            HttpStatus.FORBIDDEN,
            "Access denied"
    ),

    USR_VALIDATION_FAILED(
            "USR_VALIDATION_FAILED",
            HttpStatus.BAD_REQUEST,
            "Validation failed"
    ),

    USR_ACCOUNT_LOCKED(
            "USR_ACCOUNT_LOCKED",
            HttpStatus.LOCKED,                    // HTTP 423
            "Account temporarily locked due to too many failed login attempts. Please try again in 15 minutes."
    ),

    USR_INVALID_REFRESH_TOKEN(
            "USR_INVALID_REFRESH_TOKEN",
            HttpStatus.UNAUTHORIZED,
            "Refresh token is invalid or expired"
    ),

    USR_TICKET_NOT_FOUND(
            "USR_TICKET_NOT_FOUND",
            HttpStatus.NOT_FOUND,
            "Support ticket not found"
    ),

    USR_USER_NOT_FOUND(
            "USR_USER_NOT_FOUND",
            HttpStatus.NOT_FOUND,
            "User not found"
    ),

    USR_USER_ALREADY_DELETED(
            "USR_USER_ALREADY_DELETED",
            HttpStatus.BAD_REQUEST,
            "User account has already been deleted"
    ),

    USR_CANNOT_DELETE_SELF(
            "USR_CANNOT_DELETE_SELF",
            HttpStatus.BAD_REQUEST,
            "Administrators cannot delete their own account"
    ),

    USR_CANNOT_REMOVE_LAST_ADMIN(
            "USR_CANNOT_REMOVE_LAST_ADMIN",
            HttpStatus.CONFLICT,
            "Cannot remove or demote the last remaining Administrator"
    ),

    USR_ROLE_NOT_FOUND(
            "USR_ROLE_NOT_FOUND",
            HttpStatus.NOT_FOUND,
            "Role not found"
    ),

    USR_ROLE_ALREADY_EXISTS(
            "USR_ROLE_ALREADY_EXISTS",
            HttpStatus.CONFLICT,
            "Role code already exists"
    ),

    USR_CANNOT_RATE_SELF(
            "USR_CANNOT_RATE_SELF",
            HttpStatus.BAD_REQUEST,
            "Cannot rate your own account"
    ),

    USR_TRANSACTION_ALREADY_RATED(
            "USR_TRANSACTION_ALREADY_RATED",
            HttpStatus.CONFLICT,
            "This transaction has already been rated"
    ),

    USR_CANNOT_ADJUST_OWN_REPUTATION(
            "USR_CANNOT_ADJUST_OWN_REPUTATION",
            HttpStatus.BAD_REQUEST,
            "Administrators cannot adjust their own reputation"
    ),

    USR_INVALID_RATING_SCORE(
            "USR_INVALID_RATING_SCORE",
            HttpStatus.BAD_REQUEST,
            "Invalid rating score (must be between 1 and 5)"
    ),

    USR_RESET_CODE_INVALID(
            "USR_RESET_CODE_INVALID",
            HttpStatus.BAD_REQUEST,
            "Invalid verification code"
    ),

    USR_RESET_CODE_EXPIRED(
            "USR_RESET_CODE_EXPIRED",
            HttpStatus.BAD_REQUEST,
            "Verification code has expired. Please request a new one"
    ),

    USR_CURRENT_PASSWORD_INCORRECT(
            "USR_CURRENT_PASSWORD_INCORRECT",
            HttpStatus.BAD_REQUEST,
            "Current password is incorrect"
    ),

    USR_PASSWORD_SAME_AS_OLD(
            "USR_PASSWORD_SAME_AS_OLD",
            HttpStatus.BAD_REQUEST,
            "New password must not be identical to current password"
    ),

    USR_CONFIRM_PASSWORD_MISMATCH(
            "USR_CONFIRM_PASSWORD_MISMATCH",
            HttpStatus.BAD_REQUEST,
            "Password confirmation does not match"
    ),

    USR_INVALID_OAUTH2_TOKEN(
            "USR_INVALID_OAUTH2_TOKEN",
            HttpStatus.UNAUTHORIZED,
            "Invalid or expired social authentication token"
    ),

    USR_UNSUPPORTED_OAUTH2_PROVIDER(
            "USR_UNSUPPORTED_OAUTH2_PROVIDER",
            HttpStatus.BAD_REQUEST,
            "Unsupported OAuth2 provider"
    ),

    USR_OAUTH2_EMAIL_NOT_VERIFIED(
            "USR_OAUTH2_EMAIL_NOT_VERIFIED",
            HttpStatus.BAD_REQUEST,
            "Social account email is not verified by provider"
    ),

    USR_REGISTRATION_OTP_INVALID(
            "USR_REGISTRATION_OTP_INVALID",
            HttpStatus.BAD_REQUEST,
            "Invalid registration verification code"
    ),

    USR_REGISTRATION_OTP_EXPIRED(
            "USR_REGISTRATION_OTP_EXPIRED",
            HttpStatus.BAD_REQUEST,
            "Registration verification code has expired or does not exist. Please register again."
    ),

    USR_REGISTRATION_OTP_MAX_ATTEMPTS(
            "USR_REGISTRATION_OTP_MAX_ATTEMPTS",
            HttpStatus.TOO_MANY_REQUESTS,
            "Too many failed OTP attempts. Please register again to receive a new code."
    ),

    USR_REGISTRATION_OTP_COOLDOWN(
            "USR_REGISTRATION_OTP_COOLDOWN",
            HttpStatus.TOO_MANY_REQUESTS,
            "Please wait 60 seconds before requesting a new verification code."
    ),

    USR_ADDRESS_NOT_FOUND(
            "USR_ADDRESS_NOT_FOUND",
            HttpStatus.NOT_FOUND,
            "Shipping address not found"
    ),

    USR_ADDRESS_LIMIT_EXCEEDED(
            "USR_ADDRESS_LIMIT_EXCEEDED",
            HttpStatus.BAD_REQUEST,
            "Maximum number of saved addresses (20) reached"
    ),

    USR_INVALID_COORDINATES(
            "USR_INVALID_COORDINATES",
            HttpStatus.BAD_REQUEST,
            "Invalid GPS coordinates (latitude must be between -90 and 90, longitude between -180 and 180)"
    ),

    USR_GEOCODING_ERROR(
            "USR_GEOCODING_ERROR",
            HttpStatus.BAD_GATEWAY,
            "Unable to resolve location from map provider"
    ),

    USR_PAYMENT_METHOD_NOT_FOUND(
            "USR_PAYMENT_METHOD_NOT_FOUND",
            HttpStatus.NOT_FOUND,
            "Payment method not found"
    ),

    USR_PAYMENT_METHOD_LIMIT_EXCEEDED(
            "USR_PAYMENT_METHOD_LIMIT_EXCEEDED",
            HttpStatus.BAD_REQUEST,
            "Maximum number of saved payment methods (10) reached"
    ),

    USR_PAYMENT_ACCOUNT_ALREADY_EXISTS(
            "USR_PAYMENT_ACCOUNT_ALREADY_EXISTS",
            HttpStatus.CONFLICT,
            "This bank account is already linked to your profile"
    ),

    USR_STORE_ALREADY_SELLER(
            "USR_STORE_ALREADY_SELLER",
            HttpStatus.BAD_REQUEST,
            "Your account is already a registered Seller"
    ),

    USR_STORE_REGISTRATION_PENDING(
            "USR_STORE_REGISTRATION_PENDING",
            HttpStatus.CONFLICT,
            "You already have a store registration under review by administrators"
    ),

    USR_STORE_REGISTRATION_NOT_FOUND(
            "USR_STORE_REGISTRATION_NOT_FOUND",
            HttpStatus.NOT_FOUND,
            "Store registration application not found"
    ),

    USR_STORE_REGISTRATION_ALREADY_PROCESSED(
            "USR_STORE_REGISTRATION_ALREADY_PROCESSED",
            HttpStatus.BAD_REQUEST,
            "This store registration application has already been processed"
    ),

    USR_STORE_NAME_ALREADY_EXISTS(
            "USR_STORE_NAME_ALREADY_EXISTS",
            HttpStatus.CONFLICT,
            "Store name is already taken by another merchant"
    ),

    USR_STORE_REJECTION_REASON_REQUIRED(
            "USR_STORE_REJECTION_REASON_REQUIRED",
            HttpStatus.BAD_REQUEST,
            "A clear rejection reason must be provided when rejecting a store application"
    ),

    USR_STORE_ALREADY_EXISTS(
            "USR_STORE_ALREADY_EXISTS",
            HttpStatus.CONFLICT,
            "User already owns an active store"
    ),

    USR_SELLER_REGISTRATION_ALREADY_PENDING(
            "USR_SELLER_REGISTRATION_ALREADY_PENDING",
            HttpStatus.CONFLICT,
            "An application for seller store registration is already pending review"
    ),

    USR_SELLER_REGISTRATION_NOT_FOUND(
            "USR_SELLER_REGISTRATION_NOT_FOUND",
            HttpStatus.NOT_FOUND,
            "Seller registration application not found"
    ),

    USR_SELLER_REGISTRATION_ALREADY_PROCESSED(
            "USR_SELLER_REGISTRATION_ALREADY_PROCESSED",
            HttpStatus.CONFLICT,
            "This seller registration has already been approved or rejected"
    ),

    USR_STORE_SLUG_ALREADY_EXISTS(
            "USR_STORE_SLUG_ALREADY_EXISTS",
            HttpStatus.CONFLICT,
            "This store slug is already registered. Please choose another"
    ),

    USR_STORE_NOT_FOUND(
            "USR_STORE_NOT_FOUND",
            HttpStatus.NOT_FOUND,
            "Store not found"
    ),

    USR_WALLET_NOT_FOUND(
            "USR_WALLET_NOT_FOUND",
            HttpStatus.NOT_FOUND,
            "Wallet not found"
    ),

    USR_WALLET_INSUFFICIENT_BALANCE(
            "USR_WALLET_INSUFFICIENT_BALANCE",
            HttpStatus.BAD_REQUEST,
            "Insufficient wallet balance for this operation"
    ),

    USR_WALLET_INVALID_AMOUNT(
            "USR_WALLET_INVALID_AMOUNT",
            HttpStatus.BAD_REQUEST,
            "Invalid transaction amount"
    ),

    USR_WALLET_TOPUP_FAILED(
            "USR_WALLET_TOPUP_FAILED",
            HttpStatus.BAD_REQUEST,
            "Top-up payment processing failed or invalid checksum signature"
    ),

    USR_WALLET_PAYOUT_NOT_FOUND(
            "USR_WALLET_PAYOUT_NOT_FOUND",
            HttpStatus.NOT_FOUND,
            "Payout request not found"
    ),

    USR_INTERNAL_ERROR(
            "USR_INTERNAL_ERROR",
            HttpStatus.INTERNAL_SERVER_ERROR,
            "An internal system error occurred"
    ),

    USR_INVALID_INTERNAL_TOKEN(
            "USR_INVALID_INTERNAL_TOKEN",
            HttpStatus.UNAUTHORIZED,
            "Invalid or missing internal authentication token"
    ),

    USR_PERMISSION_FORBIDDEN(
            "USR_PERMISSION_FORBIDDEN",
            HttpStatus.FORBIDDEN,
            "Caller lacks effective governance permission to manage dispute assignment permissions"
    ),

    USR_PERMISSION_INVALID_TARGET(
            "USR_PERMISSION_INVALID_TARGET",
            HttpStatus.BAD_REQUEST,
            "Target user is not an active ADMIN eligible for permission assignment"
    ),

    USR_CANNOT_SELF_GRANT_PERMISSION(
            "USR_CANNOT_SELF_GRANT_PERMISSION",
            HttpStatus.BAD_REQUEST,
            "Administrators cannot grant permissions to their own account"
    ),

    USR_PERMISSION_ALREADY_ACTIVE(
            "USR_PERMISSION_ALREADY_ACTIVE",
            HttpStatus.CONFLICT,
            "Target administrator already holds this active permission"
    ),

    USR_PERMISSION_NOT_FOUND(
            "USR_PERMISSION_NOT_FOUND",
            HttpStatus.NOT_FOUND,
            "Active permission grant not found for target user"
    ),

    USR_WITHDRAW_OTP_INVALID(
            "USR_WITHDRAW_OTP_INVALID",
            HttpStatus.BAD_REQUEST,
            "Invalid withdrawal OTP code"
    ),

    USR_WITHDRAW_OTP_EXPIRED(
            "USR_WITHDRAW_OTP_EXPIRED",
            HttpStatus.BAD_REQUEST,
            "Withdrawal OTP session has expired or does not exist. Please request a new code."
    ),

    USR_WITHDRAW_OTP_MAX_ATTEMPTS(
            "USR_WITHDRAW_OTP_MAX_ATTEMPTS",
            HttpStatus.TOO_MANY_REQUESTS,
            "Too many failed withdrawal OTP attempts. Please initiate a new withdrawal request."
    ),

    USR_WITHDRAW_OTP_COOLDOWN(
            "USR_WITHDRAW_OTP_COOLDOWN",
            HttpStatus.TOO_MANY_REQUESTS,
            "Please wait 60 seconds before requesting a new withdrawal OTP code."
    ),

    USR_ADDRESS_SUGGESTION_REQUIRED(
            "USR_ADDRESS_SUGGESTION_REQUIRED",
            HttpStatus.BAD_REQUEST,
            "Please select a verified address suggestion from autocomplete instead of entering an unverified address"
    ),

    USR_ADDRESS_PLACE_NOT_FOUND(
            "USR_ADDRESS_PLACE_NOT_FOUND",
            HttpStatus.BAD_REQUEST,
            "Không tìm thấy hoặc chưa thể xác minh địa chỉ này"
    ),

    USR_ADDRESS_PRECISION_TOO_LOW(
            "USR_ADDRESS_PRECISION_TOO_LOW",
            HttpStatus.BAD_REQUEST,
            "Address location precision is too low (house/street-level precision is required)"
    ),

    USR_ADDRESS_OUT_OF_WARD_BOUNDARY(
            "USR_ADDRESS_OUT_OF_WARD_BOUNDARY",
            HttpStatus.BAD_REQUEST,
            "Selected address does not match or lie within the selected Ward / Commune"
    ),

    USR_ADDRESS_PROVINCE_MISMATCH(
            "USR_ADDRESS_PROVINCE_MISMATCH",
            HttpStatus.BAD_REQUEST,
            "Selected address does not match or lie within the selected Province / City"
    ),

    USR_ADDRESS_PROVIDER_UNAVAILABLE(
            "USR_ADDRESS_PROVIDER_UNAVAILABLE",
            HttpStatus.SERVICE_UNAVAILABLE,
            "Address verification provider is currently unavailable"
    ),

    USR_ADDRESS_VERIFICATION_TAMPERED(
            "USR_ADDRESS_VERIFICATION_TAMPERED",
            HttpStatus.BAD_REQUEST,
            "Address verification payload or client verification claims failed integrity validation"
    ),

    USR_ADDRESS_ADMIN_MAPPING_MISMATCH(
            "USR_ADDRESS_ADMIN_MAPPING_MISMATCH",
            HttpStatus.BAD_REQUEST,
            "Administrative division does not map cleanly between catalog and carrier master data"
    ),

    USR_ADDRESS_RATE_LIMITED(
            "USR_ADDRESS_RATE_LIMITED",
            HttpStatus.TOO_MANY_REQUESTS,
            "Too many address suggestion requests; please retry shortly"
    ),

    USR_ADDRESS_PIN_CONFIRMATION_REQUIRED(
            "USR_ADDRESS_PIN_CONFIRMATION_REQUIRED",
            HttpStatus.UNPROCESSABLE_ENTITY,
            "Please confirm the delivery/pickup pin on the map to complete address verification"
    );

    // ─── Fields ───────────────────────────────────────────────────────────
    private final String code;
    private final HttpStatus status;
    private final String defaultMessage;

    // ─── Constructor ──────────────────────────────────────────────────────
    UserErrorCode(String code, HttpStatus status, String defaultMessage) {
        this.code           = code;
        this.status         = status;
        this.defaultMessage = defaultMessage;
    }

    // ─── ErrorCode interface impl ─────────────────────────────────────────
    @Override public String     code()           { return code; }
    @Override public HttpStatus status()         { return status; }
    @Override public String     defaultMessage() { return defaultMessage; }
}
