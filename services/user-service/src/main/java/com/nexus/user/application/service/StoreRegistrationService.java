package com.nexus.user.application.service;

import com.nexus.user.application.dto.*;

import java.util.UUID;

/**
 * Service xử lý đăng ký mở gian hàng (Buyer -> Seller) và quy trình phê duyệt của Admin.
 */
public interface StoreRegistrationService {

    /** Buyer nộp hồ sơ mở gian hàng */
    StoreRegistrationResponse submitRegistration(UUID userId, StoreRegistrationRequest request);

    /** Buyer nộp lại hồ sơ sau khi bị từ chối */
    StoreRegistrationResponse resubmitRegistration(UUID userId, StoreRegistrationRequest request);

    /** Buyer tra cứu trạng thái hồ sơ mở gian hàng */
    StoreRegistrationStatusResponse getRegistrationStatus(UUID userId);

    /** Admin tra cứu danh sách đơn đăng ký có lọc và phân trang */
    AdminStoreRegistrationPageResponse listRegistrations(String keyword, String status, int page, int limit);

    /** Admin xem chi tiết 1 đơn đăng ký */
    AdminStoreRegistrationDetailResponse getRegistrationDetail(UUID registrationId);

    /** Admin phê duyệt đơn đăng ký -> nâng role user thành SELLER */
    StoreRegistrationResponse approveRegistration(UUID adminId, UUID registrationId);

    /** Admin từ chối đơn đăng ký kèm lý do */
    StoreRegistrationResponse rejectRegistration(UUID adminId, UUID registrationId, String reason);
}

