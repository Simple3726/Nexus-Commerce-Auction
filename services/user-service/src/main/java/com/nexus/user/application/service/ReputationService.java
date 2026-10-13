package com.nexus.user.application.service;

import com.nexus.user.application.dto.*;

import java.util.UUID;

public interface ReputationService {

    UserReputationSummaryResponse getReputationSummary(UUID userId);

    void ratePartner(UUID reviewerId, RateUserRequest request);

    void adjustReputation(UUID adminId, UUID targetUserId, AdjustReputationRequest request);

    StoreReviewsResponse getSellerReviews(UUID sellerId, int page, int limit);
}
