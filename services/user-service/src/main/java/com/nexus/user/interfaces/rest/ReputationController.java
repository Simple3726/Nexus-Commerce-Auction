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
    @Operation(summary = "Xem tổng quan uy tín người bán / người mua", description = "Lấy điểm uy tín, cấp bậc uy tín (Trust Level) và tổng số lượt đánh giá")
    public ApiResponse<UserReputationSummaryResponse> getReputation(@PathVariable UUID id) {
        UserReputationSummaryResponse response = reputationService.getReputationSummary(id);
        return ApiResponse.ok(response, MDC.get(TraceIdFilter.MDC_KEY));
    }

    @PostMapping("/users/reputation/rate")
    @Operation(summary = "Đánh giá đối tác giao dịch", description = "Đánh giá 1-5 sao và nhận xét đối tác sau khi đơn hàng hoàn tất hoặc phiên đấu giá kết thúc")
    public ApiResponse<Void> ratePartner(
            Authentication auth,
            @Valid @RequestBody RateUserRequest request) {
        UUID reviewerId = CurrentUser.id(auth);
        reputationService.ratePartner(reviewerId, request);
        return ApiResponse.okMsg("Rating submitted successfully", MDC.get(TraceIdFilter.MDC_KEY));
    }

    @PostMapping("/admin/users/{id}/reputation/adjust")
    @Operation(summary = "Điều chỉnh điểm uy tín thủ công (Admin)", description = "Quản trị viên điều chỉnh tăng/giảm điểm uy tín người dùng kèm lý do và ghi nhận audit log")
    public ApiResponse<Void> adjustReputation(
            Authentication auth,
            @PathVariable UUID id,
            @Valid @RequestBody AdjustReputationRequest request) {
        UUID adminId = CurrentUser.id(auth);
        reputationService.adjustReputation(adminId, id, request);
        return ApiResponse.okMsg("Reputation adjusted successfully", MDC.get(TraceIdFilter.MDC_KEY));
    }

    @GetMapping("/seller/reviews")
    @Operation(summary = "Xem đánh giá và uy tín cửa hàng", description = "Seller xem tổng quan uy tín cửa hàng cùng danh sách đánh giá phân trang")
    public ApiResponse<StoreReviewsResponse> getSellerReviews(
            Authentication auth,
            @RequestParam(defaultValue = "1") int page,
            @RequestParam(defaultValue = "10") int limit) {
        UUID sellerId = CurrentUser.id(auth);
        StoreReviewsResponse response = reputationService.getSellerReviews(sellerId, page, limit);
        return ApiResponse.ok("Store reviews and reputation retrieved successfully", response, MDC.get(TraceIdFilter.MDC_KEY));
    }
}
