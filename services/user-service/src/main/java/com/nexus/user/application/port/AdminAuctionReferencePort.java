package com.nexus.user.application.port;

import java.util.UUID;

public interface AdminAuctionReferencePort {
    boolean exists(UUID auctionId, String accessToken);
}
