package com.nexus.auction.interfaces.rest;

import com.nexus.auction.application.dto.AuctionInquiryResponse;
import com.nexus.auction.application.dto.PageResponse;
import com.nexus.auction.application.port.in.AuctionInquiryUseCase;
import com.nexus.auction.domain.exception.AuctionErrorCode;
import com.nexus.auction.domain.model.InquiryStatus;
import com.nexus.auction.interfaces.rest.dto.AnswerInquiryRequest;
import com.nexus.auction.interfaces.rest.dto.CreateInquiryRequest;
import com.nexus.common.api.ApiResponse;
import com.nexus.common.exception.BusinessException;
import com.nexus.common.logging.TraceIdFilter;
import com.nexus.common.security.CurrentUser;
import jakarta.validation.Valid;
import java.util.UUID;
import org.slf4j.MDC;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class AuctionInquiryController {

    private final AuctionInquiryUseCase inquiryUseCase;

    public AuctionInquiryController(AuctionInquiryUseCase inquiryUseCase) {
        this.inquiryUseCase = inquiryUseCase;
    }

    /**
     * Buyer / Guest xem danh sách câu hỏi của phòng đấu giá.
     */
    @GetMapping("/api/v1/auctions/{auctionId}/inquiries")
    public ApiResponse<PageResponse<AuctionInquiryResponse>> listInquiries(
            @PathVariable UUID auctionId,
            @RequestParam(required = false) InquiryStatus status,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size,
            Authentication auth
    ) {
        UUID viewerId = extractViewerId(auth);
        boolean isAdmin = extractIsAdmin(auth);
        int safePage = Math.max(0, page);
        int safeSize = Math.min(50, Math.max(1, size));

        PageResponse<AuctionInquiryResponse> response = inquiryUseCase.listInquiries(
                auctionId,
                viewerId,
                isAdmin,
                status,
                PageRequest.of(safePage, safeSize)
        );
        return ApiResponse.ok(response, MDC.get(TraceIdFilter.MDC_KEY));
    }

    /**
     * Buyer gửi câu hỏi vào phòng đấu giá.
     */
    @PostMapping("/api/v1/auctions/{auctionId}/inquiries")
    @ResponseStatus(HttpStatus.CREATED)
    public ApiResponse<AuctionInquiryResponse> createInquiry(
            @PathVariable UUID auctionId,
            @Valid @RequestBody CreateInquiryRequest body,
            Authentication auth
    ) {
        UUID senderId = extractUserId(auth);
        AuctionInquiryResponse response = inquiryUseCase.createInquiry(
                auctionId,
                senderId,
                body.message()
        );
        return ApiResponse.ok("Gửi câu hỏi thành công", response, MDC.get(TraceIdFilter.MDC_KEY));
    }

    /**
     * Seller trả lời hoặc đính chính câu hỏi trong phòng đấu giá của mình.
     */
    @PatchMapping("/api/v1/auctions/{auctionId}/inquiries/{inquiryId}/answer")
    public ApiResponse<AuctionInquiryResponse> answerInquiry(
            @PathVariable UUID auctionId,
            @PathVariable UUID inquiryId,
            @Valid @RequestBody AnswerInquiryRequest body,
            Authentication auth
    ) {
        UUID sellerId = extractUserId(auth);

        AuctionInquiryResponse response = inquiryUseCase.answerInquiry(
                auctionId,
                inquiryId,
                sellerId,
                body.answer()
        );
        return ApiResponse.ok("Trả lời câu hỏi thành công", response, MDC.get(TraceIdFilter.MDC_KEY));
    }

    private UUID extractViewerId(Authentication auth) {
        if (auth == null || !auth.isAuthenticated() || !(auth.getPrincipal() instanceof Jwt)) {
            return null;
        }
        try {
            return CurrentUser.id(auth);
        } catch (Exception e) {
            return null;
        }
    }

    private UUID extractUserId(Authentication auth) {
        if (auth == null || !auth.isAuthenticated()) {
            throw new org.springframework.security.access.AccessDeniedException("Unauthenticated");
        }
        if (auth.getPrincipal() instanceof Jwt) {
            return CurrentUser.id(auth);
        }
        try {
            return UUID.fromString(auth.getName());
        } catch (Exception e) {
            throw new org.springframework.security.access.AccessDeniedException("Invalid user id");
        }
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
