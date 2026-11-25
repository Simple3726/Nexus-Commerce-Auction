package com.nexus.user.interfaces.rest;

import com.nexus.common.api.ApiResponse;
import com.nexus.common.exception.BusinessException;
import com.nexus.common.logging.TraceIdFilter;
import com.nexus.user.application.dto.InternalUserAddressResponse;
import com.nexus.user.application.dto.InternalUserAuthorizationResponse;
import com.nexus.user.application.dto.UserAddressResponse;
import com.nexus.user.application.dto.WalletEscrowRequest;
import com.nexus.user.application.dto.WalletEscrowResponse;
import com.nexus.user.application.dto.WalletResponse;
import com.nexus.user.application.service.ReputationService;
import com.nexus.user.application.service.UserAddressService;
import com.nexus.user.application.service.UserPermissionService;
import com.nexus.user.application.service.WalletService;
import com.nexus.user.infrastructure.exception.UserErrorCode;
import com.nexus.user.infrastructure.persistence.UserJpaEntity;
import com.nexus.user.infrastructure.persistence.UserJpaRepository;
import com.nexus.user.infrastructure.security.InternalTokenAuthenticationFilter;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.annotation.PostConstruct;
import jakarta.validation.Valid;
import lombok.extern.slf4j.Slf4j;
import org.slf4j.MDC;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.env.Environment;
import org.springframework.lang.Nullable;
import org.springframework.web.bind.annotation.*;

import java.util.HashMap;
import java.util.Map;
import java.util.UUID;

@Slf4j
@RestController
@RequestMapping("/api/v1/internal")
@Tag(name = "Internal Inter-Service APIs", description = "Internal endpoints for Dual-Wallet Escrow & Domain Event Consumption")
public class InternalUserController {

    private final WalletService walletService;
    private final ReputationService reputationService;
    private final Environment environment;
    private final UserJpaRepository userJpaRepository;
    private final UserPermissionService userPermissionService;
    private final UserAddressService userAddressService;

    public InternalUserController(
            WalletService walletService,
            ReputationService reputationService,
            Environment environment
    ) {
        this(walletService, reputationService, environment, null, null, null);
    }

    public InternalUserController(
            WalletService walletService,
            ReputationService reputationService,
            Environment environment,
            @Nullable UserJpaRepository userJpaRepository
    ) {
        this(walletService, reputationService, environment, userJpaRepository, null, null);
    }

    public InternalUserController(
            WalletService walletService,
            ReputationService reputationService,
            Environment environment,
            @Nullable UserJpaRepository userJpaRepository,
            @Nullable UserPermissionService userPermissionService
    ) {
        this(walletService, reputationService, environment, userJpaRepository, userPermissionService, null);
    }

    @Autowired
    public InternalUserController(
            WalletService walletService,
            ReputationService reputationService,
            Environment environment,
            @Nullable UserJpaRepository userJpaRepository,
            @Nullable UserPermissionService userPermissionService,
            @Nullable UserAddressService userAddressService
    ) {
        this.walletService = walletService;
        this.reputationService = reputationService;
        this.environment = environment;
        this.userJpaRepository = userJpaRepository;
        this.userPermissionService = userPermissionService;
        this.userAddressService = userAddressService;
    }

    @Value("${nexus.internal.token:nexus-internal-secret-token}")
    private String internalToken;

    @PostConstruct
    void validateConfiguration() {
        if (environment != null && (environment.matchesProfiles("prod")
                || environment.matchesProfiles("production")
                || environment.matchesProfiles("staging"))) {
            if (internalToken == null || internalToken.isBlank() || "nexus-internal-secret-token".equals(internalToken.trim())) {
                throw new IllegalStateException("Production/staging requires explicit non-default nexus.internal.token");
            }
        }
    }

    @GetMapping("/wallets/{userId}/balance")
    @Operation(summary = "Lookup internal user wallet balance", description = "Used by auction-service and commerce-service to verify available BUYER/SELLER wallet balance")
    public ApiResponse<WalletResponse> getWalletBalance(
            @RequestHeader(value = "X-Internal-Token", required = false) String token,
            @PathVariable UUID userId,
            @RequestParam(defaultValue = "BUYER") String type
    ) {
        verifyInternalToken(token);
        WalletResponse response = walletService.getWalletByType(userId, type);
        return ApiResponse.ok("Wallet balance fetched", response, MDC.get(TraceIdFilter.MDC_KEY));
    }

    @PostMapping("/wallets/escrow")
    @Operation(summary = "Process internal wallet escrow operation", description = "Executes DEBIT_BUYER, HOLD_BUYER, RELEASE_HOLD, SETTLE_HOLD, SETTLE_AND_DEBIT_BUYER, CREDIT_SELLER, or REFUND_BUYER idempotently")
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
        verifyInternalToken(token);

        String eventType = String.valueOf(eventEnvelope.getOrDefault("eventType",
                eventEnvelope.getOrDefault("type", ""))).trim();

        @SuppressWarnings("unchecked")
        Map<String, Object> payload = eventEnvelope.get("payload") instanceof Map<?, ?> map
                ? (Map<String, Object>) map
                : eventEnvelope;

