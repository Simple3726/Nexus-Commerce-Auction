package com.nexus.user.infrastructure.exception;

import com.nexus.common.exception.ErrorCode;
import org.springframework.http.HttpStatus;

/**
 * Mã lỗi nghiệp vụ của user-service.
 * Convention: USR_XXX – mỗi entry map đến một HTTP status và message mặc định.
 * Được dùng kết hợp với BusinessException → GlobalExceptionHandler để trả về ApiResponse chuẩn.
 *
 * Use Cases tương ứng:
 *   USR_EMAIL_ALREADY_EXISTS   → UC-US-02 (Register): email trùng
 *   USR_PHONE_ALREADY_EXISTS   → UC-US-02 (Register): số điện thoại trùng
 *   USR_INVALID_CREDENTIALS    → UC-US-12 (Login): sai email/phone/password
 *   USR_ACCOUNT_INACTIVE       → UC-US-12 (Login): tài khoản bị vô hiệu hoá
 *   USR_ACCOUNT_LOCKED         → UC-US-12 (Login): vượt quá 5 lần sai (SRS BR-2)
 *   USR_INVALID_REFRESH_TOKEN  → UC-US-15 (Refresh Token): token không hợp lệ/hết hạn
 *   USR_USER_NOT_FOUND         → UC-US-12 / profile: không tìm thấy user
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
