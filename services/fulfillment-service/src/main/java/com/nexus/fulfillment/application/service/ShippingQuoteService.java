package com.nexus.fulfillment.application.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.nexus.common.exception.BusinessException;
import com.nexus.fulfillment.application.dto.ShippingDtos.Address;
import com.nexus.fulfillment.application.dto.ShippingDtos.CarrierQuote;
import com.nexus.fulfillment.application.dto.ShippingDtos.QuoteRequest;
import com.nexus.fulfillment.infrastructure.exception.FulfillmentErrorCode;
import com.nexus.fulfillment.infrastructure.ghn.GhnClient;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.lang.Nullable;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;

/** Phase 2: real-time shipping fee + ETA from GHN (preview endpoint supports 2-level address) with caching. */
@Service
public class ShippingQuoteService {

    private static final Logger log = LoggerFactory.getLogger(ShippingQuoteService.class);

    private static final String MODE_ENFORCE = "ENFORCE";
    private static final String MODE_SHADOW = "SHADOW";

    private final GhnClient ghnClient;
    private final GhnPayloadFactory payloadFactory;
    private final GhnAddressValidator addressValidator;
    @Nullable
    private final StringRedisTemplate redisTemplate;
    private String addressVerificationMode;

    private record CachedQuote(BigDecimal fee, Instant eta, int days, Instant cachedAt) {}
    private final Map<String, CachedQuote> quoteCache = new ConcurrentHashMap<>();
    private static final Duration CACHE_TTL = Duration.ofMinutes(30);
    private static final String REDIS_KEY_PREFIX = "fulfillment:shipping-quote:v2:";

    @Autowired
    public ShippingQuoteService(GhnClient ghnClient, GhnPayloadFactory payloadFactory,
                                GhnAddressValidator addressValidator,
                                @Nullable StringRedisTemplate redisTemplate,
                                @Value("${nexus.address.verification.mode:SHADOW}") String addressVerificationMode) {
        this.ghnClient = ghnClient;
        this.payloadFactory = payloadFactory;
        this.addressValidator = addressValidator;
        this.redisTemplate = redisTemplate;
        this.addressVerificationMode = normalizeVerificationMode(addressVerificationMode);
    }

    public ShippingQuoteService(GhnClient ghnClient, GhnPayloadFactory payloadFactory,
                                GhnAddressValidator addressValidator,
                                @Nullable StringRedisTemplate redisTemplate) {
        this(ghnClient, payloadFactory, addressValidator, redisTemplate, MODE_SHADOW);
    }

    /** Kept for the sandbox integration test and other direct callers. */
    public ShippingQuoteService(GhnClient ghnClient, GhnPayloadFactory payloadFactory) {
        this(ghnClient, payloadFactory, new GhnAddressValidator(ghnClient), null, MODE_SHADOW);
    }

    void setAddressVerificationMode(String addressVerificationMode) {
        this.addressVerificationMode = normalizeVerificationMode(addressVerificationMode);
    }

    private static String normalizeVerificationMode(String mode) {
        return (mode != null && MODE_ENFORCE.equalsIgnoreCase(mode.trim())) ? MODE_ENFORCE : MODE_SHADOW;
    }

    private record CanonicalizedDestination(Address address, boolean ghnMasterUnavailable, @Nullable Exception cause) {}

