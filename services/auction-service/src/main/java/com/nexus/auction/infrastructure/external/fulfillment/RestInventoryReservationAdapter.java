package com.nexus.auction.infrastructure.external.fulfillment;

import com.nexus.auction.application.port.out.InventoryReservationPort;
import com.nexus.auction.domain.exception.AuctionErrorCode;
import com.nexus.common.exception.BusinessException;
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
public class RestInventoryReservationAdapter implements InventoryReservationPort {

    private static final Logger log = LoggerFactory.getLogger(RestInventoryReservationAdapter.class);
    private static final String INTERNAL_TOKEN_HEADER = "X-Internal-Token";
    public static final String DEFAULT_TOKEN = "nexus-internal-secret-token";

    private static final Set<String> ALLOWED_FALLBACK_PROFILES = Set.of("local", "dev", "test");
    private static final Set<String> FORBIDDEN_FALLBACK_PROFILES = Set.of("prod", "production", "staging", "default");

    private final RestClient restClient;
    private final String internalToken;
    private final boolean devFallbackEnabled;

    @Autowired
    public RestInventoryReservationAdapter(
            @Value("${nexus.services.fulfillment.url:${nexus.fulfillment.base-url:${FULFILLMENT_SERVICE_URL:http://localhost:8086}}}") String fulfillmentBaseUrl,
            @Value("${nexus.internal.token:nexus-internal-secret-token}") String internalToken,
            @Value("${nexus.auction.dev-fallback-enabled:${AUCTION_DEV_FALLBACK_ENABLED:false}}") boolean devFallbackEnabled,
            @Autowired(required = false) Environment environment
    ) {
        this.restClient = RestClient.builder().baseUrl(fulfillmentBaseUrl).build();
        this.internalToken = internalToken;

        // 1. Fail-closed startup check: Production/Staging MUST NOT use default or blank token
        if (environment != null && environment.getActiveProfiles() != null) {
            boolean isRestrictedEnv = Arrays.stream(environment.getActiveProfiles())
                    .anyMatch(p -> "prod".equalsIgnoreCase(p) || "production".equalsIgnoreCase(p) || "staging".equalsIgnoreCase(p));
            if (isRestrictedEnv && (internalToken == null || internalToken.isBlank() || DEFAULT_TOKEN.equals(internalToken))) {
                throw new IllegalStateException(
                        "Production/Staging environment requires a custom, securely configured 'nexus.internal.token' (NEXUS_INTERNAL_TOKEN). Using default or empty token is strictly forbidden (fail-closed startup)."
                );
            }
        }

        // 2. Allowlist-based Dev Fallback: Only local/dev/test can enable fallback. Staging, prod, production and default must fail-closed.
        this.devFallbackEnabled = resolveDevFallback(devFallbackEnabled, environment);
    }

    public RestInventoryReservationAdapter(
            String fulfillmentBaseUrl,
            String internalToken,
            boolean devFallbackEnabled
    ) {
        this(fulfillmentBaseUrl, internalToken, devFallbackEnabled, null);
    }

    public RestInventoryReservationAdapter(String fulfillmentBaseUrl, boolean devFallbackEnabled) {
        this(fulfillmentBaseUrl, DEFAULT_TOKEN, devFallbackEnabled, null);
    }

    private static boolean resolveDevFallback(boolean requestedFallback, Environment environment) {
        if (!requestedFallback) {
            return false;
        }
        if (environment == null || environment.getActiveProfiles() == null || environment.getActiveProfiles().length == 0) {
            log.warn("Dev fallback requested but no active profile set. Dev fallback is disallowed on default environment (fail-closed).");
            return false;
        }
        List<String> activeProfiles = Arrays.stream(environment.getActiveProfiles())
                .map(String::toLowerCase)
                .toList();

        boolean hasForbidden = activeProfiles.stream().anyMatch(FORBIDDEN_FALLBACK_PROFILES::contains);
        if (hasForbidden) {
            log.warn("Dev fallback is strictly disallowed on profile(s): {}. Forcing devFallbackEnabled=false (fail-closed).", activeProfiles);
            return false;
        }

        boolean isAllowed = activeProfiles.stream().anyMatch(ALLOWED_FALLBACK_PROFILES::contains);
        if (!isAllowed) {
            log.warn("Profile(s) {} not in allowlist for dev fallback {}. Forcing devFallbackEnabled=false.", activeProfiles, ALLOWED_FALLBACK_PROFILES);
            return false;
        }

        return true;
    }

    public boolean isDevFallbackEnabled() {
        return devFallbackEnabled;
    }

