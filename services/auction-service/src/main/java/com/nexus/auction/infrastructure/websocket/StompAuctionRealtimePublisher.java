package com.nexus.auction.infrastructure.websocket;

import com.nexus.auction.application.dto.AuctionRealtimeUpdate;
import com.nexus.auction.application.port.out.AuctionRealtimePublisher;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Component;

@Component
public class StompAuctionRealtimePublisher implements AuctionRealtimePublisher {

    private static final Logger log = LoggerFactory.getLogger(StompAuctionRealtimePublisher.class);

    private final SimpMessagingTemplate messagingTemplate;

    public StompAuctionRealtimePublisher(SimpMessagingTemplate messagingTemplate) {
        this.messagingTemplate = messagingTemplate;
    }

    @Override
    public void publishAuctionUpdate(AuctionRealtimeUpdate update) {
        if (update == null || update.auctionId() == null) {
            return;
        }
        String destination = "/topic/auctions/" + update.auctionId();
        try {
            messagingTemplate.convertAndSend(destination, update);
        } catch (Exception ex) {
            log.warn("Failed to push WebSocket update to {}: {}", destination, ex.getMessage());
        }
    }
}
