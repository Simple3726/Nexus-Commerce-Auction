package com.nexus.notification.domain.model;

/**
 * Phân định phạm vi đối tượng nhận thông báo theo SRS và Kiến trúc hệ thống.
 * BUYER: Thông báo dành cho người mua (mua hàng, tham gia đấu giá, giỏ hàng...)
 * SELLER: Thông báo dành cho người bán / chủ cửa hàng (đơn hàng mới, kết thúc phiên, kiểm duyệt shop...)
 * ADMIN: Thông báo dành cho quản trị viên (yêu cầu mở shop, kiểm duyệt danh mục...)
 * SYSTEM: Thông báo bảo mật hệ thống cá nhân (OTP, đổi mật khẩu, chào mừng...)
 */
public enum NotificationAudience {
    BUYER,
    SELLER,
    ADMIN,
    SYSTEM
}
