package com.nexus.auction.application.port.out;

import java.util.Collection;
import java.util.Map;
import java.util.UUID;

/**
 * Port kết nối tới User Service để lấy tên hiển thị cửa hàng / người bán theo batch.
 */
public interface SellerProfilePort {

    default Map<UUID, String> getSellerNamesByIds(Collection<UUID> sellerIds) {
        return Map.of();
    }
}
