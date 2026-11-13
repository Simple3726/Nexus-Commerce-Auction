package com.nexus.fulfillment.application.service;

import com.nexus.common.exception.BusinessException;
import com.nexus.fulfillment.application.dto.*;
import com.nexus.fulfillment.infrastructure.exception.FulfillmentErrorCode;
import com.nexus.fulfillment.infrastructure.client.CatalogInternalClient;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;

import java.math.BigDecimal;
import java.util.*;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class SellerInventoryServiceTest {

    @Mock
    private JdbcTemplate jdbcTemplate;

    @Mock
    private CatalogInternalClient catalogInternalClient;

    private SellerInventoryService sellerInventoryService;

    @BeforeEach
    void setUp() {
        sellerInventoryService = new SellerInventoryService(jdbcTemplate, catalogInternalClient);
    }

    @Test
    @DisplayName("getSellerInventory: throws exception when sellerId is null")
    void getSellerInventory_nullSellerId_throwsException() {
        assertThatThrownBy(() -> sellerInventoryService.getSellerInventory(null, "ALL", null, null, 1, 10))
                .isInstanceOf(BusinessException.class)
                .satisfies(ex -> assertThat(((BusinessException) ex).getErrorCode()).isEqualTo(FulfillmentErrorCode.UNAUTHORIZED));
    }

    @Test
    @DisplayName("getSellerInventory: successfully returns paged items")
    void getSellerInventory_success() {
        UUID sellerId = UUID.randomUUID();
        UUID skuId = UUID.randomUUID();
        UUID prodId = UUID.randomUUID();

        when(jdbcTemplate.queryForObject(contains("SELECT count(pv.id)"), eq(Long.class), any(Object[].class)))
                .thenReturn(1L);

        SellerInventoryItemDto mockItem = SellerInventoryItemDto.builder()
                .id(skuId)
                .skuId(skuId)
                .productId(prodId)
                .sku("SKU-001")
                .skuCode("SKU-001")
                .name("Tai nghe Sony")
                .productName("Tai nghe Sony")
                .variantName("Đen")
                .category("Tai nghe")
                .categoryName("Tai nghe")
                .displayPrice(BigDecimal.valueOf(1500000))
                .quantityOnHand(10)
                .quantityReserved(2)
                .quantityAvailable(8)
                .lowStockThreshold(5)
                .stock(10)
                .build();

        doAnswer(inv -> {
            RowMapper<SellerInventoryItemDto> rm = inv.getArgument(1);
            return List.of(mockItem);
        }).when(jdbcTemplate).query(contains("SELECT pv.id AS sku_id"), any(RowMapper.class), any(Object[].class));

        PagedResponse<SellerInventoryItemDto> response = sellerInventoryService.getSellerInventory(
                sellerId, "LOW_STOCK", "Tai nghe", "Sony", 1, 10);

        assertThat(response.totalElements()).isEqualTo(1);
        assertThat(response.items()).hasSize(1);
        assertThat(response.items().get(0).skuId()).isEqualTo(skuId);
        assertThat(response.items().get(0).quantityAvailable()).isEqualTo(8);
    }

    @Test
    @DisplayName("adjustStock: throws SKU_NOT_FOUND when SKU does not exist")
    void adjustStock_skuNotFound_throwsException() {
        UUID sellerId = UUID.randomUUID();
        UUID skuId = UUID.randomUUID();

        when(jdbcTemplate.queryForList(contains("SELECT pv.id AS sku_id"), eq(skuId)))
                .thenReturn(Collections.emptyList());

        AdjustStockRequest req = new AdjustStockRequest(skuId, 20, "Nhập kho", "Ghi chú");

        assertThatThrownBy(() -> sellerInventoryService.adjustStock(sellerId, "Seller Actor", req))
                .isInstanceOf(BusinessException.class)
                .satisfies(ex -> assertThat(((BusinessException) ex).getErrorCode()).isEqualTo(FulfillmentErrorCode.SKU_NOT_FOUND));
    }

    @Test
    @DisplayName("adjustStock: throws FORBIDDEN when SKU belongs to another seller")
    void adjustStock_notOwner_throwsForbidden() {
        UUID sellerId = UUID.randomUUID();
        UUID otherSellerId = UUID.randomUUID();
        UUID skuId = UUID.randomUUID();

        Map<String, Object> skuRow = Map.of(
                "sku_id", skuId,
                "product_id", UUID.randomUUID(),
                "seller_id", otherSellerId,
                "sku", "SKU-OTHER",
                "product_name", "Other Item",
                "display_price", BigDecimal.valueOf(100000)
        );

        when(jdbcTemplate.queryForList(contains("SELECT pv.id AS sku_id"), eq(skuId)))
                .thenReturn(List.of(skuRow));

        AdjustStockRequest req = new AdjustStockRequest(skuId, 20, "Nhập kho", "Ghi chú");

        assertThatThrownBy(() -> sellerInventoryService.adjustStock(sellerId, "Seller Actor", req))
                .isInstanceOf(BusinessException.class)
                .satisfies(ex -> assertThat(((BusinessException) ex).getErrorCode()).isEqualTo(FulfillmentErrorCode.FORBIDDEN));
    }

    @Test
    @DisplayName("adjustStock: successfully adjusts stock and records stock movement")
    void adjustStock_success() {
        UUID sellerId = UUID.randomUUID();
        UUID skuId = UUID.randomUUID();
        UUID prodId = UUID.randomUUID();
        UUID whId = UUID.randomUUID();

        Map<String, Object> skuRow = Map.of(
                "sku_id", skuId,
                "product_id", prodId,
                "seller_id", sellerId,
                "sku", "SKU-001",
                "product_name", "Tai nghe Sony",
                "display_price", BigDecimal.valueOf(1500000)
        );

        when(jdbcTemplate.queryForList(contains("SELECT pv.id AS sku_id"), eq(skuId)))
                .thenReturn(List.of(skuRow));

        when(jdbcTemplate.queryForList(contains("SELECT warehouse_id FROM fulfillment_svc.warehouse"), eq(UUID.class)))
                .thenReturn(List.of(whId));

        Map<String, Object> invRow = Map.of(
                "inventory_id", UUID.randomUUID(),
                "quantity_on_hand", 10,
                "quantity_reserved", 2,
                "low_stock_threshold", 5
        );

        when(jdbcTemplate.queryForList(contains("SELECT inventory_id, quantity_on_hand"), eq(skuId), eq(whId)))
                .thenReturn(List.of(invRow));

        AdjustStockRequest req = new AdjustStockRequest(skuId, 25, "Nhập thêm 15 cái", "Phiếu nhập #01");

        AdjustStockResponse res = sellerInventoryService.adjustStock(sellerId, "Chiến Seller", req);

        assertThat(res.previousStock()).isEqualTo(10);
        assertThat(res.newStock()).isEqualTo(25);
        assertThat(res.change()).isEqualTo(15);
        assertThat(res.quantityAvailable()).isEqualTo(23);

        verify(jdbcTemplate).update(contains("UPDATE fulfillment_svc.inventory"), eq(25), eq(sellerId), eq(skuId), eq(whId));
        verify(jdbcTemplate).update(contains("INSERT INTO fulfillment_svc.stock_movement"), any(), any(), any(), any(), any(), any(), any(), any(), any(), any(), any(), any(), any());
    }

    @Test
    @DisplayName("batchAdjustStock: successfully updates multiple SKUs")
    void batchAdjustStock_success() {
        UUID sellerId = UUID.randomUUID();
        UUID sku1 = UUID.randomUUID();
        UUID sku2 = UUID.randomUUID();
        UUID whId = UUID.randomUUID();

        when(jdbcTemplate.queryForList(contains("SELECT warehouse_id FROM fulfillment_svc.warehouse"), eq(UUID.class)))
                .thenReturn(List.of(whId));

        Map<String, Object> skuRow1 = Map.of(
                "sku_id", sku1, "product_id", UUID.randomUUID(), "seller_id", sellerId,
                "sku", "SKU-1", "product_name", "Item 1", "display_price", BigDecimal.valueOf(10000)
        );
        Map<String, Object> skuRow2 = Map.of(
                "sku_id", sku2, "product_id", UUID.randomUUID(), "seller_id", sellerId,
                "sku", "SKU-2", "product_name", "Item 2", "display_price", BigDecimal.valueOf(20000)
        );

        when(jdbcTemplate.queryForList(contains("SELECT pv.id AS sku_id"), eq(sku1)))
                .thenReturn(List.of(skuRow1));
        when(jdbcTemplate.queryForList(contains("SELECT pv.id AS sku_id"), eq(sku2)))
                .thenReturn(List.of(skuRow2));

        when(jdbcTemplate.queryForList(contains("SELECT inventory_id, quantity_on_hand"), any(UUID.class), any(UUID.class)))
                .thenReturn(Collections.emptyList());

        BatchAdjustStockRequest req = new BatchAdjustStockRequest(List.of(
                new BatchAdjustItemDto(sku1, 10, "Bổ sung kho"),
                new BatchAdjustItemDto(sku2, 5, "Nhập hàng")
        ));

        List<SellerInventoryItemDto> updated = sellerInventoryService.batchAdjustStock(sellerId, "Seller Actor", req);

        assertThat(updated).hasSize(2);
        assertThat(updated.get(0).skuId()).isEqualTo(sku1);
        assertThat(updated.get(1).skuId()).isEqualTo(sku2);
    }

    @Test
    @DisplayName("getInventoryAuditLogs: successfully returns audit movements")
    void getInventoryAuditLogs_success() {
        UUID sellerId = UUID.randomUUID();
        UUID skuId = UUID.randomUUID();

        when(jdbcTemplate.queryForObject(contains("SELECT count(sm.movement_id)"), eq(Long.class), any(Object[].class)))
                .thenReturn(1L);

        InventoryAuditLogDto mockLog = InventoryAuditLogDto.builder()
                .id(UUID.randomUUID())
                .skuId(skuId)
                .productName("Tai nghe Sony")
                .movementType("RESTOCK")
                .previousStock(0)
                .newStock(20)
                .change(20)
                .reason("Nhập kho hàng loạt")
                .actorName("Quản lý kho")
                .build();

        doAnswer(inv -> {
            RowMapper<InventoryAuditLogDto> rm = inv.getArgument(1);
            return List.of(mockLog);
        }).when(jdbcTemplate).query(contains("SELECT sm.movement_id"), any(RowMapper.class), any(Object[].class));

        PagedResponse<InventoryAuditLogDto> response = sellerInventoryService.getInventoryAuditLogs(
                sellerId, "RESTOCK", "Sony", skuId, 1, 10);

        assertThat(response.totalElements()).isEqualTo(1);
        assertThat(response.items()).hasSize(1);
        assertThat(response.items().get(0).movementType()).isEqualTo("RESTOCK");
        assertThat(response.items().get(0).change()).isEqualTo(20);
    }
}
