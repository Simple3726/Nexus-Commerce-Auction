package com.nexus.auction.infrastructure.external.wallet;

import com.nexus.auction.application.port.out.WalletEscrowPort;
import com.nexus.auction.domain.exception.AuctionErrorCode;
import com.nexus.common.exception.BusinessException;
import java.math.BigDecimal;
import java.util.Arrays;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.core.env.Environment;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.web.client.RestClient;

@Component
public class RestWalletEscrowAdapter implements WalletEscrowPort {

    private static final Logger log = LoggerFactory.getLogger(RestWalletEscrowAdapter.class);
    private static final String INTERNAL_TOKEN_HEADER = "X-Internal-Token";
    public static final String DEFAULT_TOKEN = "nexus-internal-secret-token";

    private static final Set<String> ALLOWED_FALLBACK_PROFILES = Set.of("local", "dev", "test");
    private static final Set<String> FORBIDDEN_FALLBACK_PROFILES = Set.of("prod", "production", "staging", "default");

    private final RestClient restClient;
    private final String internalToken;
    private final boolean devFallbackEnabled;

    @Autowired
    public RestWalletEscrowAdapter(
            @Value("${nexus.services.user.url:${nexus.user.base-url:${USER_SERVICE_URL:http://localhost:8081}}}") String userBaseUrl,
            @Value("${nexus.internal.token:nexus-internal-secret-token}") String internalToken,
            @Value("${nexus.auction.dev-fallback-enabled:${AUCTION_DEV_FALLBACK_ENABLED:false}}") boolean devFallbackEnabled,
            @Autowired(required = false) Environment environment
    ) {
        this.restClient = RestClient.builder().baseUrl(userBaseUrl).build();
        this.internalToken = internalToken;

        if (environment != null && environment.getActiveProfiles() != null) {
            boolean isRestrictedEnv = Arrays.stream(environment.getActiveProfiles())
                    .anyMatch(p -> "prod".equalsIgnoreCase(p) || "production".equalsIgnoreCase(p) || "staging".equalsIgnoreCase(p));
            if (isRestrictedEnv && (internalToken == null || internalToken.isBlank() || DEFAULT_TOKEN.equals(internalToken))) {
                throw new IllegalStateException(
                        "Production/Staging environment requires a custom, securely configured 'nexus.internal.token' (NEXUS_INTERNAL_TOKEN)."
                );
            }
        }

        this.devFallbackEnabled = resolveDevFallback(devFallbackEnabled, environment);
    }

    public RestWalletEscrowAdapter(String userBaseUrl, String internalToken, boolean devFallbackEnabled) {
        this(userBaseUrl, internalToken, devFallbackEnabled, null);
    }

