package com.nexus.user.application.service;

import com.nexus.user.application.dto.*;

import java.util.UUID;

public interface ReputationService {

    UserReputationSummaryResponse getReputationSummary(UUID userId);

    void ratePartner(UUID reviewerId, RateUserRequest request);

    void adjustReputation(UUID adminId, UUID targetUserId, AdjustReputationRequest request);

    boolean applyAuctionTimeoutPenalty(UUID userId, int penaltyPoints, String auctionId, String reason);

    StoreReviewsResponse getSellerReviews(UUID sellerId, int page, int limit);
}
