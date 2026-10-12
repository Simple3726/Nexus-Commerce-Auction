package com.nexus.catalog.application.dto.response;

import com.fasterxml.jackson.annotation.JsonInclude;

import java.util.LinkedHashMap;
import java.util.Map;

@JsonInclude(JsonInclude.Include.ALWAYS)
public record ProductListEnvelope(
    boolean success,
    String message,
    ProductListData data,
    Map<String, DependencyMetadata> dependencies
) {
    public static Map<String, DependencyMetadata> defaultDependencies() {
        Map<String, DependencyMetadata> map = new LinkedHashMap<>();
        map.put("seller", new DependencyMetadata("PENDING", "User", null));
        map.put("reviews", new DependencyMetadata("PENDING", null, null));
        map.put("inventory", new DependencyMetadata("PENDING", "Fulfillment", null));
        map.put("original_price", new DependencyMetadata("PENDING", null, null, "NOT_DEFINED"));
        return map;
    }

    public static ProductListEnvelope of(ProductListData data) {
        return new ProductListEnvelope(true, "Request processed successfully", data, defaultDependencies());
    }
}
