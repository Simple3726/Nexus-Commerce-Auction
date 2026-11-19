package com.nexus.auction.infrastructure.external.wallet;

import com.nexus.auction.application.port.out.WalletBalancePort;
import com.nexus.auction.domain.exception.AuctionErrorCode;
import com.nexus.common.exception.BusinessException;
import java.math.BigDecimal;
import java.time.Duration;
import java.util.Arrays;
import java.util.Map;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.core.env.Environment;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;

/**
 * Fail-closed REST adapter calling user-service to fetch BUYER wallet balance before accepting bids.
 */
@Component
public class RestWalletBalanceAdapter implements WalletBalancePort {

    private static final Logger log = LoggerFactory.getLogger(RestWalletBalanceAdapter.class);
    private static final String INTERNAL_TOKEN_HEADER = "X-Internal-Token";
    private static final String DEFAULT_TOKEN = "nexus-internal-secret-token";

    private final RestClient restClient;
    private final String internalToken;

    @Autowired
    public RestWalletBalanceAdapter(
            @Value("${nexus.services.user.url:${nexus.user.base-url:${USER_SERVICE_URL:http://localhost:8081}}}") String userBaseUrl,
            @Value("${nexus.internal.token:nexus-internal-secret-token}") String internalToken,
            @Autowired(required = false) Environment environment
    ) {
        SimpleClientHttpRequestFactory requestFactory = new SimpleClientHttpRequestFactory();
        requestFactory.setConnectTimeout(Duration.ofSeconds(3));
        requestFactory.setReadTimeout(Duration.ofSeconds(3));

        this.restClient = RestClient.builder()
                .baseUrl(userBaseUrl)
                .requestFactory(requestFactory)
                .build();
        this.internalToken = internalToken;

        if (environment != null && environment.getActiveProfiles() != null) {
            boolean isRestrictedEnv = Arrays.stream(environment.getActiveProfiles())
                    .anyMatch(p -> "prod".equalsIgnoreCase(p) || "production".equalsIgnoreCase(p) || "staging".equalsIgnoreCase(p));
            if (isRestrictedEnv && (internalToken == null || internalToken.isBlank() || DEFAULT_TOKEN.equals(internalToken))) {
                throw new IllegalStateException(
                        "Production/Staging environment requires a custom 'nexus.internal.token' (NEXUS_INTERNAL_TOKEN)."
                );
            }
        }
    }

    public RestWalletBalanceAdapter(String userBaseUrl, String internalToken) {
        this(userBaseUrl, internalToken, null);
    }

    @Override
    public WalletBalanceSnapshot getBuyerBalance(UUID userId) {
        if (userId == null) {
            throw new BusinessException(AuctionErrorCode.WALLET_VERIFICATION_UNAVAILABLE);
        }
        try {
            Map<String, Object> response = restClient.get()
                    .uri("/api/v1/internal/wallets/{userId}/balance?type=BUYER", userId)
                    .header(INTERNAL_TOKEN_HEADER, internalToken)
                    .retrieve()
                    .body(new ParameterizedTypeReference<Map<String, Object>>() {});

            if (response != null && response.get("data") instanceof Map<?, ?> data) {
                BigDecimal balance = parseDecimal(data.get("balance"));
                BigDecimal holdBalance = parseDecimal(data.get("holdBalance"));
                BigDecimal availableBalance = data.get("availableBalance") != null
                        ? parseDecimal(data.get("availableBalance"))
                        : balance.subtract(holdBalance).max(BigDecimal.ZERO);
                Object rawStatus = data.get("status");
                String status = rawStatus != null ? rawStatus.toString() : "ACTIVE";
                return new WalletBalanceSnapshot(balance, holdBalance, availableBalance, status);
            }

            log.warn("Empty response payload from user-service wallet balance lookup for userId={}", userId);
            throw new BusinessException(AuctionErrorCode.WALLET_VERIFICATION_UNAVAILABLE);
        } catch (BusinessException ex) {
            throw ex;
        } catch (Exception ex) {
            log.warn("Fail-closed rejecting bid: cannot verify wallet balance for userId={}: {}", userId, ex.getMessage());
            throw new BusinessException(
                    AuctionErrorCode.WALLET_VERIFICATION_UNAVAILABLE,
                    "Không thể xác thực số dư Ví Nexus lúc này, vui lòng thử lại sau"
            );
        }
    }

    private static BigDecimal parseDecimal(Object value) {
        if (value == null) {
            return BigDecimal.ZERO;
        }
        try {
            return new BigDecimal(value.toString().trim());
        } catch (NumberFormatException ex) {
            return BigDecimal.ZERO;
        }
    }
}
