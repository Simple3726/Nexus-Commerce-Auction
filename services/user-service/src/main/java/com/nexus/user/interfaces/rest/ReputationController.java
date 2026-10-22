package com.nexus.user.interfaces.rest;

import com.nexus.common.api.ApiResponse;
import com.nexus.common.logging.TraceIdFilter;
import com.nexus.common.security.CurrentUser;
import com.nexus.user.application.dto.*;
import com.nexus.user.application.service.ReputationService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.slf4j.MDC;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.UUID;

@RestController
@RequestMapping("/api/v1")
@RequiredArgsConstructor
@Tag(name = "Reputation & Reviews", description = "Reputation, Rating & Store Reviews Management APIs (SRS 3.1.2, UC-US-16..22)")
public class ReputationController {

    private final ReputationService reputationService;

    @GetMapping("/users/{id}/reputation")
    @Operation(summary = "Get buyer/seller reputation overview", description = "Retrieve reputation score, trust level and total review counts")
    public ApiResponse<UserReputationSummaryResponse> getReputation(@PathVariable UUID id) {
        UserReputationSummaryResponse response = reputationService.getReputationSummary(id);
        return ApiResponse.ok(response, MDC.get(TraceIdFilter.MDC_KEY));
    }

    @PostMapping("/users/reputation/rate")
    @Operation(summary = "Rate transaction partner", description = "Submit 1-5 star rating and comment for transaction partner after order or auction completion")
    public ApiResponse<Void> ratePartner(
            Authentication auth,
            @Valid @RequestBody RateUserRequest request) {
        UUID reviewerId = CurrentUser.id(auth);
        reputationService.ratePartner(reviewerId, request);
        return ApiResponse.okMsg("Rating submitted successfully", MDC.get(TraceIdFilter.MDC_KEY));
    }

    @PostMapping("/admin/users/{id}/reputation/adjust")
    @Operation(summary = "Manually adjust user reputation (Admin)", description = "Administrator manually adjusts user reputation score with reason and audit log")
    public ApiResponse<Void> adjustReputation(
            Authentication auth,
            @PathVariable UUID id,
            @Valid @RequestBody AdjustReputationRequest request) {
        UUID adminId = CurrentUser.id(auth);
        reputationService.adjustReputation(adminId, id, request);
        return ApiResponse.okMsg("Reputation adjusted successfully", MDC.get(TraceIdFilter.MDC_KEY));
    }

    @GetMapping("/seller/reviews")
    @Operation(summary = "View store reputation and reviews", description = "Seller views store reputation overview and paginated reviews list")
    public ApiResponse<StoreReviewsResponse> getSellerReviews(
            Authentication auth,
            @RequestParam(defaultValue = "1") int page,
            @RequestParam(defaultValue = "10") int limit) {
        UUID sellerId = CurrentUser.id(auth);
        StoreReviewsResponse response = reputationService.getSellerReviews(sellerId, page, limit);
        return ApiResponse.ok("Store reviews and reputation retrieved successfully", response, MDC.get(TraceIdFilter.MDC_KEY));
    }
}
