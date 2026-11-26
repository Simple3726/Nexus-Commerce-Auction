package com.nexus.auction.interfaces.rest;

import com.nexus.auction.application.dto.AdminAuctionSummaryDto;
import com.nexus.auction.application.dto.AuctionResponse;
import com.nexus.auction.application.dto.PageResponse;
import com.nexus.auction.application.port.in.AdminAuctionUseCase;
import com.nexus.auction.domain.model.AuctionStatus;
import com.nexus.auction.domain.model.VisibilityType;
import com.nexus.auction.interfaces.rest.dto.CancelAuctionRequest;
import com.nexus.common.api.ApiResponse;
import com.nexus.common.logging.TraceIdFilter;
import com.nexus.common.security.CurrentUser;
import jakarta.validation.Valid;
import java.util.UUID;
import org.slf4j.MDC;
import org.springframework.data.domain.PageRequest;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/admin/auctions")
public class AdminAuctionController {

    private final AdminAuctionUseCase adminService;

    public AdminAuctionController(AdminAuctionUseCase adminService) {
        this.adminService = adminService;
    }

    /**
     * Admin giám sát toàn bộ phiên đấu giá trên hệ thống (kèm audit cancellation và restricted).
     */
    @GetMapping
    public ApiResponse<PageResponse<AuctionResponse>> listAdminAuctions(
            @RequestParam(required = false) AuctionStatus status,
            @RequestParam(name = "seller_id", required = false) UUID sellerId,
            @RequestParam(required = false) VisibilityType visibility,
            @RequestParam(required = false) String keyword,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "10") int size
    ) {
        PageResponse<AuctionResponse> response = adminService.listAdminAuctions(
                status,
                sellerId,
                visibility,
                keyword,
                PageRequest.of(Math.max(0, page), Math.max(1, size))
        );
        return ApiResponse.ok(response, MDC.get(TraceIdFilter.MDC_KEY));
    }

    /**
     * Thống kê tổng hợp toàn DB cho Admin Dashboard & Admin Auction Management.
     */
    @GetMapping("/stats")
    public ApiResponse<AdminAuctionSummaryDto> getAdminAuctionStats(
            @RequestParam(name = "seller_id", required = false) UUID sellerId,
            @RequestParam(required = false) VisibilityType visibility,
            @RequestParam(required = false) String keyword
    ) {
        AdminAuctionSummaryDto stats = adminService.getAdminAuctionStats(sellerId, visibility, keyword);
        return ApiResponse.ok(stats, MDC.get(TraceIdFilter.MDC_KEY));
    }

    /**
     * UC-AUC-06: Admin cưỡng chế hủy phiên đấu giá khẩn cấp (SCHEDULED, ACTIVE, SETTLED).
     * Hỗ trợ cả /force-cancel (theo SRS Jira) và /cancel (alias cho Frontend).
     */
    @PostMapping({"/{id}/force-cancel", "/{id}/cancel"})
    public ApiResponse<AuctionResponse> forceCancelAuction(
            @PathVariable UUID id,
            @Valid @RequestBody CancelAuctionRequest body,
            Authentication auth
    ) {
        UUID adminId = CurrentUser.id(auth);
        AuctionResponse response = adminService.forceCancelAuction(adminId, id, body.reason());
        return ApiResponse.ok("Cưỡng chế hủy phiên đấu giá thành công", response, MDC.get(TraceIdFilter.MDC_KEY));
    }
}
