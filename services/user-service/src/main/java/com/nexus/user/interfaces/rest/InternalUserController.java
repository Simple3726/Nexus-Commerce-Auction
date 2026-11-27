package com.nexus.user.interfaces.rest;

import com.nexus.common.api.ApiResponse;
import com.nexus.common.exception.BusinessException;
import com.nexus.common.logging.TraceIdFilter;
import com.nexus.user.application.dto.InternalSellerBatchItemResponse;
import com.nexus.user.application.dto.InternalUserAddressResponse;
import com.nexus.user.application.dto.InternalUserAuthorizationResponse;
import com.nexus.user.application.dto.UserAddressResponse;
import com.nexus.user.application.dto.WalletEscrowRequest;
import com.nexus.user.application.dto.WalletEscrowResponse;
import com.nexus.user.application.dto.WalletResponse;
import com.nexus.user.application.port.AuctionStatsClientPort;
import com.nexus.user.application.service.ReputationService;
import com.nexus.user.application.service.UserAddressService;
import com.nexus.user.application.service.UserPermissionService;
import com.nexus.user.application.service.WalletService;
import com.nexus.user.infrastructure.exception.UserErrorCode;
import com.nexus.user.infrastructure.persistence.SellerRegistrationJpaEntity;
import com.nexus.user.infrastructure.persistence.SellerRegistrationJpaRepository;
import com.nexus.user.infrastructure.persistence.StoreJpaEntity;
import com.nexus.user.infrastructure.persistence.StoreJpaRepository;
import com.nexus.user.infrastructure.persistence.StoreRegistrationJpaEntity;
import com.nexus.user.infrastructure.persistence.StoreRegistrationJpaRepository;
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

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;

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
    private StoreJpaRepository storeJpaRepository;
    private StoreRegistrationJpaRepository storeRegistrationJpaRepository;
    private SellerRegistrationJpaRepository sellerRegistrationJpaRepository;
    private AuctionStatsClientPort auctionStatsClient;

    @Autowired(required = false)
    public void setAuctionStatsClient(@Nullable AuctionStatsClientPort auctionStatsClient) {
        this.auctionStatsClient = auctionStatsClient;
    }

    @Autowired(required = false)
    public void setStoreJpaRepository(@Nullable StoreJpaRepository storeJpaRepository) {
        this.storeJpaRepository = storeJpaRepository;
    }

    @Autowired(required = false)
    public void setStoreRegistrationJpaRepository(@Nullable StoreRegistrationJpaRepository storeRegistrationJpaRepository) {
        this.storeRegistrationJpaRepository = storeRegistrationJpaRepository;
    }

    @Autowired(required = false)
    public void setSellerRegistrationJpaRepository(@Nullable SellerRegistrationJpaRepository sellerRegistrationJpaRepository) {
        this.sellerRegistrationJpaRepository = sellerRegistrationJpaRepository;
    }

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
        this(walletService, reputationService, environment, userJpaRepository, userPermissionService, userAddressService, null, null, null);
    }

    public InternalUserController(
            WalletService walletService,
            ReputationService reputationService,
            Environment environment,
            @Nullable UserJpaRepository userJpaRepository,
            @Nullable UserPermissionService userPermissionService,
            @Nullable UserAddressService userAddressService,
            @Nullable StoreJpaRepository storeJpaRepository,
            @Nullable StoreRegistrationJpaRepository storeRegistrationJpaRepository,
            @Nullable SellerRegistrationJpaRepository sellerRegistrationJpaRepository
    ) {
        this.walletService = walletService;
        this.reputationService = reputationService;
        this.environment = environment;
        this.userJpaRepository = userJpaRepository;
        this.userPermissionService = userPermissionService;
        this.userAddressService = userAddressService;
        this.storeJpaRepository = storeJpaRepository;
        this.storeRegistrationJpaRepository = storeRegistrationJpaRepository;
        this.sellerRegistrationJpaRepository = sellerRegistrationJpaRepository;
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

        if ("auction.settled.v1".equalsIgnoreCase(eventType)
                || "auction.completed.v1".equalsIgnoreCase(eventType)) {
            Object rawWinnerId = payload.get("winnerId");
            Object rawUserId = payload.get("userId");
            if (rawWinnerId == null && rawUserId == null) {
                throw new BusinessException(UserErrorCode.USR_VALIDATION_FAILED,
                        "winnerId or userId is required in event payload");
            }
            if (rawWinnerId != null && rawUserId != null
                    && !String.valueOf(rawWinnerId).trim().equalsIgnoreCase(String.valueOf(rawUserId).trim())) {
                throw new BusinessException(UserErrorCode.USR_VALIDATION_FAILED,
                        "winnerId and userId conflict in event payload");
            }
            UUID userId;
            try {
                userId = UUID.fromString(String.valueOf(rawWinnerId != null ? rawWinnerId : rawUserId).trim());
            } catch (IllegalArgumentException e) {
                throw new BusinessException(UserErrorCode.USR_VALIDATION_FAILED,
                        "Invalid UUID format for winnerId/userId");
            }
            Object rawAuctionId = payload.get("auctionId");
            String auctionId = rawAuctionId != null ? String.valueOf(rawAuctionId).trim() : "";
            if (auctionId.isBlank() || auctionId.length() > 64 || !auctionId.matches("^[a-zA-Z0-9_-]+$")) {
                throw new BusinessException(UserErrorCode.USR_VALIDATION_FAILED,
                        "Valid auctionId is required in event payload");
            }

            boolean updated = false;
            if (userJpaRepository != null) {
                UserJpaEntity user = userJpaRepository.findByIdAndDeletedAtIsNull(userId).orElse(null);
                if (user != null) {
                    int currentWon = user.getAuctionsWon() != null ? user.getAuctionsWon() : 0;
                    int resolvedWon = Math.max(currentWon, 1);
                    if (auctionStatsClient != null) {
                        resolvedWon = auctionStatsClient.getUserAuctionStats(userId)
                                .map(stats -> Math.max(currentWon, Math.max(1, stats.auctionsWon())))
                                .orElse(resolvedWon);
                    }
                    if (resolvedWon != currentWon) {
                        user.setAuctionsWon(resolvedWon);
                        userJpaRepository.save(user);
                        updated = true;
                    }
                }
            }

            return ApiResponse.ok(Map.of(
                    "handled", true,
                    "applied", updated,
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

    @GetMapping("/users/{userId}/addresses/default")
    @Operation(summary = "Lookup authoritative internal default shipping address for a user")
    public ApiResponse<InternalUserAddressResponse> getDefaultUserAddress(
            @RequestHeader(value = "X-Internal-Token", required = false) String token,
            @PathVariable UUID userId
    ) {
        verifyInternalToken(token);
        if (userAddressService == null) {
            throw new BusinessException(UserErrorCode.USR_INTERNAL_ERROR, "Address lookup service unavailable");
        }
        List<UserAddressResponse> addresses = userAddressService.getAddresses(userId);
        if (addresses == null || addresses.isEmpty()) {
            throw new BusinessException(UserErrorCode.USR_ADDRESS_NOT_FOUND, "No saved address found for user");
        }
        UserAddressResponse chosen = addresses.stream()
                .filter(Objects::nonNull)
                .filter(a -> Boolean.TRUE.equals(a.isDefault()) && !"PICKUP".equalsIgnoreCase(a.addressType()))
                .findFirst()
                .or(() -> addresses.stream().filter(Objects::nonNull).filter(a -> Boolean.TRUE.equals(a.isDefault())).findFirst())
                .or(() -> addresses.stream().filter(Objects::nonNull).filter(a -> !"PICKUP".equalsIgnoreCase(a.addressType())).findFirst())
                .orElse(addresses.get(0));
        if (chosen.id() != null) {
            try {
                chosen = userAddressService.getAddressById(userId, chosen.id());
            } catch (Exception ignored) {
            }
        }
        return ApiResponse.ok(InternalUserAddressResponse.from(chosen), MDC.get(TraceIdFilter.MDC_KEY));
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

    @GetMapping("/users/sellers/batch")
    @Operation(summary = "Batch lookup seller/store display names for internal services")
    public ApiResponse<List<InternalSellerBatchItemResponse>> getSellerProfilesBatch(
            @RequestHeader(value = "X-Internal-Token", required = false) String token,
            @RequestParam("sellerIds") List<UUID> sellerIds
    ) {
        verifyInternalToken(token);
        if (sellerIds == null || sellerIds.isEmpty()) {
            return ApiResponse.ok("Seller profiles fetched", List.of(), MDC.get(TraceIdFilter.MDC_KEY));
        }

        List<UUID> distinctIds = sellerIds.stream()
                .filter(Objects::nonNull)
                .distinct()
                .limit(100)
                .toList();
        if (distinctIds.isEmpty()) {
            return ApiResponse.ok("Seller profiles fetched", List.of(), MDC.get(TraceIdFilter.MDC_KEY));
        }

        Map<UUID, UserJpaEntity> usersById = userJpaRepository != null
                ? userJpaRepository.findAllById(distinctIds).stream()
                        .filter(Objects::nonNull)
                        .collect(Collectors.toMap(UserJpaEntity::getId, Function.identity(), (a, b) -> a))
                : Map.of();

        Map<UUID, StoreJpaEntity> storesBySellerId = storeJpaRepository != null
                ? storeJpaRepository.findBySellerIdIn(distinctIds).stream()
                        .filter(Objects::nonNull)
                        .collect(Collectors.toMap(StoreJpaEntity::getSellerId, Function.identity(), (a, b) -> a))
                : Map.of();

        Map<UUID, StoreRegistrationJpaEntity> storeRegsByUserId = storeRegistrationJpaRepository != null
                ? storeRegistrationJpaRepository.findByUserIdInOrderByCreatedAtDesc(distinctIds).stream()
                        .filter(Objects::nonNull)
                        .collect(Collectors.toMap(StoreRegistrationJpaEntity::getUserId, Function.identity(), (first, second) -> first))
                : Map.of();

        Map<UUID, SellerRegistrationJpaEntity> sellerRegsByUserId = sellerRegistrationJpaRepository != null
                ? sellerRegistrationJpaRepository.findByUserIdInOrderByCreatedAtDesc(distinctIds).stream()
                        .filter(Objects::nonNull)
                        .collect(Collectors.toMap(SellerRegistrationJpaEntity::getUserId, Function.identity(), (first, second) -> first))
                : Map.of();

        List<InternalSellerBatchItemResponse> items = new ArrayList<>();
        for (UUID sellerId : distinctIds) {
            UserJpaEntity user = usersById.get(sellerId);
            StoreJpaEntity store = storesBySellerId.get(sellerId);
            StoreRegistrationJpaEntity storeReg = storeRegsByUserId.get(sellerId);
            SellerRegistrationJpaEntity sellerReg = sellerRegsByUserId.get(sellerId);

            if (user == null && store == null && storeReg == null && sellerReg == null) {
                continue;
            }

            String storeName = firstNonBlank(
                    store != null ? store.getName() : null,
                    storeReg != null ? storeReg.getStoreName() : null,
                    sellerReg != null ? sellerReg.getStoreName() : null
            );
            String fullName = user != null ? trimToNull(user.getFullName()) : null;
            String alias = user != null ? trimToNull(user.getAlias()) : null;
            String sellerName = firstNonBlank(storeName, alias, fullName);
            String storeStatus = store != null ? trimToNull(store.getStatus()) : null;

            items.add(new InternalSellerBatchItemResponse(
                    sellerId,
                    sellerName,
                    storeName,
                    fullName,
                    storeStatus
            ));
        }

        return ApiResponse.ok("Seller profiles fetched", items, MDC.get(TraceIdFilter.MDC_KEY));
    }

    private static String firstNonBlank(String... candidates) {
        if (candidates == null) {
            return null;
        }
        for (String candidate : candidates) {
            String trimmed = trimToNull(candidate);
            if (trimmed != null) {
                return trimmed;
            }
        }
        return null;
    }

    private static String trimToNull(String value) {
        if (value == null || value.isBlank()) {
            return null;
        }
        return value.trim();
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
