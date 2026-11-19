package com.nexus.auction.domain.exception;

import com.nexus.common.exception.ErrorCode;
import org.springframework.http.HttpStatus;

public enum AuctionErrorCode implements ErrorCode {
    AUCTION_NOT_FOUND("AUC_001", HttpStatus.NOT_FOUND, "Không tìm thấy phiên đấu giá"),
    AUCTION_NOT_ACTIVE("AUC_002", HttpStatus.CONFLICT, "Phiên đấu giá không ở trạng thái đang diễn ra"),
    BID_TOO_LOW("AUC_003", HttpStatus.UNPROCESSABLE_ENTITY, "Giá đặt thấp hơn mức tối thiểu"),
    SELLER_CANNOT_BID("AUC_004", HttpStatus.FORBIDDEN, "Người bán không được đặt giá phiên của mình"),
    CONCURRENT_BID("AUC_005", HttpStatus.CONFLICT, "Có lượt đặt giá khác vừa xảy ra, vui lòng thử lại"),
    SKU_ALREADY_IN_OPEN_AUCTION("AUC_006", HttpStatus.CONFLICT, "SKU/Sản phẩm này đang có phiên đấu giá mở (SCHEDULED hoặc ACTIVE)"),
    INVALID_AUCTION_DURATION("AUC_007", HttpStatus.BAD_REQUEST, "Thời lượng phiên đấu giá không hợp lệ theo chuẩn SRS (60 phút đến 168 giờ)"),
    SELLER_MAX_ACTIVE_AUCTIONS_EXCEEDED("AUC_008", HttpStatus.UNPROCESSABLE_ENTITY, "Seller đã đạt giới hạn số phiên đấu giá mở tối đa"),
    INVALID_AUCTION_PRICE_CONFIG("AUC_009", HttpStatus.BAD_REQUEST, "Giá khởi điểm phải >= 0 và bước giá phải > 0"),
    RESTRICTED_AUCTION_REQUIRES_BIDDERS("AUC_010", HttpStatus.BAD_REQUEST, "Phiên đấu giá kín (RESTRICTED) phải có danh sách người mua được phép"),
    AUCTION_CONFIGURATION_LOCKED("AUC_011", HttpStatus.CONFLICT, "Chỉ được cập nhật cấu hình khi phiên ở trạng thái SCHEDULED và chưa có lượt đặt giá"),
    CANNOT_CANCEL_AUCTION_WITH_BIDS("AUC_012", HttpStatus.CONFLICT, "Seller không thể hủy phiên đấu giá khi đã có người đặt giá"),
    CANNOT_FORCE_CANCEL_COMPLETED_AUCTION("AUC_013", HttpStatus.CONFLICT, "Không thể buộc hủy phiên đấu giá đã hoàn tất thanh toán (COMPLETED)"),
    INVALID_AUCTION_STATE_TRANSITION("AUC_014", HttpStatus.CONFLICT, "Chuyển trạng thái phiên đấu giá không hợp lệ"),
    INVALID_IDEMPOTENCY_KEY("AUC_015", HttpStatus.BAD_REQUEST, "Idempotency-Key không được để trống"),
    FORBIDDEN_SELLER_OWNERSHIP("AUC_016", HttpStatus.FORBIDDEN, "Bạn không phải chủ sở hữu của sản phẩm hoặc phiên đấu giá này"),
    PRODUCT_NOT_ELIGIBLE_FOR_AUCTION("AUC_017", HttpStatus.UNPROCESSABLE_ENTITY, "Sản phẩm/SKU không ở trạng thái ACTIVE hoặc Seller chưa đủ điều kiện mở phiên"),
    INVENTORY_RESERVATION_FAILED("AUC_018", HttpStatus.UNPROCESSABLE_ENTITY, "Không thể khóa tồn kho cho SKU này"),
    AUCTION_NOT_SETTLED("AUC_019", HttpStatus.CONFLICT, "Phiên đấu giá chưa kết thúc hoặc chưa được quyết toán"),
    AUCTION_SETTLEMENT_UNAVAILABLE("AUC_020", HttpStatus.UNPROCESSABLE_ENTITY, "Phiên đấu giá không có kết quả người thắng (đã hủy hoặc không có lượt đặt giá)"),
    INQUIRY_NOT_FOUND("AUC_021", HttpStatus.NOT_FOUND, "Không tìm thấy câu hỏi trong phiên đấu giá này"),
    SELLER_CANNOT_INQUIRE("AUC_022", HttpStatus.FORBIDDEN, "Người bán không thể tự gửi câu hỏi trong phiên đấu giá của mình"),
    AUCTION_NOT_ACCEPTING_INQUIRIES("AUC_023", HttpStatus.UNPROCESSABLE_ENTITY, "Phiên đấu giá không nhận câu hỏi mới ở trạng thái hiện tại"),
    INVALID_INQUIRY_PAYLOAD("AUC_024", HttpStatus.BAD_REQUEST, "Nội dung câu hỏi hoặc câu trả lời không hợp lệ"),
    DEPOSIT_REQUIRED("AUC_025", HttpStatus.FORBIDDEN, "Phiên đấu giá yêu cầu đặt cọc trước khi tham gia đặt giá"),
    INVALID_BUY_NOW_PRICE("AUC_026", HttpStatus.BAD_REQUEST, "Giá mua ngay phải lớn hơn giá khởi điểm và không nhỏ hơn giá sàn"),
    INVALID_DEPOSIT_CONFIG("AUC_027", HttpStatus.BAD_REQUEST, "Tiền cọc cố định phải lớn hơn 0 và nhỏ hơn 50% giá trị khởi điểm"),
    DEPOSIT_ALREADY_EXISTS("AUC_028", HttpStatus.CONFLICT, "Bạn đã đặt cọc cho phiên đấu giá này rồi"),
    DEPOSIT_FAILED("AUC_029", HttpStatus.UNPROCESSABLE_ENTITY, "Đặt cọc không thành công, vui lòng kiểm tra số dư ví"),
    WALLET_ESCROW_ERROR("AUC_030", HttpStatus.UNPROCESSABLE_ENTITY, "Lỗi xử lý giao dịch ký quỹ ví"),
    INSUFFICIENT_WALLET_BALANCE("AUC_031", HttpStatus.UNPROCESSABLE_ENTITY, "Số dư khả dụng trong Ví Nexus không đủ để đặt giá"),
    WALLET_VERIFICATION_UNAVAILABLE("AUC_032", HttpStatus.SERVICE_UNAVAILABLE, "Không thể xác thực số dư Ví Nexus lúc này, vui lòng thử lại sau");

    private final String code;
    private final HttpStatus status;
    private final String msg;

    AuctionErrorCode(String code, HttpStatus status, String msg) {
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
