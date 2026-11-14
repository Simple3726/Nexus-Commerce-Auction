package com.nexus.user.infrastructure.tax;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.nexus.user.application.dto.TaxVerificationResult;
import com.nexus.user.application.port.TaxLookupPort;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Component;
import org.springframework.web.client.HttpStatusCodeException;
import org.springframework.web.client.RestTemplate;

import java.time.Duration;

@Slf4j
@Component
@RequiredArgsConstructor
public class VietQRTaxLookupAdapter implements TaxLookupPort {

    private final RestTemplate restTemplate;
    private final ObjectMapper objectMapper;
    private final StringRedisTemplate redisTemplate;

    @Value("${nexus.tax.vietqr-url:https://api.vietqr.io/v2/business}")
    private String vietqrBaseUrl;

    @Value("${nexus.tax.cache-ttl-seconds:86400}")
    private long cacheTtlSeconds;

    private static final String CACHE_PREFIX = "tax:lookup:";

    @Override
    public TaxVerificationResult verifyTaxCode(String taxCode) {
        if (taxCode == null || taxCode.isBlank()) {
            return new TaxVerificationResult(taxCode, null, null, null, false, "Tax code cannot be empty");
        }

        String cleanedTaxCode = taxCode.trim();
        String cacheKey = CACHE_PREFIX + cleanedTaxCode;

        // 1. Check Redis Cache
        try {
            String cached = redisTemplate.opsForValue().get(cacheKey);
            if (cached != null) {
                log.debug("Cache hit for tax lookup: {}", cleanedTaxCode);
                return objectMapper.readValue(cached, TaxVerificationResult.class);
            }
        } catch (Exception e) {
            log.warn("Redis error reading tax cache for {}: {}", cleanedTaxCode, e.getMessage());
        }

        // 2. Call VietQR API
        String url = vietqrBaseUrl.replaceAll("/+$", "") + "/" + cleanedTaxCode;
        try {
            log.info("Calling VietQR API for tax code: {}", cleanedTaxCode);
            ResponseEntity<String> response = restTemplate.getForEntity(url, String.class);

            if (response.getStatusCode().is2xxSuccessful() && response.getBody() != null) {
                JsonNode root = objectMapper.readTree(response.getBody());
                String code = root.path("code").asText("");
                String desc = root.path("desc").asText("");

                if ("00".equals(code)) {
                    JsonNode data = root.path("data");
                    String businessName = data.path("name").asText(null);
                    String internationalName = data.path("internationalName").asText(null);
                    String address = data.path("address").asText(null);

                    TaxVerificationResult result = new TaxVerificationResult(
                            cleanedTaxCode,
                            businessName,
                            internationalName,
                            address,
                            true,
                            "Tax code verified successfully"
                    );

                    cacheResult(cacheKey, result, Duration.ofSeconds(cacheTtlSeconds));
                    return result;
                } else {
                    TaxVerificationResult result = new TaxVerificationResult(
                            cleanedTaxCode,
                            null,
                            null,
                            null,
                            false,
                            "VietQR: " + desc
                    );
                    cacheResult(cacheKey, result, Duration.ofHours(1));
                    return result;
                }
            } else {
                return new TaxVerificationResult(
                        cleanedTaxCode,
                        null,
                        null,
                        null,
                        false,
                        "VietQR returned status: " + response.getStatusCode()
                );
            }
        } catch (HttpStatusCodeException e) {
            if (e.getStatusCode().value() == 429) {
                log.warn("VietQR rate limit exceeded (HTTP 429) for taxCode {}", cleanedTaxCode);
                return new TaxVerificationResult(
                        cleanedTaxCode,
                        null,
                        null,
                        null,
                        false,
                        "VietQR rate limit exceeded (HTTP 429). Please verify manually or retry later."
                );
            }
            log.warn("VietQR HTTP error for taxCode {}: {}", cleanedTaxCode, e.getMessage());
            return new TaxVerificationResult(
                    cleanedTaxCode,
                    null,
                    null,
                    null,
                    false,
                    "VietQR error: " + e.getStatusCode()
            );
        } catch (Exception e) {
            log.warn("VietQR connection error for taxCode {}: {}", cleanedTaxCode, e.getMessage());
            return new TaxVerificationResult(
                    cleanedTaxCode,
                    null,
                    null,
                    null,
                    false,
                    "VietQR service unavailable: " + e.getMessage()
            );
        }
    }

    private void cacheResult(String key, TaxVerificationResult result, Duration ttl) {
        try {
            String json = objectMapper.writeValueAsString(result);
            redisTemplate.opsForValue().set(key, json, ttl);
        } catch (Exception e) {
            log.warn("Failed to cache tax lookup result: {}", e.getMessage());
        }
    }
}

