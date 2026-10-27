package com.nexus.notification.domain.exception;

import com.nexus.common.exception.ErrorCode;
import org.springframework.http.HttpStatus;

public enum NotificationErrorCode implements ErrorCode {
    NOTIFICATION_NOT_FOUND("NOTIF_001", HttpStatus.NOT_FOUND, "Không tìm thấy thông báo"),
    FORBIDDEN_ACCESS("NOTIF_002", HttpStatus.FORBIDDEN, "Không có quyền thao tác trên thông báo này"),
    MANDATORY_CHANNEL_REQUIRED("NOTIF_003", HttpStatus.BAD_REQUEST, "Thông báo bắt buộc phải bật ít nhất một kênh nhận tin"),
    INVALID_INTERNAL_TOKEN("NOTIF_004", HttpStatus.UNAUTHORIZED, "Token nội bộ không hợp lệ hoặc thiếu");

    private final String code;
    private final HttpStatus status;
    private final String msg;

    NotificationErrorCode(String code, HttpStatus status, String msg) {
        this.code = code;
        this.status = status;
        this.msg = msg;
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
        return msg;
    }
}
