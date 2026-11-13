package com.nexus.fulfillment.application.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.nexus.fulfillment.application.dto.ShippingDtos.CarrierQuote;
import com.nexus.fulfillment.application.dto.ShippingDtos.QuoteRequest;
import com.nexus.fulfillment.infrastructure.ghn.GhnClient;
import org.springframework.beans.factory.annotation.Autowired;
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

    private final GhnClient ghnClient;
    private final GhnPayloadFactory payloadFactory;
    private final GhnAddressValidator addressValidator;

    private record CachedQuote(BigDecimal fee, Instant eta, int days, Instant cachedAt) {}
    private final Map<String, CachedQuote> quoteCache = new ConcurrentHashMap<>();
    private static final Duration CACHE_TTL = Duration.ofMinutes(15);

    @Autowired
    public ShippingQuoteService(GhnClient ghnClient, GhnPayloadFactory payloadFactory,
                                GhnAddressValidator addressValidator) {
        this.ghnClient = ghnClient;
        this.payloadFactory = payloadFactory;
        this.addressValidator = addressValidator;
    }

    /** Kept for the sandbox integration test and other direct callers. */
    public ShippingQuoteService(GhnClient ghnClient, GhnPayloadFactory payloadFactory) {
        this(ghnClient, payloadFactory, new GhnAddressValidator(ghnClient));
    }

    public List<CarrierQuote> quote(QuoteRequest request) {
        var destination = addressValidator.canonicalize(request.destination());
        int serviceType = payloadFactory.serviceTypeFor(request.items(), request.totalWeightGrams());

        String cacheKey = (destination != null
                ? (destination.city().trim().toLowerCase() + ":"
                + destination.ward().trim().toLowerCase())
                : "")
                + ":" + serviceType
                + ":" + (request.totalWeightGrams() != null ? request.totalWeightGrams() : 0)
                + ":" + (request.orderValue() != null ? request.orderValue().toBigInteger() : 0);

        CachedQuote cached = quoteCache.get(cacheKey);
        if (cached != null && Duration.between(cached.cachedAt(), Instant.now()).compareTo(CACHE_TTL) < 0) {
            return List.of(new CarrierQuote(
                    UUID.randomUUID().toString(),
                    "GHN",
                    "Giao Hàng Nhanh",
                    String.valueOf(serviceType),
                    serviceType == 2 ? "Giao hàng nhẹ" : "Giao hàng nặng",
                    cached.fee(),
                    cached.days(),
                    cached.eta()));
        }

        Map<String, Object> body = payloadFactory.build(
                destination, request.items(), serviceType, false, null, null, request.orderValue(), null,
                request.totalWeightGrams(), request.lengthCm(), request.widthCm(), request.heightCm());

        JsonNode data = ghnClient.preview(body).path("data");
        BigDecimal fee = BigDecimal.valueOf(data.path("total_fee").asLong(0));
        Instant eta = parseInstant(data.path("expected_delivery_time").asText(null));
        int days = eta == null ? 3 : (int) Math.max(1, Math.ceil(Duration.between(Instant.now(), eta).toHours() / 24.0));

        if (quoteCache.size() > 500) {
            quoteCache.clear();
        }
        quoteCache.put(cacheKey, new CachedQuote(fee, eta, days, Instant.now()));

        return List.of(new CarrierQuote(
                UUID.randomUUID().toString(),
                "GHN",
                "Giao Hàng Nhanh",
                String.valueOf(serviceType),
                serviceType == 2 ? "Giao hàng nhẹ" : "Giao hàng nặng",
                fee,
                days,
                eta));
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

