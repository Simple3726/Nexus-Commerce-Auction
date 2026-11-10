package com.nexus.auction.interfaces.rest;

import com.nexus.auction.application.dto.PageResponse;
import com.nexus.auction.application.dto.UserBidItemResponse;
import com.nexus.auction.application.port.in.BuyerBidUseCase;
import com.nexus.auction.domain.model.BidStatus;
import com.nexus.common.api.ApiResponse;
import com.nexus.common.logging.TraceIdFilter;
import com.nexus.common.security.CurrentUser;
import java.util.UUID;
import org.slf4j.MDC;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/users/me")
public class UserBidController {

    private final BuyerBidUseCase buyerBidUseCase;

    public UserBidController(BuyerBidUseCase buyerBidUseCase) {
        this.buyerBidUseCase = buyerBidUseCase;
    }

    @GetMapping("/bids")
    public ApiResponse<PageResponse<UserBidItemResponse>> getMyBids(
            @RequestParam(required = false) BidStatus status,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "10") int size,
            Authentication auth
    ) {
        UUID currentUserId = CurrentUser.id(auth);
        PageResponse<UserBidItemResponse> response = buyerBidUseCase.getUserBids(currentUserId, status, page, size);
        return ApiResponse.ok(response, MDC.get(TraceIdFilter.MDC_KEY));
    }
}

