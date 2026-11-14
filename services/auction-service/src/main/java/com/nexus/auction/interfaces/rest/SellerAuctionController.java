package com.nexus.auction.interfaces.rest;

import com.nexus.auction.application.dto.AuctionResponse;
import com.nexus.auction.application.dto.CreateSellerAuctionCommand;
import com.nexus.auction.application.dto.PageResponse;
import com.nexus.auction.application.dto.SellerDashboardDto;
import com.nexus.auction.application.dto.UpdateSellerAuctionCommand;
import com.nexus.auction.application.port.in.SellerAuctionUseCase;
import com.nexus.auction.domain.model.AuctionStatus;
import com.nexus.auction.interfaces.rest.dto.CancelAuctionRequest;
import com.nexus.auction.interfaces.rest.dto.CreateAuctionRequest;
import com.nexus.auction.interfaces.rest.dto.UpdateAuctionRequest;
import com.nexus.common.api.ApiResponse;
import com.nexus.common.logging.TraceIdFilter;
import com.nexus.common.security.CurrentUser;
import jakarta.validation.Valid;
import java.util.UUID;
import org.slf4j.MDC;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/seller")
public class SellerAuctionController {

    private final SellerAuctionUseCase sellerService;

    public SellerAuctionController(SellerAuctionUseCase sellerService) {
        this.sellerService = sellerService;
    }

    /**
     * UC-AUC-01: Seller tạo phiên đấu giá mới.
     */
    @PostMapping("/auctions")
    @ResponseStatus(HttpStatus.CREATED)
    public ApiResponse<AuctionResponse> createAuction(
            @Valid @RequestBody CreateAuctionRequest body,
            Authentication auth
    ) {
        UUID sellerId = CurrentUser.id(auth);
        var cmd = new CreateSellerAuctionCommand(
                body.productId(),
                body.skuId(),
                body.startingPrice(),
                body.bidIncrement(),
                body.visibility(),
                body.startTime(),
                body.endTime(),
                body.productName(),
                body.imageUrl(),
                body.allowedBidderIds(),
                body.buyNowPrice(),
                body.reservePrice(),
                body.depositRequired(),
                body.depositAmount(),
                body.inspectionCertificate()
        );
        AuctionResponse response = sellerService.createAuction(sellerId, cmd);
        return ApiResponse.ok("Tạo phiên đấu giá thành công", response, MDC.get(TraceIdFilter.MDC_KEY));
    }

    /**
     * UC-AUC-05: Seller cập nhật cấu hình trước khi phiên bắt đầu (status == SCHEDULED, bid_count == 0).
     */
    @PutMapping("/auctions/{id}")
    public ApiResponse<AuctionResponse> updateAuction(
            @PathVariable UUID id,
            @Valid @RequestBody UpdateAuctionRequest body,
            Authentication auth
    ) {
        UUID sellerId = CurrentUser.id(auth);
        var cmd = new UpdateSellerAuctionCommand(
                body.startingPrice(),
                body.bidIncrement(),
                body.startTime(),
                body.endTime(),
                body.visibility(),
                body.allowedBidderIds(),
                body.buyNowPrice(),
                body.reservePrice(),
                body.depositRequired(),
                body.depositAmount(),
                body.inspectionCertificate()
        );
        AuctionResponse response = sellerService.updateAuction(sellerId, id, cmd);
        return ApiResponse.ok("Cập nhật phiên đấu giá thành công", response, MDC.get(TraceIdFilter.MDC_KEY));
    }

    /**
     * UC-AUC-06: Seller hủy phiên đấu giá khi chưa có ai đặt giá (bid_count == 0).
     */
    @PostMapping("/auctions/{id}/cancel")
    public ApiResponse<AuctionResponse> cancelAuction(
            @PathVariable UUID id,
            @Valid @RequestBody CancelAuctionRequest body,
            Authentication auth
    ) {
        UUID sellerId = CurrentUser.id(auth);
        AuctionResponse response = sellerService.cancelAuction(sellerId, id, body.reason());
        return ApiResponse.ok("Hủy phiên đấu giá thành công", response, MDC.get(TraceIdFilter.MDC_KEY));
    }

    /**
     * Seller xem danh sách phiên đấu giá của chính mình (hỗ trợ phân trang, lọc theo status và keyword).
     */
    @GetMapping("/auctions")
    public ApiResponse<PageResponse<AuctionResponse>> listSellerAuctions(
            @RequestParam(required = false) AuctionStatus status,
            @RequestParam(required = false) String keyword,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "10") int size,
            Authentication auth
    ) {
        UUID sellerId = CurrentUser.id(auth);
        PageResponse<AuctionResponse> response = sellerService.listSellerAuctions(
                sellerId,
                status,
                keyword,
                PageRequest.of(Math.max(0, page), Math.max(1, size))
        );
        return ApiResponse.ok(response, MDC.get(TraceIdFilter.MDC_KEY));
    }

    /**
     * Thống kê KPI phiên đấu giá dành cho Seller Dashboard.
     */
    @GetMapping("/dashboard")
    public ApiResponse<SellerDashboardDto> getSellerDashboard(Authentication auth) {
        UUID sellerId = CurrentUser.id(auth);
        SellerDashboardDto response = sellerService.getSellerDashboard(sellerId);
        return ApiResponse.ok(response, MDC.get(TraceIdFilter.MDC_KEY));
    }
}
