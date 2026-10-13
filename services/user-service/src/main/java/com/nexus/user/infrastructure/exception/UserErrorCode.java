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
            "Email đã được đăng ký"
    ),

    USR_PHONE_ALREADY_EXISTS(
            "USR_PHONE_ALREADY_EXISTS",
            HttpStatus.CONFLICT,
            "Số điện thoại đã được đăng ký"
    ),

    USR_INVALID_CREDENTIALS(
            "USR_INVALID_CREDENTIALS",
            HttpStatus.UNAUTHORIZED,
            "Email/số điện thoại hoặc mật khẩu không chính xác"
    ),

    USR_ACCOUNT_INACTIVE(
            "USR_ACCOUNT_INACTIVE",
            HttpStatus.FORBIDDEN,
            "Tài khoản đã bị vô hiệu hoá"
    ),

    USR_ACCOUNT_LOCKED(
            "USR_ACCOUNT_LOCKED",
            HttpStatus.LOCKED,                    // HTTP 423
            "Tài khoản tạm khóa do đăng nhập sai quá nhiều lần. Vui lòng thử lại sau 15 phút."
    ),

    USR_INVALID_REFRESH_TOKEN(
            "USR_INVALID_REFRESH_TOKEN",
            HttpStatus.UNAUTHORIZED,
            "Refresh token không hợp lệ hoặc đã hết hạn"
    ),

    USR_USER_NOT_FOUND(
            "USR_USER_NOT_FOUND",
            HttpStatus.NOT_FOUND,
            "Không tìm thấy người dùng"
    ),

    USR_USER_ALREADY_DELETED(
            "USR_USER_ALREADY_DELETED",
            HttpStatus.BAD_REQUEST,
            "Tài khoản người dùng đã bị xóa trước đó"
    ),

    USR_CANNOT_DELETE_SELF(
            "USR_CANNOT_DELETE_SELF",
            HttpStatus.BAD_REQUEST,
            "Quản trị viên không thể tự xóa tài khoản của chính mình"
    ),

    USR_CANNOT_REMOVE_LAST_ADMIN(
            "USR_CANNOT_REMOVE_LAST_ADMIN",
            HttpStatus.CONFLICT,
            "Không thể xóa hoặc hạ quyền của Administrator duy nhất còn lại trong hệ thống"
    ),

    USR_ROLE_NOT_FOUND(
            "USR_ROLE_NOT_FOUND",
            HttpStatus.NOT_FOUND,
            "Không tìm thấy vai trò"
    ),

    USR_ROLE_ALREADY_EXISTS(
            "USR_ROLE_ALREADY_EXISTS",
            HttpStatus.CONFLICT,
            "Mã vai trò đã tồn tại trong hệ thống"
    ),

    USR_CANNOT_RATE_SELF(
            "USR_CANNOT_RATE_SELF",
            HttpStatus.BAD_REQUEST,
            "Không được phép tự đánh giá tài khoản của chính mình"
    ),

    USR_TRANSACTION_ALREADY_RATED(
            "USR_TRANSACTION_ALREADY_RATED",
            HttpStatus.CONFLICT,
            "Giao dịch này đã được bạn đánh giá trước đó"
    ),

    USR_CANNOT_ADJUST_OWN_REPUTATION(
            "USR_CANNOT_ADJUST_OWN_REPUTATION",
            HttpStatus.BAD_REQUEST,
            "Quản trị viên không thể tự điều chỉnh điểm uy tín của chính mình"
    ),

    USR_INVALID_RATING_SCORE(
            "USR_INVALID_RATING_SCORE",
            HttpStatus.BAD_REQUEST,
            "Điểm đánh giá không hợp lệ (phải từ 1 đến 5 sao)"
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
