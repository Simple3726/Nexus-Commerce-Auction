package com.nexus.commerce.application.service;

import com.nexus.commerce.application.dto.PaymentDetailResponse;
import com.nexus.commerce.application.dto.PaymentInitiateRequest;
import com.nexus.commerce.application.dto.PaymentInitiateResponse;

import java.util.UUID;

public interface PaymentService {

    /**
     * Khởi tạo phiên thanh toán cho đơn hàng.
     * Áp dụng Single Pending Payment Rule (hủy payment PENDING cũ nếu có khi retry).
     * Tăng attempt_no (1..3) và sinh provider_ref theo định dạng {orderNumber}_A{attemptNo}.
     *
     * @param request       Dữ liệu yêu cầu thanh toán (orderId, provider)
     * @param currentUserId ID người dùng hiện tại (lấy từ JWT token để bảo đảm quyền sở hữu)
     * @param clientIp      Địa chỉ IP của người dùng
     * @return Thông tin phiên thanh toán gồm URL chuyển hướng sang cổng VNPAY
     */
    PaymentInitiateResponse initiatePayment(PaymentInitiateRequest request, UUID currentUserId, String clientIp);

    /**
     * Lấy chi tiết thông tin thanh toán theo paymentId.
     */
    PaymentDetailResponse getPaymentById(UUID paymentId, UUID currentUserId);

    /**
     * Lấy chi tiết lượt thanh toán mới nhất của một đơn hàng.
     */
    PaymentDetailResponse getLatestPaymentByOrderId(UUID orderId, UUID currentUserId);
}

