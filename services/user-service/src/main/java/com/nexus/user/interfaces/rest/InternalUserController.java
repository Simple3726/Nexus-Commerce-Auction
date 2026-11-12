package com.nexus.user.interfaces.rest;

import com.nexus.common.api.ApiResponse;
import com.nexus.common.exception.BusinessException;
import com.nexus.common.logging.TraceIdFilter;
import com.nexus.user.application.dto.WalletEscrowRequest;
import com.nexus.user.application.dto.WalletEscrowResponse;
import com.nexus.user.application.service.ReputationService;
import com.nexus.user.application.service.WalletService;
import com.nexus.user.infrastructure.exception.UserErrorCode;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.slf4j.MDC;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.web.bind.annotation.*;

import java.util.Map;
import java.util.UUID;

@Slf4j
@RestController
@RequestMapping("/api/v1/internal")
@RequiredArgsConstructor
@Tag(name = "Internal Inter-Service APIs", description = "Internal endpoints for Dual-Wallet Escrow & Domain Event Consumption")
public class InternalUserController {

    private final WalletService walletService;
    private final ReputationService reputationService;

    @Value("${nexus.internal.token:nexus-internal-secret-token}")
    private String internalToken;

    @PostMapping("/wallets/escrow")
    @Operation(summary = "Process internal wallet escrow operation", description = "Executes DEBIT_BUYER, HOLD_BUYER, RELEASE_HOLD, CREDIT_SELLER, or REFUND_BUYER idempotently")
    public ApiResponse<WalletEscrowResponse> processWalletEscrow(
            @RequestHeader(value = "X-Internal-Token", required = false) String token,
            @Valid @RequestBody WalletEscrowRequest request
    ) {
        verifyInternalToken(token);
        WalletEscrowResponse response = walletService.processEscrowOperation(request);
        return ApiResponse.ok("Escrow operation processed", response, MDC.get(TraceIdFilter.MDC_KEY));
    }

    @PostMapping("/events")
    @Operation(summary = "Consume internal domain events", description = "Consumes auction.payment.timeout.v1 and other cross-service events")
    public ApiResponse<Map<String, Object>> consumeInternalEvent(
            @RequestHeader(value = "X-Internal-Token", required = false) String token,
            @RequestBody Map<String, Object> eventEnvelope
    ) {
        if (token != null && !token.isBlank()) {
            verifyInternalToken(token);
        }

        String eventType = String.valueOf(eventEnvelope.getOrDefault("eventType",
                eventEnvelope.getOrDefault("type", ""))).trim();

        @SuppressWarnings("unchecked")
        Map<String, Object> payload = eventEnvelope.get("payload") instanceof Map<?, ?> map
                ? (Map<String, Object>) map
                : eventEnvelope;

        if ("auction.payment.timeout.v1".equalsIgnoreCase(eventType)
                || "AuctionPaymentTimeout".equalsIgnoreCase(eventType)
                || eventType.toLowerCase().contains("payment.timeout")) {

            Object rawUserId = payload.getOrDefault("winnerId", payload.get("userId"));
            if (rawUserId == null) {
                throw new BusinessException(UserErrorCode.USR_VALIDATION_FAILED, "winnerId or userId is required in event payload");
            }
            UUID userId = UUID.fromString(String.valueOf(rawUserId).trim());
            String auctionId = payload.get("auctionId") != null ? String.valueOf(payload.get("auctionId")) : "UNKNOWN";
            int penaltyPoints = 10;
            if (payload.get("penaltyPoints") != null) {
                try {
                    penaltyPoints = Integer.parseInt(String.valueOf(payload.get("penaltyPoints")));
                } catch (NumberFormatException ignored) {}
            }
            String reason = payload.get("reason") != null
                    ? String.valueOf(payload.get("reason"))
                    : ("Vi phạm nghĩa vụ thanh toán phiên đấu giá #" + auctionId);

            reputationService.applyAuctionTimeoutPenalty(userId, penaltyPoints, auctionId, reason);
            log.info("Applied auction timeout penalty for userId={}, auctionId={}, penaltyPoints={}",
                    userId, auctionId, penaltyPoints);

            return ApiResponse.ok(Map.of(
                    "handled", true,
                    "eventType", eventType,
                    "userId", userId.toString(),
                    "auctionId", auctionId
            ), MDC.get(TraceIdFilter.MDC_KEY));
        }

        log.debug("Ignored unhandled internal event type: {}", eventType);
        return ApiResponse.ok(Map.of("handled", false, "eventType", eventType), MDC.get(TraceIdFilter.MDC_KEY));
    }

    private void verifyInternalToken(String token) {
        String expected = (internalToken != null && !internalToken.isBlank())
                ? internalToken
                : "nexus-internal-secret-token";
        if (token == null || !expected.equals(token.trim())) {
            throw new BusinessException(UserErrorCode.USR_FORBIDDEN, "Invalid or missing X-Internal-Token");
        }
    }
}
