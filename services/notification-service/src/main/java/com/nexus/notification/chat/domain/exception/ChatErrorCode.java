package com.nexus.notification.chat.domain.exception;

import com.nexus.common.exception.ErrorCode;
import org.springframework.http.HttpStatus;

/**
 * Standardized error codes for the Chat bounded context.
 */
public enum ChatErrorCode implements ErrorCode {
    CHAT_INVALID_DOMAIN_STATE("CHAT_001", HttpStatus.BAD_REQUEST, "Trạng thái hoặc dữ liệu hội thoại không hợp lệ"),
    CHAT_CONVERSATION_NOT_FOUND("CHAT_002", HttpStatus.NOT_FOUND, "Không tìm thấy cuộc hội thoại"),
    CHAT_FORBIDDEN("CHAT_003", HttpStatus.FORBIDDEN, "Bạn không phải là thành viên của cuộc hội thoại này"),
    CHAT_ADMIN_REQUIRED("CHAT_004", HttpStatus.FORBIDDEN, "Chỉ Quản trị viên mới có quyền thực hiện thao tác này"),
    CHAT_COMPLAINT_ACCESS_DENIED("CHAT_005", HttpStatus.FORBIDDEN, "Bạn không có quyền truy cập hội thoại khiếu nại này"),
    CHAT_SELF_CONVERSATION_NOT_ALLOWED("CHAT_006", HttpStatus.BAD_REQUEST, "Không thể tự mở cuộc hội thoại với chính mình"),
    CHAT_INVALID_TARGET_SELLER("CHAT_007", HttpStatus.BAD_REQUEST, "Người bán đích không tồn tại hoặc không hợp lệ"),
    CHAT_DISPUTE_NOT_FOUND("CHAT_008", HttpStatus.NOT_FOUND, "Không tìm thấy hồ sơ khiếu nại tương ứng"),
    CHAT_DISPUTE_LEGACY_PARTICIPANT_UNRESOLVED("CHAT_009", HttpStatus.UNPROCESSABLE_ENTITY, "Hồ sơ khiếu nại mẫu không có định danh UUID người mua/người bán hợp lệ để mở hội thoại"),
    CHAT_ATTACHED_ITEM_NOT_FOUND("CHAT_010", HttpStatus.NOT_FOUND, "Sản phẩm hoặc phiên đấu giá đính kèm không tồn tại"),
    CHAT_ATTACHED_ITEM_SELLER_MISMATCH("CHAT_011", HttpStatus.BAD_REQUEST, "Vật phẩm đính kèm không thuộc người bán của cuộc hội thoại này"),
    CHAT_CONVERSATION_CLOSED("CHAT_012", HttpStatus.CONFLICT, "Cuộc hội thoại đã đóng, không thể thực hiện thao tác"),
    CHAT_PARTICIPANT_ROLE_INVALID("CHAT_013", HttpStatus.BAD_REQUEST, "Vai trò thành viên trong hội thoại không hợp lệ"),
    CHAT_PARTICIPANT_ADD_ONLY_FOR_COMPLAINT("CHAT_014", HttpStatus.BAD_REQUEST, "Chỉ có thể thêm điều phối viên vào hội thoại khiếu nại"),
    CHAT_PARTICIPANT_LIMIT_EXCEEDED("CHAT_015", HttpStatus.CONFLICT, "Số lượng Quản trị viên trong hội thoại khiếu nại đã đạt giới hạn tối đa"),
    CHAT_INVALID_MESSAGE_TYPE("CHAT_016", HttpStatus.BAD_REQUEST, "Loại tin nhắn không hợp lệ"),
    CHAT_INVALID_MESSAGE_PAYLOAD("CHAT_017", HttpStatus.BAD_REQUEST, "Nội dung tin nhắn hoặc tệp đính kèm không hợp lệ"),
    CHAT_INVALID_ATTACHMENT("CHAT_018", HttpStatus.BAD_REQUEST, "Tệp đính kèm không hợp lệ hoặc vượt quá giới hạn"),
    CHAT_INVALID_OUTBOX_TRANSITION("CHAT_019", HttpStatus.CONFLICT, "Chuyển trạng thái sự kiện outbox không hợp lệ"),
    CHAT_INVALID_CURSOR("CHAT_020", HttpStatus.BAD_REQUEST, "Con trỏ phân trang tin nhắn (before) không hợp lệ"),
    CHAT_RATE_LIMIT_EXCEEDED("CHAT_021", HttpStatus.TOO_MANY_REQUESTS, "Bạn đang thao tác quá nhanh, vui lòng thử lại sau giây lát"),
    CHAT_DOWNSTREAM_UNAVAILABLE("CHAT_022", HttpStatus.SERVICE_UNAVAILABLE, "Dịch vụ liên kết tạm thời không khả dụng, vui lòng thử lại sau"),
    CHAT_IDEMPOTENCY_CONFLICT("CHAT_023", HttpStatus.CONFLICT, "clientMessageId đã được sử dụng cho nội dung tin nhắn khác"),
    CHAT_ATTACHMENT_NOT_FOUND("CHAT_024", HttpStatus.NOT_FOUND, "Không tìm thấy tệp đính kèm");

    private final String code;
    private final HttpStatus status;
    private final String msg;

    ChatErrorCode(String code, HttpStatus status, String msg) {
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
