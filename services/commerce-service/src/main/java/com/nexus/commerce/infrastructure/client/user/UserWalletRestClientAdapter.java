package com.nexus.commerce.infrastructure.client.user;

import com.nexus.commerce.application.port.out.UserWalletClientPort;
import com.nexus.commerce.application.port.out.WalletEscrowResult;
import com.nexus.commerce.domain.exception.CommerceErrorCode;
import com.nexus.common.api.ApiResponse;
import com.nexus.common.exception.BusinessException;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.core.env.Environment;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.Arrays;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

@Component
@Slf4j
public class UserWalletRestClientAdapter implements UserWalletClientPort {

    private static final String INTERNAL_TOKEN_HEADER = "X-Internal-Token";
    private static final Set<String> ALLOWED_FALLBACK_PROFILES = Set.of("local", "dev", "test");
    private static final Set<String> FORBIDDEN_FALLBACK_PROFILES = Set.of("prod", "production", "staging");

    private final RestClient userRestClient;
    private final String internalToken;
    private final boolean devFallbackEnabled;

    @Autowired
    public UserWalletRestClientAdapter(
            RestClient userRestClient,
            @Value("${nexus.internal.token:nexus-internal-secret-token}") String internalToken,
            @Value("${nexus.services.user.dev-fallback-enabled:${COMMERCE_USER_DEV_FALLBACK_ENABLED:false}}") boolean devFallbackEnabled,
            @Autowired(required = false) Environment environment
    ) {
        this.userRestClient = userRestClient;
        this.internalToken = internalToken;
        this.devFallbackEnabled = resolveDevFallback(devFallbackEnabled, environment);
    }

    private static boolean resolveDevFallback(boolean requestedFallback, Environment environment) {
        if (!requestedFallback) {
            return false;
        }
        if (environment == null || environment.getActiveProfiles() == null || environment.getActiveProfiles().length == 0) {
            return false;
        }
        List<String> activeProfiles = Arrays.stream(environment.getActiveProfiles())
                .map(String::toLowerCase)
                .toList();

        if (activeProfiles.stream().anyMatch(FORBIDDEN_FALLBACK_PROFILES::contains)) {
            return false;
        }
        return activeProfiles.stream().anyMatch(ALLOWED_FALLBACK_PROFILES::contains);
    }

    @Override
    public WalletEscrowResult debitBuyer(UUID buyerId, BigDecimal amount, String referenceId, String description) {
        return executeEscrowOperation(buyerId, "DEBIT_BUYER", amount, null, referenceId, null, "ORDER_PAYMENT", description);
    }

    @Override
    public WalletEscrowResult settleAndDebitBuyer(
            UUID buyerId,
            BigDecimal totalAmount,
            BigDecimal settleHoldAmount,
            String referenceId,
            String description
    ) {
        return settleAndDebitBuyer(buyerId, totalAmount, settleHoldAmount, referenceId, null, description);
    }

    @Override
    public WalletEscrowResult settleAndDebitBuyer(
            UUID buyerId,
            BigDecimal totalAmount,
            BigDecimal settleHoldAmount,
            String referenceId,
            String holdReferenceId,
            String description
    ) {
        BigDecimal hold = settleHoldAmount != null ? settleHoldAmount.max(BigDecimal.ZERO) : BigDecimal.ZERO;
        if (hold.compareTo(BigDecimal.ZERO) <= 0) {
            return debitBuyer(buyerId, totalAmount, referenceId, description);
        }
        return executeEscrowOperation(buyerId, "SETTLE_AND_DEBIT_BUYER", totalAmount, hold, referenceId, holdReferenceId, "ORDER_PAYMENT", description);
    }

    @Override
    public WalletEscrowResult creditSeller(UUID sellerId, BigDecimal amount, String referenceId, String description) {
        return executeEscrowOperation(sellerId, "CREDIT_SELLER", amount, null, referenceId, null, "ESCROW_RELEASE", description);
    }

    @Override
    public WalletEscrowResult refundBuyer(UUID buyerId, BigDecimal amount, String referenceId, String description) {
        return executeEscrowOperation(buyerId, "REFUND_BUYER", amount, null, referenceId, null, "REFUND", description);
    }

