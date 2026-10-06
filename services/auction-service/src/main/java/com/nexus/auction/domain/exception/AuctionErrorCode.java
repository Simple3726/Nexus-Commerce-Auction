package com.nexus.auction.domain.exception;

import com.nexus.common.exception.ErrorCode;
import org.springframework.http.HttpStatus;

public enum AuctionErrorCode implements ErrorCode {
    AUCTION_NOT_FOUND("AUC_001", HttpStatus.NOT_FOUND, "Không tìm thấy phiên đấu giá"),
    AUCTION_NOT_ACTIVE("AUC_002", HttpStatus.CONFLICT, "Phiên đấu giá không ở trạng thái đang diễn ra"),
    BID_TOO_LOW("AUC_003", HttpStatus.UNPROCESSABLE_ENTITY, "Giá đặt thấp hơn mức tối thiểu"),
    SELLER_CANNOT_BID("AUC_004", HttpStatus.FORBIDDEN, "Người bán không được đặt giá phiên của mình"),
    CONCURRENT_BID("AUC_005", HttpStatus.CONFLICT, "Có lượt đặt giá khác vừa xảy ra, vui lòng thử lại");

    private final String code;
    private final HttpStatus status;
    private final String msg;

    AuctionErrorCode(String code, HttpStatus status, String msg) {
        this.code = code; this.status = status; this.msg = msg;
    }
    @Override public String code() { return code; }
    @Override public HttpStatus status() { return status; }
    @Override public String defaultMessage() { return msg; }
}