    public List<CarrierQuote> quote(QuoteRequest request) {
        if (request == null) {
            throw new BusinessException(FulfillmentErrorCode.INVALID_SHIPPING_ADDRESS);
        }
        CanonicalizedDestination canonicalized = canonicalizeForQuote(request.destination());
        Address destination = canonicalized.address();

        int serviceType = payloadFactory.serviceTypeFor(request.items(), request.totalWeightGrams());
        int weight = request.totalWeightGrams() != null && request.totalWeightGrams() > 0 ? request.totalWeightGrams() : 500;
        int weightTier = (weight / 500) * 500;
        long cappedOrderValue = request.orderValue() != null
                ? Math.min(Math.max(0L, request.orderValue().longValue()), 5_000_000L)
                : 0L;
        long orderValueTier = (cappedOrderValue / 500_000L) * 500_000L;

        String cityKey = destination != null && destination.city() != null ? destination.city().trim().toLowerCase() : "unknown";
        String wardKey = destination != null && destination.ward() != null ? destination.ward().trim().toLowerCase() : "unknown";
        String cacheKey = cityKey + ":" + wardKey + ":" + serviceType + ":" + weightTier + ":" + orderValueTier;

        CachedQuote cached = loadCachedQuote(cacheKey);
        if (cached != null) return carrierQuote(cached, serviceType);

        if (canonicalized.ghnMasterUnavailable()) {
            // GHN already timed out / was unreachable during master-data lookup under SHADOW mode;
            // return estimated quote immediately instead of burning another remote timeout on preview().
            Exception outageCause = canonicalized.cause() != null
                    ? canonicalized.cause()
                    : new BusinessException(FulfillmentErrorCode.GHN_UNAVAILABLE, "GHN master-data unavailable");
            return buildShadowFallbackQuote(destination, serviceType, request.totalWeightGrams(), request.orderValue(), outageCause);
        }

        try {
            Map<String, Object> body = payloadFactory.build(
                    destination, request.items(), serviceType, false, null, null, request.orderValue(), null,
                    request.totalWeightGrams(), request.lengthCm(), request.widthCm(), request.heightCm());

            JsonNode data;
            try {
                data = ghnClient.preview(body).path("data");
            } catch (BusinessException ex) {
                if (!GhnPayloadFactory.isToAddressConflict(ex)) {
                    throw ex;
                }
                log.warn("GHN preview hit TO_ADDRESS_CONFLICT, retrying with ward+province fallback");
                data = ghnClient.preview(payloadFactory.withWardProvinceToAddressFallback(body, destination, null))
                        .path("data");
            }
            BigDecimal fee = BigDecimal.valueOf(data.path("total_fee").asLong(0));
            boolean usedFallbackFee = false;
            if (fee.compareTo(BigDecimal.ZERO) <= 0) {
                fee = calculateResilientFee(destination, request.totalWeightGrams(), serviceType, request.orderValue());
                usedFallbackFee = true;
            }
            Instant eta = parseInstant(data.path("expected_delivery_time").asText(null));
            int days = eta == null ? estimateDeliveryDays(destination) : (int) Math.max(1, Math.ceil(Duration.between(Instant.now(), eta).toHours() / 24.0));
            if (eta == null) {
                eta = Instant.now().plus(Duration.ofDays(days));
            }

            CachedQuote freshQuote = new CachedQuote(fee, eta, days, Instant.now());
            if (!usedFallbackFee) {
                storeCachedQuote(cacheKey, freshQuote);
            }
            return carrierQuote(freshQuote, serviceType);
        } catch (BusinessException ex) {
            if (isDestinationAddressRejection(ex)) {
                throw new BusinessException(FulfillmentErrorCode.INVALID_SHIPPING_ADDRESS, ex.getMessage());
            }
            if (MODE_ENFORCE.equals(addressVerificationMode)) {
                throw ex;
            }
            return buildShadowFallbackQuote(destination, serviceType, request.totalWeightGrams(), request.orderValue(), ex);
        } catch (Exception ex) {
            if (MODE_ENFORCE.equals(addressVerificationMode)) {
                throw new BusinessException(FulfillmentErrorCode.GHN_UNAVAILABLE,
                        "GHN shipping quote service unavailable");
            }
            return buildShadowFallbackQuote(destination, serviceType, request.totalWeightGrams(), request.orderValue(), ex);
        }
    }

    private CanonicalizedDestination canonicalizeForQuote(@Nullable Address rawDestination) {
        try {
            return new CanonicalizedDestination(addressValidator.canonicalize(rawDestination), false, null);
        } catch (BusinessException ex) {
            if (isDestinationAddressRejection(ex)) {
                throw ex;
            }
            if (MODE_ENFORCE.equals(addressVerificationMode)) {
                throw ex;
            }
            log.warn("GHN master-data lookup unavailable during quote ({}); proceeding with basic 2-level validation under SHADOW mode",
                    ex.getMessage());
            return new CanonicalizedDestination(validateBasicDestinationStructure(rawDestination), true, ex);
        } catch (Exception ex) {
            if (MODE_ENFORCE.equals(addressVerificationMode)) {
                throw new BusinessException(FulfillmentErrorCode.GHN_UNAVAILABLE,
                        "GHN master-data canonicalization unavailable");
            }
            log.warn("GHN master-data lookup failed during quote ({}); proceeding with basic 2-level validation under SHADOW mode",
                    ex.getMessage());
            return new CanonicalizedDestination(validateBasicDestinationStructure(rawDestination), true, ex);
        }
    }

    private static Address validateBasicDestinationStructure(@Nullable Address address) {
        if (address == null || isBlank(address.city()) || isBlank(address.ward())) {
            throw new BusinessException(FulfillmentErrorCode.INVALID_SHIPPING_ADDRESS);
        }
        return address;
    }

    private static boolean isDestinationAddressRejection(BusinessException ex) {
        return ex.getErrorCode() == FulfillmentErrorCode.INVALID_SHIPPING_ADDRESS
                || GhnPayloadFactory.isToAddressConflict(ex);
    }

    private List<CarrierQuote> buildShadowFallbackQuote(
            Address destination,
            int serviceType,
            @Nullable Integer totalWeightGrams,
            @Nullable BigDecimal orderValue,
            Exception cause
    ) {
        log.warn("GHN quote preview unavailable under SHADOW mode ({}: {}). Returning estimated shipping quote (uncached).",
                cause.getClass().getSimpleName(), cause.getMessage());
        BigDecimal fee = calculateResilientFee(destination, totalWeightGrams, serviceType, orderValue);
        int days = estimateDeliveryDays(destination);
        Instant eta = Instant.now().plus(Duration.ofDays(days));

        CachedQuote fallbackQuote = new CachedQuote(fee, eta, days, Instant.now());
        return carrierQuote(fallbackQuote, serviceType);
    }