    private WalletEscrowResult executeEscrowOperation(
            UUID userId,
            String operation,
            BigDecimal amount,
            BigDecimal settleHoldAmount,
            String referenceId,
            String holdReferenceId,
            String referenceType,
            String description
    ) {
        if (userId == null) {
            throw new BusinessException(CommerceErrorCode.COM_INVALID_REQUEST, "User ID is required for wallet escrow operation");
        }
        if (amount == null || amount.compareTo(BigDecimal.ZERO) <= 0) {
            throw new BusinessException(CommerceErrorCode.COM_INVALID_REQUEST, "Amount must be greater than zero");
        }

        Map<String, Object> payload = new LinkedHashMap<>();
        payload.put("userId", userId);
        payload.put("operation", operation);
        payload.put("amount", amount);
        payload.put("referenceId", referenceId);
        payload.put("referenceType", referenceType);
        payload.put("description", description != null ? description : ("Escrow " + operation + " for " + referenceId));
        if (settleHoldAmount != null && settleHoldAmount.compareTo(BigDecimal.ZERO) > 0) {
            payload.put("settleHoldAmount", settleHoldAmount);
        }
        if (holdReferenceId != null && !holdReferenceId.isBlank()) {
            payload.put("holdReferenceId", holdReferenceId.trim());
        }

        log.info("Sending internal wallet escrow request: op={}, userId={}, amount={}, ref={}",
                operation, userId, amount, referenceId);

        try {
            var reqSpec = userRestClient.post()
                    .uri("/api/v1/internal/wallets/escrow")
                    .header(INTERNAL_TOKEN_HEADER, internalToken);
            String forwardedIp = resolveCurrentClientIp();
            if (forwardedIp != null) {
                reqSpec.header("X-Forwarded-For", forwardedIp)
                        .header("X-Real-IP", forwardedIp);
            }
            ApiResponse<WalletEscrowResult> response = reqSpec
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(payload)
                    .retrieve()
                    .body(new ParameterizedTypeReference<ApiResponse<WalletEscrowResult>>() {});

            if (response != null && response.data() != null) {
                return response.data();
            }

            return new WalletEscrowResult(
                    UUID.randomUUID(),
                    UUID.randomUUID(),
                    userId,
                    "CREDIT_SELLER".equals(operation) ? "SELLER" : "BUYER",
                    operation,
                    referenceId,
                    referenceType,
                    amount,
                    BigDecimal.ZERO,
                    amount,
                    BigDecimal.ZERO,
                    amount,
                    "COMPLETED",
                    false,
                    Instant.now()
            );

        } catch (HttpClientErrorException ex) {
            String errorBody = ex.getResponseBodyAsString();
            log.warn("Wallet escrow rejected op={} for userId={} ref={}: status={} body={}",
                    operation, userId, referenceId, ex.getStatusCode(), errorBody);

            if (errorBody.contains("INSUFFICIENT_BALANCE") || errorBody.contains("Số dư ví") || errorBody.contains("Insufficient wallet balance")) {
                throw new BusinessException(CommerceErrorCode.INSUFFICIENT_WALLET_BALANCE, "Số dư khả dụng trong ví không đủ để thực hiện giao dịch");
            }
            if (errorBody.contains("USR_WALLET_NOT_FOUND")) {
                throw new BusinessException(CommerceErrorCode.WALLET_ESCROW_FAILED, "Ví người dùng không tồn tại hoặc chưa kích hoạt");
            }
            if (devFallbackEnabled) {
                log.warn("Dev fallback enabled: returning mock escrow result for op={}", operation);
                return createFallbackResult(userId, operation, amount, referenceId, referenceType);
            }
            throw new BusinessException(CommerceErrorCode.WALLET_ESCROW_FAILED, "Lỗi từ hệ thống ví: " + ex.getStatusText());

        } catch (RestClientException ex) {
            log.error("Failed to connect to user-service for wallet escrow op={} userId={} ref={}: {}",
                    operation, userId, referenceId, ex.getMessage());

            if (devFallbackEnabled) {
                log.warn("Dev fallback enabled on connection failure: returning mock escrow result for op={}", operation);
                return createFallbackResult(userId, operation, amount, referenceId, referenceType);
            }
            throw new BusinessException(CommerceErrorCode.WALLET_ESCROW_FAILED, "Không thể kết nối đến hệ thống ví điện tử: " + ex.getMessage());
        }
    }

    private WalletEscrowResult createFallbackResult(
            UUID userId,
            String operation,
            BigDecimal amount,
            String referenceId,
            String referenceType
    ) {
        return new WalletEscrowResult(
                UUID.randomUUID(),
                UUID.randomUUID(),
                userId,
                "CREDIT_SELLER".equals(operation) ? "SELLER" : "BUYER",
                operation,
                referenceId,
                referenceType,
                amount,
                BigDecimal.ZERO,
                amount,
                BigDecimal.ZERO,
                amount,
                "COMPLETED",
                false,
                Instant.now()
        );
    }

    private static String resolveCurrentClientIp() {
        try {
            var attrs = org.springframework.web.context.request.RequestContextHolder.getRequestAttributes();
            if (attrs instanceof org.springframework.web.context.request.ServletRequestAttributes sra) {
                var req = sra.getRequest();
                if (req == null) return null;
                for (String header : new String[]{"CF-Connecting-IP", "True-Client-IP", "X-Forwarded-For", "X-Real-IP"}) {
                    String val = req.getHeader(header);
                    if (val != null && !val.isBlank()) {
                        String first = val.split(",")[0].trim();
                        if (!first.isEmpty()) return first;
                    }
                }
                String remote = req.getRemoteAddr();
                if (remote != null && !remote.isBlank()) return remote.trim();
            }
        } catch (Exception ignored) {
        }
        return null;
    }
}
