package com.nexus.auction.interfaces.rest;

import com.nexus.auction.application.dto.BidResult;
import com.nexus.auction.application.dto.PlaceBidCommand;
import com.nexus.auction.application.port.in.PlaceBidUseCase;
import com.nexus.auction.interfaces.rest.dto.PlaceBidRequest;
import com.nexus.common.api.ApiResponse;
import com.nexus.common.logging.TraceIdFilter;
import com.nexus.common.security.CurrentUser;
import jakarta.validation.Valid;
import java.util.UUID;
import org.slf4j.MDC;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/auctions")
public class AuctionController {
    private final PlaceBidUseCase placeBid;

    public AuctionController(PlaceBidUseCase placeBid) { this.placeBid = placeBid; }

    @PostMapping("/{auctionId}/bids")
    @ResponseStatus(HttpStatus.CREATED)
    public ApiResponse<BidResult> placeBid(@PathVariable UUID auctionId,
                                           @RequestHeader("Idempotency-Key") String idempotencyKey,
                                           @Valid @RequestBody PlaceBidRequest body,
                                           Authentication auth) {
        var result = placeBid.placeBid(new PlaceBidCommand(auctionId, CurrentUser.id(auth), body.amount(), idempotencyKey));
        return ApiResponse.ok(result, MDC.get(TraceIdFilter.MDC_KEY));
    }
    // TODO: GET /{id}, GET /, POST / (create), POST /{id}/cancel, GET /{id}/bids (UC-AUC-01..07)
}