    private static boolean isBlank(@Nullable String value) {
        return value == null || value.isBlank();
    }

    private static BigDecimal calculateResilientFee(
            @Nullable Address destination,
            @Nullable Integer totalWeightGrams,
            int serviceType,
            @Nullable BigDecimal orderValue
    ) {
        String city = destination != null && destination.city() != null ? destination.city().toLowerCase() : "";
        BigDecimal fee;
        if (city.contains("hồ chí minh") || city.contains("ho chi minh") || city.contains("hcm") || city.contains("sài gòn") || city.contains("sai gon")) {
            fee = BigDecimal.valueOf(22000);
        } else if (city.contains("đồng nai") || city.contains("dong nai") || city.contains("bình dương") || city.contains("binh duong")
                || city.contains("long an") || city.contains("bà rịa") || city.contains("vũng tàu") || city.contains("tây ninh") || city.contains("tiền giang")) {
            fee = BigDecimal.valueOf(28000);
        } else {
            fee = BigDecimal.valueOf(34000);
        }

        int weight = totalWeightGrams != null && totalWeightGrams > 0 ? totalWeightGrams : 500;
        if (weight > 1000) {
            int extra500g = (int) Math.ceil((weight - 1000) / 500.0);
            fee = fee.add(BigDecimal.valueOf(extra500g * 3500L));
        }

        if (serviceType == 1) {
            fee = fee.add(BigDecimal.valueOf(10000));
        }

        long cappedInsuranceValue = orderValue != null
                ? Math.min(Math.max(0L, orderValue.longValue()), 5_000_000L)
                : 0L;
        if (cappedInsuranceValue > 1_000_000L) {
            fee = fee.add(BigDecimal.valueOf(Math.round(cappedInsuranceValue * 0.005)));
        }

        return fee;
    }

    private static int estimateDeliveryDays(@Nullable Address destination) {
        String city = destination != null && destination.city() != null ? destination.city().toLowerCase() : "";
        if (city.contains("hồ chí minh") || city.contains("ho chi minh") || city.contains("hcm") || city.contains("sài gòn") || city.contains("sai gon")) {
            return 2;
        } else if (city.contains("đồng nai") || city.contains("dong nai") || city.contains("bình dương") || city.contains("binh duong")
                || city.contains("long an") || city.contains("bà rịa") || city.contains("vũng tàu")) {
            return 2;
        }
        return 3;
    }

    private List<CarrierQuote> carrierQuote(CachedQuote quote, int serviceType) {
        return List.of(new CarrierQuote(
                UUID.randomUUID().toString(),
                "GHN",
                "Giao Hàng Nhanh",
                String.valueOf(serviceType),
                serviceType == 2 ? "Giao hàng nhẹ" : "Giao hàng nặng",
                quote.fee(),
                quote.days(),
                quote.eta()));
    }

    @Nullable
    private CachedQuote loadCachedQuote(String cacheKey) {
        CachedQuote local = quoteCache.get(cacheKey);
        if (isFresh(local)) return local;
        if (local != null) quoteCache.remove(cacheKey);

        if (redisTemplate == null) return null;
        try {
            String raw = redisTemplate.opsForValue().get(REDIS_KEY_PREFIX + cacheKey);
            CachedQuote redisQuote = decode(raw);
            if (redisQuote != null) quoteCache.put(cacheKey, redisQuote);
            return redisQuote;
        } catch (RuntimeException ignored) {
            // Redis makes repeated valid quotes faster, but must never make quoting unavailable.
            return null;
        }
    }

    private void storeCachedQuote(String cacheKey, CachedQuote quote) {
        if (quoteCache.size() > 500) quoteCache.clear();
        quoteCache.put(cacheKey, quote);
        if (redisTemplate == null) return;
        try {
            redisTemplate.opsForValue().set(REDIS_KEY_PREFIX + cacheKey, encode(quote), CACHE_TTL);
        } catch (RuntimeException ignored) {
            // The in-process cache still serves this instance if Redis is temporarily unavailable.
        }
    }

    private static boolean isFresh(@Nullable CachedQuote quote) {
        return quote != null && Duration.between(quote.cachedAt(), Instant.now()).compareTo(CACHE_TTL) < 0;
    }

    private static String encode(CachedQuote quote) {
        return quote.fee().toPlainString() + "|" + (quote.eta() == null ? "" : quote.eta()) + "|"
                + quote.days() + "|" + quote.cachedAt();
    }

    @Nullable
    private static CachedQuote decode(@Nullable String raw) {
        if (raw == null || raw.isBlank()) return null;
        try {
            String[] parts = raw.split("\\|", -1);
            if (parts.length != 4) return null;
            return new CachedQuote(new BigDecimal(parts[0]),
                    parts[1].isBlank() ? null : Instant.parse(parts[1]),
                    Integer.parseInt(parts[2]), Instant.parse(parts[3]));
        } catch (RuntimeException ex) {
            return null;
        }
    }

    static Instant parseInstant(String iso) {
        if (iso == null || iso.isBlank()) return null;
        try {
            return Instant.parse(iso);
        } catch (Exception e) {
            return null;
        }
    }
}