    @Override
    public ReservationResult reserveInventory(UUID skuId, UUID auctionId, int quantity, long ttlSeconds) {
        if (devFallbackEnabled) {
            String mockReservationId = "RES-AUC-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase();
            log.info("[DevFallback] Reserved inventory for skuId={} auctionId={} qty={} ttlSeconds={} -> reservationId={}",
                    skuId, auctionId, quantity, ttlSeconds, mockReservationId);
            return new ReservationResult(mockReservationId, true, "Dev reservation OK");
        }

        try {
            Map<String, Object> payload = Map.of(
                    "sku_id", skuId,
                    "reference_id", auctionId.toString(),
                    "reference_type", "AUCTION",
                    "quantity", quantity,
                    "ttl_seconds", ttlSeconds
            );

            var res = restClient.post()
                    .uri("/api/v1/internal/inventory/reservations")
                    .header(INTERNAL_TOKEN_HEADER, internalToken)
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(payload)
                    .retrieve()
                    .body(new ParameterizedTypeReference<Map<String, Object>>() {});

            String reservationId = null;
            if (res != null) {
                Object dataObj = res.get("data");
                if (dataObj instanceof Map<?, ?> dataMap) {
                    if (dataMap.get("reservationId") != null) {
                        reservationId = dataMap.get("reservationId").toString();
                    } else if (dataMap.get("reservation_id") != null) {
                        reservationId = dataMap.get("reservation_id").toString();
                    }
                }
                if (reservationId == null) {
                    if (res.get("reservationId") != null) {
                        reservationId = res.get("reservationId").toString();
                    } else if (res.get("reservation_id") != null) {
                        reservationId = res.get("reservation_id").toString();
                    }
                }
            }

            if (reservationId == null || reservationId.isBlank()) {
                reservationId = "RES-AUC-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase();
            }
            return new ReservationResult(reservationId, true, "Reserved successfully");
        } catch (HttpClientErrorException.Unauthorized ue) {
            log.error("Internal service authentication failed (401) calling Fulfillment Service");
            if (devFallbackEnabled) {
                String mockRes = "RES-AUC-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase();
                return new ReservationResult(mockRes, true, "Dev fallback reservation OK");
            }
            throw new BusinessException(AuctionErrorCode.INVENTORY_RESERVATION_FAILED,
                    "Lỗi xác thực hệ thống nội bộ với Fulfillment Service (401)");
        } catch (HttpClientErrorException.Conflict ce) {
            log.warn("Fulfillment inventory conflict (409) for skuId={} auctionId={}: {}", skuId, auctionId, ce.getResponseBodyAsString());
            if (devFallbackEnabled) {
                String mockRes = "RES-AUC-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase();
                return new ReservationResult(mockRes, true, "Dev fallback reservation OK");
            }
            throw new BusinessException(AuctionErrorCode.INVENTORY_RESERVATION_FAILED,
                    "Sản phẩm này hiện không đủ tồn kho khả dụng (đã hết hàng hoặc đang được giữ bởi đơn hàng khác).");
        } catch (HttpClientErrorException ex) {
            log.error("Fulfillment reserveInventory client error for skuId={} auctionId={}: {}", skuId, auctionId, ex.getMessage());
            if (devFallbackEnabled) {
                String mockRes = "RES-AUC-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase();
                return new ReservationResult(mockRes, true, "Dev fallback reservation OK");
            }
            String responseBody = ex.getResponseBodyAsString();
            if (responseBody.contains("INSUFFICIENT_STOCK") || responseBody.contains("out of stock")) {
                throw new BusinessException(AuctionErrorCode.INVENTORY_RESERVATION_FAILED,
                        "Sản phẩm này hiện không đủ tồn kho khả dụng (đã hết hàng hoặc đang được giữ bởi đơn hàng khác).");
            }
            throw new BusinessException(AuctionErrorCode.INVENTORY_RESERVATION_FAILED,
                    "Không thể khóa tồn kho từ Fulfillment Service: " + ex.getStatusText());
        } catch (Exception ex) {
            log.error("Fulfillment reserveInventory failed for skuId={} auctionId={}: {}", skuId, auctionId, ex.getMessage());
            if (devFallbackEnabled) {
                String mockRes = "RES-AUC-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase();
                return new ReservationResult(mockRes, true, "Dev fallback reservation OK");
            }
            throw new BusinessException(AuctionErrorCode.INVENTORY_RESERVATION_FAILED,
                    "Không thể khóa tồn kho từ Fulfillment Service: " + ex.getMessage());
        }
    }

    @Override
    public void releaseReservation(String reservationId, UUID skuId, UUID auctionId, String reason) {
        if (reservationId == null || reservationId.isBlank()) {
            return;
        }

        if (devFallbackEnabled) {
            log.info("[DevFallback] Released inventory reservation {} for auction {} reason={}", reservationId, auctionId, reason);
            return;
        }

        try {
            Map<String, Object> payload = Map.of(
                    "sku_id", skuId,
                    "reference_id", auctionId.toString(),
                    "reason", reason != null ? reason : "AUCTION_CANCELLED"
            );

            restClient.post()
                    .uri("/api/v1/internal/inventory/reservations/{reservationId}/release", reservationId)
                    .header(INTERNAL_TOKEN_HEADER, internalToken)
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(payload)
                    .retrieve()
                    .toBodilessEntity();
            log.info("Successfully released reservation {} for auction {}", reservationId, auctionId);
        } catch (Exception ex) {
            log.warn("Fulfillment releaseReservation failed for reservationId={} auctionId={}: {}",
                    reservationId, auctionId, ex.getMessage());
        }
    }
}
