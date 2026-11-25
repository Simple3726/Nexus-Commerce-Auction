package com.nexus.auction.application.port.out;

import com.nexus.auction.application.dto.AuctionBidsPageSnapshot;
import com.nexus.auction.application.dto.AuctionRoomPublicSnapshot;
import java.util.Optional;
import java.util.UUID;

/**
 * Output port cho cache đọc ngắn hạn phòng đấu giá (TTL 2–5 giây trên Redis).
 * Mọi thao tác đều phải fail-safe: khi Redis tạm gián đoạn thì trả về empty / bỏ qua lỗi
 * để ứng dụng fallback an toàn về PostgreSQL.
 */
public interface AuctionRoomCache {

    Optional<AuctionRoomPublicSnapshot> getPublicSnapshot(UUID auctionId);

    void putPublicSnapshot(UUID auctionId, AuctionRoomPublicSnapshot snapshot);

    Optional<AuctionBidsPageSnapshot> getBidsPage(UUID auctionId, String sortKey, int page, int size);

    void putBidsPage(UUID auctionId, String sortKey, int page, int size, AuctionBidsPageSnapshot snapshot);

    Optional<String> getDepositStatus(UUID auctionId, UUID viewerId);

    void putDepositStatus(UUID auctionId, UUID viewerId, String depositStatus);

    void evictDepositStatus(UUID auctionId, UUID viewerId);

    /**
     * Chủ động xóa toàn bộ cache đọc của phiên đấu giá ngay khi có thay đổi trạng thái/giá
     * (placeBid, settle, activate, cancel, update, payment timeout, inbox status change).
     */
    void evict(UUID auctionId);
}
