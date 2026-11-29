package com.nexus.auction.interfaces.rest;

import com.nexus.auction.application.dto.AuctionDepositResponse;
import com.nexus.auction.application.dto.AuctionSettlementResponse;
import com.nexus.auction.application.dto.BidHistoryItemResponse;
import com.nexus.auction.application.dto.BidResult;
import com.nexus.auction.application.dto.BuyerAuctionDetailResponse;
import com.nexus.auction.application.dto.BuyerAuctionSummaryResponse;
import com.nexus.auction.application.dto.PageResponse;
import com.nexus.auction.application.dto.PlaceBidCommand;
import com.nexus.auction.application.port.in.AuctionDepositUseCase;
import com.nexus.auction.application.port.in.BuyerAuctionUseCase;
import com.nexus.auction.application.port.in.BuyerBidUseCase;
import com.nexus.auction.application.port.in.PlaceBidUseCase;
import com.nexus.auction.domain.model.AuctionSlugGenerator;
import com.nexus.auction.interfaces.rest.dto.PlaceBidRequest;
import com.nexus.common.api.ApiResponse;
import com.nexus.common.exception.BusinessException;
import com.nexus.common.exception.ErrorCode;
import com.nexus.common.logging.TraceIdFilter;
import com.nexus.common.security.CurrentUser;
import jakarta.validation.Valid;
import java.util.Locale;
import java.util.UUID;
import org.slf4j.MDC;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/auctions")
public class AuctionController {

    private final PlaceBidUseCase placeBid;
    private final BuyerAuctionUseCase buyerAuctionUseCase;
    private final BuyerBidUseCase buyerBidUseCase;
    private final AuctionDepositUseCase depositUseCase;

    public AuctionController(PlaceBidUseCase placeBid) {
        this(placeBid, null, null, null);
    }

    public AuctionController(
            PlaceBidUseCase placeBid,
            BuyerAuctionUseCase buyerAuctionUseCase,
            BuyerBidUseCase buyerBidUseCase
    ) {
        this(placeBid, buyerAuctionUseCase, buyerBidUseCase, null);
    }

    @Autowired
    public AuctionController(
            PlaceBidUseCase placeBid,
            BuyerAuctionUseCase buyerAuctionUseCase,
            BuyerBidUseCase buyerBidUseCase,
            @Autowired(required = false) AuctionDepositUseCase depositUseCase
    ) {
        this.placeBid = placeBid;
        this.buyerAuctionUseCase = buyerAuctionUseCase;
        this.buyerBidUseCase = buyerBidUseCase;
        this.depositUseCase = depositUseCase;
    }

