package com.nexus.fulfillment.application.service;

import com.nexus.common.exception.BusinessException;
import com.nexus.fulfillment.application.dto.*;
import com.nexus.fulfillment.infrastructure.exception.FulfillmentErrorCode;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.sql.Timestamp;
import java.time.Instant;
import com.nexus.fulfillment.infrastructure.client.CatalogInternalClient;
import java.util.*;

@Slf4j
@Service
@RequiredArgsConstructor
public class SellerInventoryService {

    /**
     * Số lượng có thể bán của một SKU (đã trừ hàng đang giữ & không khả dụng). Nếu SKU chưa có dòng
     * inventory thì dùng tồn kho catalog làm giá trị dự phòng.
     */
    private static final String AVAILABLE_EXPR = "COALESCE(inv.quantity_available, pv.stock_quantity, 0)";

    private final JdbcTemplate jdbcTemplate;
    private final CatalogInternalClient catalogInternalClient;

    @Transactional(readOnly = true)
    public PagedResponse<SellerInventoryItemDto> getSellerInventory(
            UUID sellerId, String status, String category, String search, int page, int size) {
        if (sellerId == null) {
            throw new BusinessException(FulfillmentErrorCode.UNAUTHORIZED, "Seller ID is required");
        }

        int limit = Math.max(1, size);
        int currentPage = Math.max(1, page);
        int offset = (currentPage - 1) * limit;

        // Một SKU có thể có nhiều dòng inventory (mỗi kho một dòng). Gộp (SUM) theo SKU để tránh
        // trả trùng dòng / lấy nhầm dòng của kho khác, và để khớp cách createReservation tính tồn.
        // "Khả dụng" = on_hand - reserved - unavailable (hàng đang giữ cho đơn/đấu giá KHÔNG còn bán được),
        // đây cũng là con số buyer nhìn thấy nên trạng thái kho phải dựa trên available chứ không phải on_hand.
        StringBuilder whereClause = new StringBuilder("""
            FROM catalog_svc.product_variants pv
            JOIN catalog_svc.products p ON pv.product_id = p.id AND p.deleted_at IS NULL
            LEFT JOIN catalog_svc.categories c ON p.category_id = c.id
            LEFT JOIN (
                SELECT sku_id,
                       SUM(quantity_on_hand)      AS quantity_on_hand,
                       SUM(quantity_reserved)     AS quantity_reserved,
                       SUM(quantity_available)    AS quantity_available,
                       MIN(low_stock_threshold)   AS low_stock_threshold
                FROM fulfillment_svc.inventory
                GROUP BY sku_id
            ) inv ON pv.id = inv.sku_id
            LEFT JOIN catalog_svc.product_images pi ON p.id = pi.product_id AND pi.is_primary = TRUE
            WHERE p.seller_id = ? AND pv.deleted_at IS NULL
        """);

        List<Object> params = new ArrayList<>();
        params.add(sellerId);

        if (search != null && !search.isBlank()) {
            String searchPattern = "%" + search.trim().toLowerCase() + "%";
            whereClause.append(" AND (LOWER(p.name) LIKE ? OR LOWER(pv.sku) LIKE ? OR LOWER(pv.variant_name) LIKE ?)");
            params.add(searchPattern);
            params.add(searchPattern);
            params.add(searchPattern);
        }

        if (category != null && !category.isBlank() && !"ALL_CATEGORIES".equalsIgnoreCase(category)) {
            whereClause.append(" AND (LOWER(c.name) = ? OR CAST(c.id AS text) = ?)");
            params.add(category.trim().toLowerCase());
            params.add(category.trim());
        }

        if (status != null && !status.isBlank() && !"ALL".equalsIgnoreCase(status)) {
            switch (status.toUpperCase()) {
                case "LOW_STOCK" -> whereClause.append(
                        " AND (" + AVAILABLE_EXPR + " <= COALESCE(inv.low_stock_threshold, 5) AND " + AVAILABLE_EXPR + " > 0)");
                case "OUT_OF_STOCK" -> whereClause.append(
                        " AND (" + AVAILABLE_EXPR + " = 0)");
                case "IN_STOCK" -> whereClause.append(
                        " AND (" + AVAILABLE_EXPR + " > COALESCE(inv.low_stock_threshold, 5))");
            }
        }

        String countSql = "SELECT count(pv.id) " + whereClause;
        Long totalElements = jdbcTemplate.queryForObject(countSql, Long.class, params.toArray());
        if (totalElements == null) {
            totalElements = 0L;
        }

        String dataSql = "SELECT pv.id AS sku_id, p.id AS product_id, pv.sku, p.name AS product_name, "
                + "pv.variant_name, c.name AS category_name, pi.image_url, "
                + "COALESCE(pv.price, p.display_price, 0) AS display_price, "
                + "COALESCE(inv.quantity_on_hand, pv.stock_quantity, 0) AS quantity_on_hand, "
                + "COALESCE(inv.quantity_reserved, 0) AS quantity_reserved, "
                + "GREATEST(0, " + AVAILABLE_EXPR + ") AS quantity_available, "
                + "COALESCE(inv.low_stock_threshold, 5) AS low_stock_threshold "
                + whereClause + " ORDER BY p.created_at DESC, pv.sku ASC LIMIT ? OFFSET ?";

        List<Object> queryParams = new ArrayList<>(params);
        queryParams.add(limit);
        queryParams.add(offset);

        List<SellerInventoryItemDto> items = jdbcTemplate.query(dataSql, (rs, rowNum) -> {
            UUID skuId = (UUID) rs.getObject("sku_id");
            UUID productId = (UUID) rs.getObject("product_id");
            String sku = rs.getString("sku");
            String productName = rs.getString("product_name");
            String variantName = rs.getString("variant_name");
            String categoryName = rs.getString("category_name");
            String imageUrl = rs.getString("image_url");
            BigDecimal displayPrice = rs.getBigDecimal("display_price");
            int onHand = rs.getInt("quantity_on_hand");
            int reserved = rs.getInt("quantity_reserved");
            int available = rs.getInt("quantity_available");
            int threshold = rs.getInt("low_stock_threshold");

            return SellerInventoryItemDto.builder()
                    .id(skuId)
                    .skuId(skuId)
                    .productId(productId)
                    .sku(sku)
                    .skuCode(sku)
                    .name(productName)
                    .productName(productName)
                    .variantName(variantName != null ? variantName : "")
                    .category(categoryName != null ? categoryName : "Chung")
                    .categoryName(categoryName != null ? categoryName : "Chung")
                    .thumbnail(imageUrl)
                    .imageUrl(imageUrl)
                    .displayPrice(displayPrice)
                    .quantityOnHand(onHand)
                    .quantityReserved(reserved)
                    .quantityAvailable(available)
                    .lowStockThreshold(threshold)
                    .stock(onHand)
                    .build();
        }, queryParams.toArray());

        int totalPages = Math.max(1, (int) Math.ceil((double) totalElements / limit));
        return new PagedResponse<>(items, currentPage, limit, totalElements, totalPages);
    }

