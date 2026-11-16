package com.nexus.auction.application.port.out;

import com.nexus.auction.application.dto.AuctionRealtimeUpdate;

public interface AuctionRealtimePublisher {
    void publishAuctionUpdate(AuctionRealtimeUpdate update);
}
