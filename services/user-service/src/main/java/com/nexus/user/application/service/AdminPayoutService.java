package com.nexus.user.application.service;

import com.nexus.user.application.dto.AdminReviewPayoutRequest;
import com.nexus.user.application.dto.PayoutResponse;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;

import java.util.UUID;

public interface AdminPayoutService {

    Page<PayoutResponse> getPayoutRequests(String status, Pageable pageable);

    PayoutResponse getPayoutById(UUID payoutId);

    PayoutResponse reviewPayout(UUID adminId, UUID payoutId, AdminReviewPayoutRequest request);
}

