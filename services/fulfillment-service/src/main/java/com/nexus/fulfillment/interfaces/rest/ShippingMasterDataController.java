package com.nexus.fulfillment.interfaces.rest;

import com.fasterxml.jackson.databind.JsonNode;
import com.nexus.fulfillment.infrastructure.ghn.GhnClient;
import org.springframework.web.bind.annotation.*;

import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Address master data for the 2-level model (province -> ward), proxied/cached from GHN
 * (v3/master-data). The returned `name` values are exactly what must be sent back as
 * city (province) / ward when requesting quotes or creating shipments.
 */
@RestController
@RequestMapping({"/api/v1/shipping/master-data", "/api/v1/fulfillment/master-data"})
public class ShippingMasterDataController {

    public record Unit(long id, String name) {
    }

    private record Cached(Instant at, List<Unit> data) {
    }

    private static final Duration TTL = Duration.ofHours(24);

    private final GhnClient ghnClient;
    private final Map<String, Cached> cache = new ConcurrentHashMap<>();

    public ShippingMasterDataController(GhnClient ghnClient) {
        this.ghnClient = ghnClient;
    }

    @GetMapping("/provinces")
    public List<Unit> provinces() {
        return cached("provinces", () -> toUnits(ghnClient.getProvinces()));
    }

    @GetMapping("/provinces/{provinceId}/wards")
    public List<Unit> wards(@PathVariable long provinceId) {
        return cached("wards:" + provinceId, () -> toUnits(ghnClient.getWardsByProvince(provinceId)));
    }

    private List<Unit> cached(String key, java.util.function.Supplier<List<Unit>> loader) {
        Cached c = cache.get(key);
        if (c != null && c.at().plus(TTL).isAfter(Instant.now())) return c.data();
        List<Unit> data = loader.get();
        cache.put(key, new Cached(Instant.now(), data));
        return data;
    }

    private static List<Unit> toUnits(JsonNode res) {
        List<Unit> out = new ArrayList<>();
        for (JsonNode n : res.path("data")) {
            if (n.path("status").asInt(1) != 1) continue;
            out.add(new Unit(n.path("_id").asLong(), n.path("name").asText()));
        }
        out.sort((a, b) -> a.name().compareToIgnoreCase(b.name()));
        return out;
    }
}

