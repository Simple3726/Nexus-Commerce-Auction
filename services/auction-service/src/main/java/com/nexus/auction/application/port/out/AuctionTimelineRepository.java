package com.nexus.auction.application.port.out;

import java.time.Instant;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;

public interface AuctionTimelineRepository {
    Page<Entry> find(UUID auctionId, String type, Pageable pageable);

    record Entry(UUID id, String type, Instant recordedAt, String actorId, String reason, String orderId) {}
}
