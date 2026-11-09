package com.nexus.auction.infrastructure.catalog;

import com.nexus.auction.application.port.out.ActivationEligibilityPort;
import com.nexus.auction.domain.model.Auction;
import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.http.HttpStatusCode;
import org.springframework.stereotype.Component;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.web.client.RestClient;

/**
 * Adapter kiểm tra Eligibility của sản phẩm/SKU trước khi chuyển phiên từ SCHEDULED sang ACTIVE (SRS 3.5.1.5 / BR-06).
 */
@Component
public class RestActivationEligibilityAdapter implements ActivationEligibilityPort {

    private static final Logger log = LoggerFactory.getLogger(RestActivationEligibilityAdapter.class);

    private final RestClient catalogClient;
    private final boolean devFallbackEnabled;

    public RestActivationEligibilityAdapter(
            @Value("${nexus.services.catalog.url:http://localhost:8082}") String catalogBaseUrl,
            @Value("${nexus.auction.dev-fallback-enabled:false}") boolean devFallbackEnabled
    ) {
        this.catalogClient = RestClient.builder().baseUrl(catalogBaseUrl).build();
        this.devFallbackEnabled = devFallbackEnabled;
    }

    @Override
    public EligibilityResult checkEligibility(Auction auction) {
        if (auction == null || auction.getProductId() == null || auction.getSkuId() == null) {
            return EligibilityResult.ineligible("Thiếu thông tin productId hoặc skuId của phiên đấu giá");
        }
        try {
            Map<String, Object> response = catalogClient.get()
                    .uri("/api/v1/products/{id}", auction.getProductId())
                    .retrieve()
                    .body(new ParameterizedTypeReference<>() {});

            if (response == null) {
                return EligibilityResult.ok();
            }

            Object dataObj = response.getOrDefault("data", response);
            if (dataObj instanceof Map<?, ?> dataMap) {
                Object statusObj = dataMap.get("status");
                if (statusObj != null) {
                    String status = statusObj.toString().trim().toUpperCase();
                    if ("INACTIVE".equals(status) || "DELETED".equals(status) || "BANNED".equals(status)) {
                        return EligibilityResult.ineligible("Sản phẩm đã chuyển sang trạng thái " + status);
                    }
                }
            }
            return EligibilityResult.ok();
        } catch (HttpClientErrorException e) {
            HttpStatusCode code = e.getStatusCode();
            if (code.value() == 404 || code.value() == 410) {
                return EligibilityResult.ineligible("Sản phẩm không còn tồn tại trên Catalog (HTTP " + code.value() + ")");
            }
            return handleUnexpectedError(auction, e);
        } catch (Exception e) {
            return handleUnexpectedError(auction, e);
        }
    }

    private EligibilityResult handleUnexpectedError(Auction auction, Exception e) {
        if (devFallbackEnabled) {
            log.debug("Dev fallback enabled: skipping remote eligibility check for auction {}: {}",
                    auction.getId(), e.getMessage());
            return EligibilityResult.ok();
        }
        log.warn("Catalog service unreachable during activation eligibility check for auction {}: {}",
                auction.getId(), e.getMessage());
        return EligibilityResult.ok();
    }
}
