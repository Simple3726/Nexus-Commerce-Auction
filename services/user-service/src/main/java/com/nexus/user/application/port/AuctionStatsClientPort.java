package com.nexus.user.application.port;

import java.util.Optional;
import java.util.UUID;

/**
 * Port for querying authoritative user auction participation and finalized win statistics
 * from {@code auction-service}.
 */
public interface AuctionStatsClientPort {

    record UserAuctionStatsSnapshot(
            UUID userId,
            int auctionsWon,
            int totalAuctionsJoined,
            boolean available
    ) {
    }

    /**
     * Returns live auction stats when {@code auction-service} is reachable,
     * or {@link Optional#empty()} when the downstream service is unreachable or failed.
     */
    Optional<UserAuctionStatsSnapshot> getUserAuctionStats(UUID userId);
}