        if ("auction.payment.timeout.v1".equalsIgnoreCase(eventType)) {

            Object rawWinnerId = payload.get("winnerId");
            Object rawUserId = payload.get("userId");

            if (rawWinnerId == null && rawUserId == null) {
                throw new BusinessException(UserErrorCode.USR_VALIDATION_FAILED, "winnerId or userId is required in event payload");
            }

            if (rawWinnerId != null && rawUserId != null) {
                if (!String.valueOf(rawWinnerId).trim().equalsIgnoreCase(String.valueOf(rawUserId).trim())) {
                    throw new BusinessException(UserErrorCode.USR_VALIDATION_FAILED, "winnerId and userId conflict in event payload");
                }
            }

            UUID userId;
            try {
                userId = UUID.fromString(String.valueOf(rawWinnerId != null ? rawWinnerId : rawUserId).trim());
            } catch (IllegalArgumentException e) {
                throw new BusinessException(UserErrorCode.USR_VALIDATION_FAILED, "Invalid UUID format for winnerId/userId");
            }

            Object rawAuctionId = payload.get("auctionId");
            if (rawAuctionId == null) {
                throw new BusinessException(UserErrorCode.USR_VALIDATION_FAILED, "auctionId is required in event payload");
            }
            String auctionId = String.valueOf(rawAuctionId).trim();
            if (auctionId.isBlank() || "UNKNOWN".equalsIgnoreCase(auctionId)) {
                throw new BusinessException(UserErrorCode.USR_VALIDATION_FAILED, "Valid auctionId is required in event payload");
            }
            if (auctionId.length() > 64 || !auctionId.matches("^[a-zA-Z0-9_-]+$")) {
                throw new BusinessException(UserErrorCode.USR_VALIDATION_FAILED, "auctionId contains invalid characters for canonical identifier");
            }

            int penaltyPoints = 10;
            if (payload.get("penaltyPoints") != null) {
                try {
                    int parsed = Integer.parseInt(String.valueOf(payload.get("penaltyPoints")).trim());
                    if (parsed != 10) {
                        throw new BusinessException(UserErrorCode.USR_VALIDATION_FAILED, "BR-14 requires exact 10 penalty points");
                    }
                    penaltyPoints = parsed;
                } catch (NumberFormatException e) {
                    throw new BusinessException(UserErrorCode.USR_VALIDATION_FAILED, "penaltyPoints must be an integer");
                }
            }

            String reason = payload.get("reason") != null
                    ? String.valueOf(payload.get("reason")).trim()
                    : ("Vi phạm nghĩa vụ thanh toán phiên đấu giá #" + auctionId);

            boolean applied = reputationService.applyAuctionTimeoutPenalty(userId, penaltyPoints, auctionId, reason);
            log.info("Processed auction timeout penalty for userId={}, auctionId={}, penaltyPoints={}, applied={}",
                    userId, auctionId, penaltyPoints, applied);

            return ApiResponse.ok(Map.of(
                    "handled", true,
                    "applied", applied,
                    "eventType", eventType,
                    "userId", userId.toString(),
                    "auctionId", auctionId
            ), MDC.get(TraceIdFilter.MDC_KEY));
        }

        log.debug("Ignored unhandled internal event type: {}", eventType);
        return ApiResponse.ok(Map.of("handled", false, "eventType", eventType), MDC.get(TraceIdFilter.MDC_KEY));
    }

    @GetMapping("/users/{userId}/contact")
    @Operation(summary = "Lookup internal user email contact", description = "Used by notification-service to backfill missing user_contact records")
    public ApiResponse<Map<String, Object>> getUserContact(
            @RequestHeader(value = "X-Internal-Token", required = false) String token,
            @PathVariable UUID userId
    ) {
        verifyInternalToken(token);
        if (userJpaRepository == null) {
            throw new BusinessException(UserErrorCode.USR_USER_NOT_FOUND);
        }
        UserJpaEntity user = userJpaRepository.findByIdAndDeletedAtIsNull(userId)
                .orElseThrow(() -> new BusinessException(UserErrorCode.USR_USER_NOT_FOUND));

        Map<String, Object> data = new HashMap<>();
        data.put("userId", user.getId().toString());
        data.put("email", user.getEmail());
        data.put("fullName", user.getFullName() != null ? user.getFullName() : "");
        return ApiResponse.ok(data, MDC.get(TraceIdFilter.MDC_KEY));
    }

    @GetMapping("/users/{userId}/authorization")
    @Operation(summary = "Lookup authoritative internal user role, account status, and effective D10 permissions")
    public ApiResponse<InternalUserAuthorizationResponse> getUserAuthorization(
            @RequestHeader(value = "X-Internal-Token", required = false) String token,
            @PathVariable UUID userId
    ) {
        verifyInternalToken(token);
        if (userPermissionService == null) {
            throw new BusinessException(UserErrorCode.USR_INTERNAL_ERROR, "Authorization lookup service unavailable");
        }
        InternalUserAuthorizationResponse response = userPermissionService.getInternalAuthorizationSnapshot(userId);
        return ApiResponse.ok(response, MDC.get(TraceIdFilter.MDC_KEY));
    }

    @GetMapping("/users/{userId}/addresses/{addressId}")
    @Operation(summary = "Lookup authoritative internal saved address with strict userId ownership")
    public ApiResponse<InternalUserAddressResponse> getUserAddress(
            @RequestHeader(value = "X-Internal-Token", required = false) String token,
            @PathVariable UUID userId,
            @PathVariable UUID addressId
    ) {
        verifyInternalToken(token);
        if (userAddressService == null) {
            throw new BusinessException(UserErrorCode.USR_INTERNAL_ERROR, "Address lookup service unavailable");
        }
        UserAddressResponse address = userAddressService.getAddressById(userId, addressId);
        return ApiResponse.ok(InternalUserAddressResponse.from(address), MDC.get(TraceIdFilter.MDC_KEY));
    }

    private void verifyInternalToken(String token) {
        String expected = (internalToken != null && !internalToken.isBlank())
                ? internalToken
                : InternalTokenAuthenticationFilter.DEFAULT_LOCAL_TOKEN;
        if (!InternalTokenAuthenticationFilter.isTokenValid(token, expected)) {
            throw new BusinessException(UserErrorCode.USR_FORBIDDEN, "Invalid or missing X-Internal-Token");
        }
    }
}