    @Transactional
    public AdjustStockResponse adjustStock(UUID sellerId, String actorName, AdjustStockRequest request) {
        if (sellerId == null) {
            throw new BusinessException(FulfillmentErrorCode.UNAUTHORIZED, "Seller ID is required");
        }
        if (request == null || request.skuId() == null) {
            throw new BusinessException(FulfillmentErrorCode.INVALID_EVENT_PAYLOAD, "SKU ID is required");
        }

        UUID skuId = request.skuId();
        int targetStock = Math.max(0, request.newStock() != null ? request.newStock() : 0);
        String reason = request.reason() != null && !request.reason().isBlank() ? request.reason().trim() : "Điều chỉnh tồn kho";
        String notes = request.notes() != null ? request.notes().trim() : "";
        String resolvedActor = actorName != null && !actorName.isBlank() ? actorName.trim() : "Đối tác bán hàng";

        // 1. Verify SKU ownership
        List<Map<String, Object>> skuRows = jdbcTemplate.queryForList("""
            SELECT pv.id AS sku_id, p.id AS product_id, p.seller_id, pv.sku, p.name AS product_name,
                   pv.variant_name, c.name AS category_name, pi.image_url,
                   COALESCE(pv.price, p.display_price, 0) AS display_price
            FROM catalog_svc.product_variants pv
            JOIN catalog_svc.products p ON pv.product_id = p.id
            LEFT JOIN catalog_svc.categories c ON p.category_id = c.id
            LEFT JOIN catalog_svc.product_images pi ON p.id = pi.product_id AND pi.is_primary = TRUE
            WHERE pv.id = ?
        """, skuId);

        if (skuRows.isEmpty()) {
            throw new BusinessException(FulfillmentErrorCode.SKU_NOT_FOUND, "SKU " + skuId + " not found");
        }

        Map<String, Object> skuInfo = skuRows.get(0);
        UUID actualSellerId = (UUID) skuInfo.get("seller_id");
        if (!sellerId.equals(actualSellerId)) {
            throw new BusinessException(FulfillmentErrorCode.FORBIDDEN, "You do not own this SKU");
        }

        // 2. Resolve warehouse
        UUID warehouseId = resolveActiveWarehouseId();

        // 3. Lock/Query inventory row
        List<Map<String, Object>> invRows = jdbcTemplate.queryForList("""
            SELECT inventory_id, quantity_on_hand, quantity_reserved, low_stock_threshold
            FROM fulfillment_svc.inventory
            WHERE sku_id = ? AND warehouse_id = ?
            FOR UPDATE
        """, skuId, warehouseId);

        int previousStock;
        int quantityReserved = 0;
        int lowStockThreshold = 5;

        if (invRows.isEmpty()) {
            previousStock = 0;
            jdbcTemplate.update("""
                INSERT INTO fulfillment_svc.inventory (
                    sku_id, warehouse_id, quantity_on_hand, quantity_reserved, quantity_unavailable, seller_id, low_stock_threshold
                ) VALUES (?, ?, ?, 0, 0, ?, 5)
                ON CONFLICT (sku_id, warehouse_id) DO UPDATE
                SET quantity_on_hand = EXCLUDED.quantity_on_hand, updated_at = CURRENT_TIMESTAMP
            """, skuId, warehouseId, targetStock, sellerId);
        } else {
            Map<String, Object> inv = invRows.get(0);
            previousStock = ((Number) inv.get("quantity_on_hand")).intValue();
            quantityReserved = ((Number) inv.get("quantity_reserved")).intValue();
            lowStockThreshold = ((Number) inv.get("low_stock_threshold")).intValue();

            jdbcTemplate.update("""
                UPDATE fulfillment_svc.inventory
                SET quantity_on_hand = ?, seller_id = ?, updated_at = CURRENT_TIMESTAMP
                WHERE sku_id = ? AND warehouse_id = ?
            """, targetStock, sellerId, skuId, warehouseId);
        }

        // 4. Sync catalog_svc stock_quantity via internal API (decoupled)
        catalogInternalClient.updateStock(skuId, targetStock);

        int delta = targetStock - previousStock;
        String movementType = resolveMovementType(reason, delta);

        // 5. Insert audit log / stock_movement
        String idempotencyKey = "ADJUST:" + skuId + ":" + UUID.randomUUID();
        jdbcTemplate.update("""
            INSERT INTO fulfillment_svc.stock_movement (
                sku_id, warehouse_id, movement_type, quantity,
                quantity_before, quantity_after, reference_type, reference_id,
                idempotency_key, created_by_user_id, seller_id, reason, note, actor_name, created_at
            ) VALUES (
                ?, ?, ?, ?,
                ?, ?, 'SELLER_ADJUSTMENT', ?,
                ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP
            )
        """, skuId, warehouseId, movementType, delta,
                previousStock, targetStock, skuId,
                idempotencyKey, sellerId, sellerId, reason, notes, resolvedActor);

        log.info("Adjusted stock for SKU [{}] by seller [{}]: {} -> {} (delta={})",
                skuId, sellerId, previousStock, targetStock, delta);

        int quantityAvailable = Math.max(0, targetStock - quantityReserved);
        SellerInventoryItemDto itemDto = SellerInventoryItemDto.builder()
                .id(skuId)
                .skuId(skuId)
                .productId((UUID) skuInfo.get("product_id"))
                .sku((String) skuInfo.get("sku"))
                .skuCode((String) skuInfo.get("sku"))
                .name((String) skuInfo.get("product_name"))
                .productName((String) skuInfo.get("product_name"))
                .variantName(skuInfo.get("variant_name") != null ? (String) skuInfo.get("variant_name") : "")
                .category(skuInfo.get("category_name") != null ? (String) skuInfo.get("category_name") : "Chung")
                .categoryName(skuInfo.get("category_name") != null ? (String) skuInfo.get("category_name") : "Chung")
                .thumbnail((String) skuInfo.get("image_url"))
                .imageUrl((String) skuInfo.get("image_url"))
                .displayPrice((BigDecimal) skuInfo.get("display_price"))
                .quantityOnHand(targetStock)
                .quantityReserved(quantityReserved)
                .quantityAvailable(quantityAvailable)
                .lowStockThreshold(lowStockThreshold)
                .stock(targetStock)
                .build();

        return AdjustStockResponse.builder()
                .item(itemDto)
                .skuId(skuId)
                .previousStock(previousStock)
                .newStock(targetStock)
                .change(delta)
                .quantityOnHand(targetStock)
                .quantityReserved(quantityReserved)
                .quantityAvailable(quantityAvailable)
                .lowStockThreshold(lowStockThreshold)
                .build();
    }

