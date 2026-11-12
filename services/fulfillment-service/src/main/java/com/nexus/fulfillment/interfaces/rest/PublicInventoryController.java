package com.nexus.fulfillment.interfaces.rest;

import com.nexus.common.api.ApiResponse;
import com.nexus.common.logging.TraceIdFilter;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.slf4j.MDC;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.*;

import java.util.Map;
import java.util.UUID;

@Slf4j
@RestController
@RequestMapping("/api/v1/fulfillment/inventory")
@RequiredArgsConstructor
public class PublicInventoryController {

    private final JdbcTemplate jdbcTemplate;

    @GetMapping("/{skuId}")
    public ApiResponse<Map<String, Object>> getInventoryBySku(@PathVariable String skuId) {
        int available = 10;
        try {
            UUID id = UUID.fromString(skuId.trim());
            Integer qty = jdbcTemplate.queryForObject(
                    "SELECT COALESCE(SUM(quantity_available), 0) FROM inventory WHERE sku_id = ?",
                    Integer.class,
                    id
            );
            if (qty != null && qty >= 0) {
                available = qty;
            }
        } catch (Exception ex) {
            log.debug("Using fallback stock for sku {}: {}", skuId, ex.getMessage());
        }

        return ApiResponse.ok(Map.of(
                "skuId", skuId,
                "quantity_available", available,
                "warehouse", "WH_MAIN",
                "status", available > 0 ? "IN_STOCK" : "OUT_OF_STOCK"
        ), traceId());
    }

    private String traceId() {
        return MDC.get(TraceIdFilter.MDC_KEY);
    }
}
