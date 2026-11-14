package com.nexus.commerce.application.service;

import com.nexus.commerce.application.dto.PaymentReturnResponse;
import com.nexus.commerce.application.dto.VnPayIpnResponse;

import java.util.Map;

public interface PaymentWebhookService {

    /**
     * Xử lý Webhook IPN từ cổng VNPAY theo cơ chế đồng bộ trong một Local ACID Transaction (< 15ms).
     * Áp dụng khóa phân tán Redis SETNX ngắn hạn (15-30s) với catch-block eviction.
     * Đối chiếu số tiền (vnp_Amount / 100 == payment.amount) và trả đúng mã phản hồi JSON chuẩn VNPAY:
     * - 00: Confirm Success
     * - 01: Order not found
     * - 02: Order already confirmed
     * - 04: Invalid Amount
     * - 97: Invalid Checksum
     * - 99: Unknown Error
     */
    VnPayIpnResponse handleVnPayIpn(Map<String, String> queryParams);

    /**
     * Xử lý Return URL khi trình duyệt của người dùng được VNPAY chuyển hướng về.
     * TUYỆT ĐỐI READ-ONLY: Không thực hiện bất kỳ cập nhật nào vào Database tại đây.
     */
    PaymentReturnResponse handleVnPayReturn(Map<String, String> queryParams);
}