    @GetMapping
    public ApiResponse<PageResponse<BuyerAuctionSummaryResponse>> listAuctions(
            @RequestParam(required = false) String status,
            @RequestParam(required = false) String q,
            @RequestParam(required = false) String keyword,
            @RequestParam(required = false) String category,
            @RequestParam(required = false, defaultValue = "TIME_REMAINING") String sort,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "12") int size,
            Authentication auth
    ) {
        String effectiveKeyword = (q != null && !q.isBlank()) ? q : keyword;
        UUID viewerId = extractViewerId(auth);
        boolean isAdmin = extractIsAdmin(auth);

        PageResponse<BuyerAuctionSummaryResponse> response = buyerAuctionUseCase.listDiscoveryAuctions(
                status,
                effectiveKeyword,
                sort,
                viewerId,
                isAdmin,
                page,
                size
        );
        return ApiResponse.ok(response, MDC.get(TraceIdFilter.MDC_KEY));
    }

    @GetMapping("/by-slug/{slug}")
    public ApiResponse<BuyerAuctionDetailResponse> getAuctionDetailBySlug(
            @PathVariable String slug,
            Authentication auth
    ) {
        String normalized = slug != null ? slug.trim().toLowerCase(Locale.ROOT) : "";
        if (!AuctionSlugGenerator.isValidSlug(normalized)) {
            throw invalidIdentifierException(slug);
        }
        UUID viewerId = extractViewerId(auth);
        boolean isAdmin = extractIsAdmin(auth);

        BuyerAuctionDetailResponse response = buyerAuctionUseCase.getAuctionDetailBySlug(normalized, viewerId, isAdmin);
        return ApiResponse.ok(response, MDC.get(TraceIdFilter.MDC_KEY));
    }

    @GetMapping("/{idOrSlug}")
    public ApiResponse<BuyerAuctionDetailResponse> getAuctionDetail(
            @PathVariable String idOrSlug,
            Authentication auth
    ) {
        String trimmed = idOrSlug != null ? idOrSlug.trim() : "";
        UUID viewerId = extractViewerId(auth);
        boolean isAdmin = extractIsAdmin(auth);

        UUID parsedUuid = tryParseUuid(trimmed);
        if (parsedUuid != null) {
            BuyerAuctionDetailResponse response = buyerAuctionUseCase.getAuctionDetail(parsedUuid, viewerId, isAdmin);
            return ApiResponse.ok(response, MDC.get(TraceIdFilter.MDC_KEY));
        }

        String normalized = trimmed.toLowerCase(Locale.ROOT);
        if (AuctionSlugGenerator.isValidSlug(normalized)) {
            BuyerAuctionDetailResponse response = buyerAuctionUseCase.getAuctionDetailBySlug(normalized, viewerId, isAdmin);
            return ApiResponse.ok(response, MDC.get(TraceIdFilter.MDC_KEY));
        }

        throw invalidIdentifierException(idOrSlug);
    }

    private static UUID tryParseUuid(String value) {
        if (value == null || value.length() != 36) {
            return null;
        }
        try {
            return UUID.fromString(value);
        } catch (IllegalArgumentException ex) {
            return null;
        }
    }

    private static BusinessException invalidIdentifierException(String raw) {
        return new BusinessException(new ErrorCode() {
            @Override
            public String code() {
                return "COMMON_VALIDATION";
            }

            @Override
            public HttpStatus status() {
                return HttpStatus.BAD_REQUEST;
            }

            @Override
            public String defaultMessage() {
                return "Định danh phiên đấu giá không hợp lệ: " + raw;
            }
        });
    }

    @PostMapping("/{auctionId}/bids")
    @ResponseStatus(HttpStatus.CREATED)
    public ApiResponse<BidResult> placeBid(
            @PathVariable UUID auctionId,
            @RequestHeader(value = "Idempotency-Key", required = false) String idempotencyKey,
            @Valid @RequestBody PlaceBidRequest body,
            Authentication auth
    ) {
        UUID bidderId = CurrentUser.id(auth);
        BidResult result = placeBid.placeBid(new PlaceBidCommand(auctionId, bidderId, body.amount(), idempotencyKey));
        return ApiResponse.ok(result, MDC.get(TraceIdFilter.MDC_KEY));
    }

    @GetMapping("/{id}/bids")
    public ApiResponse<PageResponse<BidHistoryItemResponse>> getAuctionBids(
            @PathVariable UUID id,
            @RequestParam(required = false, defaultValue = "AMOUNT_DESC") String sort,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size,
            Authentication auth
    ) {
        UUID viewerId = extractViewerId(auth);
        boolean isAdmin = extractIsAdmin(auth);

        PageResponse<BidHistoryItemResponse> response = buyerBidUseCase.getAuctionBidHistory(
                id,
                viewerId,
                isAdmin,
                sort,
                page,
                size
        );
        return ApiResponse.ok(response, MDC.get(TraceIdFilter.MDC_KEY));
    }

    @GetMapping("/{id}/settlement")
    public ApiResponse<AuctionSettlementResponse> getAuctionSettlement(
            @PathVariable UUID id,
            Authentication auth
    ) {
        UUID viewerId = extractViewerId(auth);
        boolean isAdmin = extractIsAdmin(auth);

        AuctionSettlementResponse response = buyerAuctionUseCase.getAuctionSettlement(id, viewerId, isAdmin);
        return ApiResponse.ok(response, MDC.get(TraceIdFilter.MDC_KEY));
    }

    @PostMapping("/{id}/deposits")
    @ResponseStatus(HttpStatus.CREATED)
    public ApiResponse<AuctionDepositResponse> placeDeposit(
            @PathVariable UUID id,
            Authentication auth
    ) {
        UUID bidderId = CurrentUser.id(auth);
        AuctionDepositResponse response = depositUseCase.placeDeposit(bidderId, id);
        return ApiResponse.ok("Đặt cọc thành công", response, MDC.get(TraceIdFilter.MDC_KEY));
    }

    @GetMapping("/{id}/deposits/me")
    public ApiResponse<AuctionDepositResponse> getMyDeposit(
            @PathVariable UUID id,
            Authentication auth
    ) {
        UUID bidderId = CurrentUser.id(auth);
        AuctionDepositResponse response = depositUseCase.getMyDeposit(bidderId, id);
        return ApiResponse.ok("Lấy trạng thái đặt cọc thành công", response, MDC.get(TraceIdFilter.MDC_KEY));
    }

    private UUID extractViewerId(Authentication auth) {
        if (auth == null || !auth.isAuthenticated() || !(auth.getPrincipal() instanceof Jwt)) {
            return null;
        }
        return CurrentUser.id(auth);
    }

    private boolean extractIsAdmin(Authentication auth) {
        if (auth == null || !auth.isAuthenticated()) {
            return false;
        }
        if (CurrentUser.isAdmin(auth)) {
            return true;
        }
        return auth.getAuthorities() != null && auth.getAuthorities().stream()
                .anyMatch(a -> "ROLE_ADMIN".equalsIgnoreCase(a.getAuthority()));
    }
}
