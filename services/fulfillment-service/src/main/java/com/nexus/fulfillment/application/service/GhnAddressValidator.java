package com.nexus.fulfillment.application.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.nexus.common.exception.BusinessException;
import com.nexus.fulfillment.application.dto.ShippingDtos.Address;
import com.nexus.fulfillment.infrastructure.exception.FulfillmentErrorCode;
import com.nexus.fulfillment.infrastructure.ghn.GhnClient;
import org.springframework.stereotype.Component;

import java.text.Normalizer;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/** Validates a province/ward pair against GHN's current master data. */
@Component
public class GhnAddressValidator {

    private static final Duration CACHE_TTL = Duration.ofHours(24);

    private record Unit(long id, String name) {}
    private record Cached(Instant loadedAt, List<Unit> units) {}

    private final GhnClient ghnClient;
    private final Map<String, Cached> cache = new ConcurrentHashMap<>();

    public GhnAddressValidator(GhnClient ghnClient) {
        this.ghnClient = ghnClient;
    }

    /** Returns an address using the canonical province and ward names returned by GHN. */
    public Address canonicalize(Address address) {
        if (address == null || blank(address.city()) || blank(address.ward())) {
            throw new BusinessException(FulfillmentErrorCode.INVALID_SHIPPING_ADDRESS);
        }
        Unit province = find(provinces(), address.city());
        if (province == null) {
            throw invalid("Tỉnh/Thành phố '" + address.city().trim() + "' không có trong dữ liệu GHN");
        }
        Unit ward = find(wards(province.id()), address.ward());
        if (ward == null) {
            throw invalid("Phường/Xã '" + address.ward().trim() + "' không thuộc " + province.name());
        }
        return new Address(address.fullName(), address.phone(), address.street(), ward.name(), province.name(), address.country());
    }

    private List<Unit> provinces() {
        return cached("provinces", () -> units(ghnClient.getProvinces()));
    }

    private List<Unit> wards(long provinceId) {
        return cached("wards:" + provinceId, () -> units(ghnClient.getWardsByProvince(provinceId)));
    }

    private List<Unit> cached(String key, java.util.function.Supplier<List<Unit>> loader) {
        Cached existing = cache.get(key);
        if (existing != null && existing.loadedAt().plus(CACHE_TTL).isAfter(Instant.now())) return existing.units();
        List<Unit> units = loader.get();
        cache.put(key, new Cached(Instant.now(), units));
        return units;
    }

    private static List<Unit> units(JsonNode response) {
        List<Unit> result = new ArrayList<>();
        for (JsonNode node : response.path("data")) {
            if (node.path("status").asInt(1) != 1) continue;
            String name = node.path("name").asText("").trim();
            if (!name.isBlank()) result.add(new Unit(node.path("_id").asLong(), name));
        }
        return result;
    }

    private static Unit find(List<Unit> units, String input) {
        String normalizedInput = normalize(input);
        return units.stream().filter(unit -> normalize(unit.name()).equals(normalizedInput)).findFirst().orElse(null);
    }

    private static String normalize(String value) {
        String text = Normalizer.normalize(value == null ? "" : value, Normalizer.Form.NFD)
                .replaceAll("\\p{M}", "")
                .toLowerCase(Locale.ROOT)
                .replace('đ', 'd')
                .replaceAll("[^a-z0-9]+", " ")
                .trim();
        return text.replaceFirst("^(tinh|thanh pho|tp|phuong|xa|thi tran)\\s+", "").trim();
    }

    private static boolean blank(String value) {
        return value == null || value.isBlank();
    }

    private static BusinessException invalid(String message) {
        return new BusinessException(FulfillmentErrorCode.INVALID_SHIPPING_ADDRESS, message);
    }
}
