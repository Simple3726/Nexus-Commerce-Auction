package com.nexus.commerce.domain.model;

public enum OrderStatus {
    PENDING_PAYMENT("Chờ thanh toán"),
    PAID("Đã thanh toán – chờ xác nhận"),
    CONFIRMED("Đã xác nhận – chờ tạo vận đơn"),
    PROCESSING("Đang chuẩn bị hàng – chờ GHN lấy"),
    SHIPPED("Đang giao hàng"),
    DELIVERED("Đã giao thành công"),
    CANCELLED("Đã hủy"),
    REFUNDED("Đã hoàn tiền");

    private final String labelVi;

    OrderStatus(String labelVi) {
        this.labelVi = labelVi;
    }

    public String getLabelVi() {
        return labelVi;
    }
}