    public RestWalletEscrowAdapter(String userBaseUrl, boolean devFallbackEnabled) {
        this(userBaseUrl, DEFAULT_TOKEN, devFallbackEnabled, null);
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
    public UUID holdDeposit(UUID userId, BigDecimal amount, UUID auctionId, String description) {
        return holdDeposit(userId, amount, auctionId.toString(), auctionId, description);
    }

    @Override
    public UUID holdDeposit(UUID userId, BigDecimal amount, String referenceId, UUID auctionId, String description) {
        String refId = (referenceId != null && !referenceId.isBlank()) ? referenceId : auctionId.toString();
        Map<String, Object> request = Map.of(
                "userId", userId,
                "operation", "HOLD_BUYER",
                "amount", amount,
                "referenceId", refId,
                "referenceType", "AUCTION_DEPOSIT_HOLD",
                "description", description != null ? description : ("Đặt cọc tham gia đấu giá #" + auctionId)
        );

        try {
            var reqSpec = restClient.post()
                    .uri("/api/v1/internal/wallets/escrow")
                    .header(INTERNAL_TOKEN_HEADER, internalToken);
            String forwardedIp = resolveCurrentClientIp();
            if (forwardedIp != null) {
                reqSpec.header("X-Forwarded-For", forwardedIp)
                        .header("X-Real-IP", forwardedIp);
            }
            Map<String, Object> response = reqSpec
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(request)
                    .retrieve()
                    .body(new ParameterizedTypeReference<Map<String, Object>>() {});

            if (response != null && response.get("data") instanceof Map<?, ?> dataMap) {
                Object txId = dataMap.get("transactionId");
                if (txId != null) {
                    return UUID.fromString(txId.toString());
                }
            }
            return UUID.randomUUID();
        } catch (HttpClientErrorException ex) {
            String body = ex.getResponseBodyAsString();
            log.warn("Wallet escrow rejected holdDeposit for userId={} auctionId={}: {}", userId, auctionId, body);
            if (devFallbackEnabled) {
                return UUID.randomUUID();
            }
            if (body.contains("INSUFFICIENT_BALANCE") || body.contains("Số dư ví") || body.contains("Insufficient wallet balance")) {
                throw new BusinessException(AuctionErrorCode.DEPOSIT_FAILED, "Số dư khả dụng trong ví không đủ để đặt cọc");
            }
            throw new BusinessException(AuctionErrorCode.DEPOSIT_FAILED, "Không thể giữ tiền cọc: " + ex.getStatusText());
        } catch (Exception ex) {
            log.error("Failed to hold deposit in wallet for userId={} auctionId={}: {}", userId, auctionId, ex.getMessage());
            if (devFallbackEnabled) {
                return UUID.randomUUID();
            }
            throw new BusinessException(AuctionErrorCode.DEPOSIT_FAILED, "Lỗi kết nối tới hệ thống ví khi đặt cọc: " + ex.getMessage());
        }
    }

    @Override
    public void releaseDeposit(UUID userId, BigDecimal amount, UUID auctionId, String description) {
        releaseDeposit(userId, amount, auctionId.toString(), auctionId, description);
    }

    @Override
    public void releaseDeposit(UUID userId, BigDecimal amount, String referenceId, UUID auctionId, String description) {
        String refId = (referenceId != null && !referenceId.isBlank()) ? referenceId : auctionId.toString();
        Map<String, Object> request = Map.of(
                "userId", userId,
                "operation", "RELEASE_HOLD",
                "amount", amount,
                "referenceId", refId,
                "referenceType", "AUCTION_DEPOSIT_RELEASE",
                "description", description != null ? description : ("Hoàn tiền cọc đấu giá #" + auctionId)
        );

        try {
            restClient.post()
                    .uri("/api/v1/internal/wallets/escrow")
                    .header(INTERNAL_TOKEN_HEADER, internalToken)
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(request)
                    .retrieve()
                    .toBodilessEntity();
            log.info("Released deposit for userId={} auctionId={} ref={}", userId, auctionId, refId);
        } catch (Exception ex) {
            log.error("Failed to release deposit for userId={} auctionId={} ref={}: {}", userId, auctionId, refId, ex.getMessage());
        }
    }

    @Override
    public void settleDeposit(UUID userId, BigDecimal amount, String referenceId, UUID auctionId, String description) {
        String refId = (referenceId != null && !referenceId.isBlank()) ? referenceId : auctionId.toString();
        Map<String, Object> request = Map.of(
                "userId", userId,
                "operation", "SETTLE_HOLD",
                "amount", amount,
                "referenceId", refId,
                "referenceType", "AUCTION_DEPOSIT_SETTLE",
                "description", description != null ? description : ("Cấn trừ tiền cọc thanh toán đơn đấu giá #" + auctionId)
        );

        try {
            restClient.post()
                    .uri("/api/v1/internal/wallets/escrow")
                    .header(INTERNAL_TOKEN_HEADER, internalToken)
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(request)
                    .retrieve()
                    .toBodilessEntity();
            log.info("Settled deposit for userId={} auctionId={} ref={}", userId, auctionId, refId);
        } catch (Exception ex) {
            log.error("Failed to settle deposit for userId={} auctionId={} ref={}: {}", userId, auctionId, refId, ex.getMessage());
            if (!devFallbackEnabled) {
                throw new BusinessException(AuctionErrorCode.WALLET_ESCROW_ERROR, "Không thể cấn trừ tiền cọc đấu giá: " + ex.getMessage());
            }
        }
    }

    @Override
    public void forfeitDeposit(UUID winnerId, UUID sellerId, BigDecimal amount, UUID auctionId) {
        forfeitDeposit(winnerId, sellerId, amount, auctionId.toString(), auctionId);
    }

    @Override
    public void forfeitDeposit(UUID winnerId, UUID sellerId, BigDecimal amount, String referenceId, UUID auctionId) {
        String refId = (referenceId != null && !referenceId.isBlank()) ? referenceId : auctionId.toString();
        // 1. Settle hold on winner's wallet
        Map<String, Object> settleReq = Map.of(
                "userId", winnerId,
                "operation", "SETTLE_HOLD",
                "amount", amount,
                "referenceId", refId,
                "referenceType", "AUCTION_DEPOSIT_FORFEIT_SETTLE",
                "description", "Khấu trừ tiền cọc vi phạm quá hạn thanh toán đấu giá #" + auctionId
        );

        try {
            restClient.post()
                    .uri("/api/v1/internal/wallets/escrow")
                    .header(INTERNAL_TOKEN_HEADER, internalToken)
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(settleReq)
                    .retrieve()
                    .toBodilessEntity();
            log.info("Settled hold deposit for defaulting winnerId={} auctionId={}", winnerId, auctionId);
        } catch (Exception ex) {
            log.error("Failed to settle hold deposit for winnerId={} auctionId={}: {}", winnerId, auctionId, ex.getMessage());
        }

        // 2. Q3: Credit forfeited deposit to Seller's wallet
        Map<String, Object> creditReq = Map.of(
                "userId", sellerId,
                "operation", "CREDIT_SELLER",
                "amount", amount,
                "referenceId", refId,
                "referenceType", "AUCTION_DEPOSIT_FORFEIT_CREDIT",
                "description", "Tiền cọc bồi thường từ người thắng vi phạm không thanh toán đấu giá #" + auctionId
        );

        try {
            restClient.post()
                    .uri("/api/v1/internal/wallets/escrow")
                    .header(INTERNAL_TOKEN_HEADER, internalToken)
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(creditReq)
                    .retrieve()
                    .toBodilessEntity();
            log.info("Credited forfeited deposit to sellerId={} auctionId={}", sellerId, auctionId);
        } catch (Exception ex) {
            log.error("Failed to credit forfeited deposit to sellerId={} auctionId={}: {}", sellerId, auctionId, ex.getMessage());
        }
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