    @Transactional
    public List<SellerInventoryItemDto> batchAdjustStock(
            UUID sellerId, String actorName, BatchAdjustStockRequest request) {
        if (sellerId == null) {
            throw new BusinessException(FulfillmentErrorCode.UNAUTHORIZED, "Seller ID is required");
        }
        if (request == null || request.items() == null || request.items().isEmpty()) {
            throw new BusinessException(FulfillmentErrorCode.INVALID_EVENT_PAYLOAD, "Items list cannot be empty");
        }

        List<SellerInventoryItemDto> results = new ArrayList<>();
        for (BatchAdjustItemDto item : request.items()) {
            if (item == null || item.skuId() == null) continue;

            UUID skuId = item.skuId();
            int delta = item.delta() != null ? item.delta() : 0;
            String reason = item.reason() != null && !item.reason().isBlank() ? item.reason().trim() : "Điều chỉnh tồn kho hàng loạt";

            // Verify SKU ownership
            List<Map<String, Object>> skuRows = jdbcTemplate.queryForList("""
                SELECT pv.id AS sku_id, p.id AS product_id, p.seller_id, pv.sku, p.name AS product_name,
                       pv.variant_name, c.name AS category_name, pi.image_url,
                       COALESCE(pv.price, p.display_price, 0) AS display_price
                FROM catalog_svc.product_variants pv
                JOIN catalog_svc.products p ON pv.product_id = p.id
                LEFT JOIN catalog_svc.categories c ON p.category_id = c.id
                LEFT JOIN catalog_svc.product_images pi ON p.id = pi.product_id AND pi.is_primary = TRUE
                WHERE pv.id = ?
            """, skuId);

            if (skuRows.isEmpty()) {
                log.warn("SKU [{}] not found during batch adjust; skipping", skuId);
                continue;
            }

            Map<String, Object> skuInfo = skuRows.get(0);
            UUID actualSellerId = (UUID) skuInfo.get("seller_id");
            if (!sellerId.equals(actualSellerId)) {
                log.warn("SKU [{}] does not belong to seller [{}]; skipping", skuId, sellerId);
                continue;
            }

            UUID warehouseId = resolveActiveWarehouseId();
            List<Map<String, Object>> invRows = jdbcTemplate.queryForList("""
                SELECT inventory_id, quantity_on_hand, quantity_reserved, low_stock_threshold
                FROM fulfillment_svc.inventory
                WHERE sku_id = ? AND warehouse_id = ?
                FOR UPDATE
            """, skuId, warehouseId);

            int prevQty = 0;
            int reserved = 0;
            int threshold = 5;

            if (!invRows.isEmpty()) {
                Map<String, Object> inv = invRows.get(0);
                prevQty = ((Number) inv.get("quantity_on_hand")).intValue();
                reserved = ((Number) inv.get("quantity_reserved")).intValue();
                threshold = ((Number) inv.get("low_stock_threshold")).intValue();
            }

            int newQty = Math.max(0, prevQty + delta);
            int effectiveDelta = newQty - prevQty;

            jdbcTemplate.update("""
                INSERT INTO fulfillment_svc.inventory (
                    sku_id, warehouse_id, quantity_on_hand, quantity_reserved, quantity_unavailable, seller_id, low_stock_threshold
                ) VALUES (?, ?, ?, 0, 0, ?, ?)
                ON CONFLICT (sku_id, warehouse_id) DO UPDATE
                SET quantity_on_hand = ?, seller_id = ?, updated_at = CURRENT_TIMESTAMP
            """, skuId, warehouseId, newQty, sellerId, threshold, newQty, sellerId);

            // Sync catalog stock_quantity via internal API (decoupled)
            catalogInternalClient.updateStock(skuId, newQty);

            String movementType = resolveMovementType(reason, effectiveDelta);
            String idempKey = "BATCH:" + skuId + ":" + UUID.randomUUID();
            jdbcTemplate.update("""
                INSERT INTO fulfillment_svc.stock_movement (
                    sku_id, warehouse_id, movement_type, quantity,
                    quantity_before, quantity_after, reference_type, reference_id,
                    idempotency_key, created_by_user_id, seller_id, reason, note, actor_name, created_at
                ) VALUES (
                    ?, ?, ?, ?,
                    ?, ?, 'SELLER_BATCH_ADJUST', ?,
                    ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP
                )
            """, skuId, warehouseId, movementType, effectiveDelta,
                    prevQty, newQty, skuId,
                    idempKey, sellerId, sellerId, reason, reason, actorName);

            int available = Math.max(0, newQty - reserved);
            results.add(SellerInventoryItemDto.builder()
                    .id(skuId)
                    .skuId(skuId)
                    .productId((UUID) skuInfo.get("product_id"))
                    .sku((String) skuInfo.get("sku"))
                    .skuCode((String) skuInfo.get("sku"))
                    .name((String) skuInfo.get("product_name"))
                    .productName((String) skuInfo.get("product_name"))
                    .variantName(skuInfo.get("variant_name") != null ? (String) skuInfo.get("variant_name") : "")
                    .category(skuInfo.get("category_name") != null ? (String) skuInfo.get("category_name") : "Chung")
                    .categoryName(skuInfo.get("category_name") != null ? (String) skuInfo.get("category_name") : "Chung")
                    .thumbnail((String) skuInfo.get("image_url"))
                    .imageUrl((String) skuInfo.get("image_url"))
                    .displayPrice((BigDecimal) skuInfo.get("display_price"))
                    .quantityOnHand(newQty)
                    .quantityReserved(reserved)
                    .quantityAvailable(available)
                    .lowStockThreshold(threshold)
                    .stock(newQty)
                    .build());
        }

        return results;
    }

