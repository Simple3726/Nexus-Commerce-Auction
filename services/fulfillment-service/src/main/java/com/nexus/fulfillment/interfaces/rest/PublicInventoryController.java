package com.nexus.fulfillment.interfaces.rest;

import com.nexus.common.api.ApiResponse;
import com.nexus.common.logging.TraceIdFilter;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.slf4j.MDC;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.*;

import java.util.List;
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
        int available = 0;
        String resolvedWh = "WH_MAIN";
        try {
            UUID id = null;
            try {
                id = UUID.fromString(skuId.trim());
            } catch (Exception ignored) {
            }

            Integer qty = null;
            UUID activeWhId = resolveActiveWarehouseId();

            if (id != null) {
                // 1. Direct variant UUID lookup in primary active warehouse
                if (activeWhId != null) {
                    try {
                        qty = jdbcTemplate.queryForObject(
                                "SELECT quantity_available FROM inventory WHERE sku_id = ? AND warehouse_id = ?",
                                Integer.class,
                                id,
                                activeWhId
                        );
                    } catch (Exception ignored) {
                    }
                }

                // If not found in primary warehouse, check if exists in any inventory row
                if (qty == null) {
                    try {
                        qty = jdbcTemplate.queryForObject(
                                "SELECT quantity_available FROM inventory WHERE sku_id = ? LIMIT 1",
                                Integer.class,
                                id
                        );
                    } catch (Exception ignored) {
                    }
                }

                // If still null, check if this UUID is a variant in catalog_svc.product_variants
                if (qty == null) {
                    try {
                        qty = jdbcTemplate.queryForObject(
                                "SELECT stock_quantity FROM catalog_svc.product_variants WHERE id = ?",
                                Integer.class,
                                id
                        );
                    } catch (Exception ignored) {
                    }
                }

                // If not found as variant, check if the UUID passed was product_id (sum all product variants in active warehouse)
                if (qty == null || qty == 0) {
                    try {
                        qty = jdbcTemplate.queryForObject(
                                "SELECT COALESCE(SUM(v.stock_quantity), 0) " +
                                "FROM catalog_svc.product_variants v " +
                                "WHERE v.product_id = ?",
                                Integer.class,
                                id
                        );
                    } catch (Exception ignored) {
                    }
                }
            } else {
                // 2. Lookup by SKU code (e.g. SKU-30000001-... or NX-...)
                if (activeWhId != null) {
                    try {
                        qty = jdbcTemplate.queryForObject(
                                "SELECT i.quantity_available " +
                                "FROM inventory i " +
                                "JOIN catalog_svc.product_variants v ON i.sku_id = v.id " +
                                "WHERE UPPER(v.sku) = UPPER(?) AND i.warehouse_id = ?",
                                Integer.class,
                                skuId.trim(),
                                activeWhId
                        );
                    } catch (Exception ignored) {
                    }
                }

                if (qty == null) {
                    try {
                        qty = jdbcTemplate.queryForObject(
                                "SELECT v.stock_quantity " +
                                "FROM catalog_svc.product_variants v " +
                                "WHERE UPPER(v.sku) = UPPER(?)",
                                Integer.class,
                                skuId.trim()
                        );
                    } catch (Exception ignored) {
                    }
                }
            }

            if (qty != null && qty >= 0) {
                available = qty;
            }
        } catch (Exception ex) {
            log.debug("Failed to resolve inventory for sku {}: {}", skuId, ex.getMessage());
        }

        return ApiResponse.ok(Map.of(
                "skuId", skuId,
                "quantity_available", available,
                "warehouse", resolvedWh,
                "status", available > 0 ? "IN_STOCK" : "OUT_OF_STOCK"
        ), traceId());
    }

    private UUID resolveActiveWarehouseId() {
        try {
            List<UUID> ids = jdbcTemplate.queryForList(
                    "SELECT warehouse_id FROM warehouse WHERE status = 'ACTIVE' ORDER BY created_at ASC LIMIT 1",
                    UUID.class
            );
            return ids.isEmpty() ? null : ids.get(0);
        } catch (Exception e) {
            return null;
        }
    }

    private String traceId() {
        return MDC.get(TraceIdFilter.MDC_KEY);
    }
}