    @Transactional(readOnly = true)
    public PagedResponse<InventoryAuditLogDto> getInventoryAuditLogs(
            UUID sellerId, String type, String search, UUID skuId, int page, int size) {
        if (sellerId == null) {
            throw new BusinessException(FulfillmentErrorCode.UNAUTHORIZED, "Seller ID is required");
        }

        int limit = Math.max(1, size);
        int currentPage = Math.max(1, page);
        int offset = (currentPage - 1) * limit;

        StringBuilder whereClause = new StringBuilder("""
            FROM fulfillment_svc.stock_movement sm
            JOIN catalog_svc.product_variants pv ON sm.sku_id = pv.id
            JOIN catalog_svc.products p ON pv.product_id = p.id
            WHERE (sm.seller_id = ? OR p.seller_id = ?)
        """);

        List<Object> params = new ArrayList<>();
        params.add(sellerId);
        params.add(sellerId);

        if (skuId != null) {
            whereClause.append(" AND sm.sku_id = ?");
            params.add(skuId);
        }

        if (type != null && !type.isBlank() && !"ALL".equalsIgnoreCase(type)) {
            switch (type.toUpperCase()) {
                case "INFLOW" -> whereClause.append(
                        " AND (sm.movement_type = 'INFLOW' OR sm.movement_type = 'INITIAL_STOCK' OR sm.quantity > 0)");
                case "OUTFLOW" -> whereClause.append(
                        " AND (sm.movement_type = 'OUTFLOW' OR sm.movement_type = 'ORDER_FULFILLMENT' OR sm.quantity < 0)");
                case "DAMAGED" -> whereClause.append(
                        " AND (sm.movement_type = 'DAMAGED' OR LOWER(COALESCE(sm.reason, '')) LIKE '%damage%' OR LOWER(COALESCE(sm.reason, '')) LIKE '%hư hỏng%')");
                case "RESTOCK" -> whereClause.append(
                        " AND (sm.movement_type = 'RESTOCK' OR LOWER(COALESCE(sm.reason, '')) LIKE '%restock%' OR LOWER(COALESCE(sm.reason, '')) LIKE '%bổ sung%')");
                default -> {
                    whereClause.append(" AND sm.movement_type = ?");
                    params.add(type.toUpperCase());
                }
            }
        }

        if (search != null && !search.isBlank()) {
            String searchPattern = "%" + search.trim().toLowerCase() + "%";
            whereClause.append(" AND (LOWER(p.name) LIKE ? OR LOWER(pv.sku) LIKE ?)");
            params.add(searchPattern);
            params.add(searchPattern);
        }

        String countSql = "SELECT count(sm.movement_id) " + whereClause;
        Long totalElements = jdbcTemplate.queryForObject(countSql, Long.class, params.toArray());
        if (totalElements == null) {
            totalElements = 0L;
        }

        String dataSql = """
            SELECT sm.movement_id, sm.sku_id, p.id AS product_id, pv.sku, p.name AS product_name,
                   sm.movement_type, sm.quantity_before, sm.quantity_after, sm.quantity,
                   sm.reason, sm.note, sm.actor_name, sm.created_at
        """ + whereClause + " ORDER BY sm.created_at DESC LIMIT ? OFFSET ?";

        List<Object> queryParams = new ArrayList<>(params);
        queryParams.add(limit);
        queryParams.add(offset);

        List<InventoryAuditLogDto> items = jdbcTemplate.query(dataSql, (rs, rowNum) -> {
            UUID movementId = (UUID) rs.getObject("movement_id");
            UUID rowSkuId = (UUID) rs.getObject("sku_id");
            UUID productId = (UUID) rs.getObject("product_id");
            String sku = rs.getString("sku");
            String productName = rs.getString("product_name");
            String movementType = rs.getString("movement_type");
            int qtyBefore = rs.getInt("quantity_before");
            int qtyAfter = rs.getInt("quantity_after");
            int qty = rs.getInt("quantity");
            String reason = rs.getString("reason");
            String note = rs.getString("note");
            String actorName = rs.getString("actor_name");
            Timestamp createdAtTs = rs.getTimestamp("created_at");
            Instant createdAt = createdAtTs != null ? createdAtTs.toInstant() : Instant.now();

            return InventoryAuditLogDto.builder()
                    .id(movementId)
                    .auditId(movementId)
                    .skuId(rowSkuId)
                    .productId(productId)
                    .sku(sku)
                    .skuCode(sku)
                    .productName(productName)
                    .movementType(movementType)
                    .previousStock(qtyBefore)
                    .quantityBefore(qtyBefore)
                    .newStock(qtyAfter)
                    .quantityAfter(qtyAfter)
                    .change(qty)
                    .delta(qty)
                    .quantityDelta(qty)
                    .reason(reason != null ? reason : "")
                    .notes(note != null ? note : "")
                    .note(note != null ? note : "")
                    .user(actorName != null ? actorName : "Đối tác bán hàng")
                    .actorName(actorName != null ? actorName : "Đối tác bán hàng")
                    .timestamp(createdAt)
                    .createdAt(createdAt)
                    .build();
        }, queryParams.toArray());

        int totalPages = Math.max(1, (int) Math.ceil((double) totalElements / limit));
        return new PagedResponse<>(items, currentPage, limit, totalElements, totalPages);
    }

    private UUID resolveActiveWarehouseId() {
        List<UUID> ids = jdbcTemplate.queryForList(
                "SELECT warehouse_id FROM fulfillment_svc.warehouse WHERE status = 'ACTIVE' ORDER BY created_at ASC LIMIT 1",
                UUID.class
        );
        if (!ids.isEmpty()) {
            return ids.get(0);
        }
        UUID defaultId = UUID.randomUUID();
        jdbcTemplate.update("""
            INSERT INTO fulfillment_svc.warehouse (warehouse_id, warehouse_code, warehouse_name, status, created_at, updated_at)
            VALUES (?, 'WH_001', 'Nexus Main Warehouse', 'ACTIVE', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
            ON CONFLICT (warehouse_code) DO NOTHING
        """, defaultId);
        return defaultId;
    }

    private String resolveMovementType(String reason, int delta) {
        String lower = reason.toLowerCase();
        if (lower.contains("damage") || lower.contains("hư hỏng") || lower.contains("hủy")) {
            return "DAMAGED";
        }
        if (lower.contains("restock") || lower.contains("bổ sung") || lower.contains("nhập kho")) {
            return "RESTOCK";
        }
        return delta >= 0 ? "INFLOW" : "OUTFLOW";
    }
}
