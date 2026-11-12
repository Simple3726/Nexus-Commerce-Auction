package com.nexus.fulfillment.interfaces.rest;

import com.nexus.common.api.ApiResponse;
import com.nexus.fulfillment.application.dto.*;
import com.nexus.fulfillment.application.service.SellerInventoryService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class SellerInventoryControllerTest {

    @Mock
    private SellerInventoryService sellerInventoryService;

    private SellerInventoryController controller;

    @BeforeEach
    void setUp() {
        controller = new SellerInventoryController(sellerInventoryService);
    }

    @Test
    @DisplayName("GET /seller/inventory: successfully returns items")
    void getInventory_success() {
        UUID sellerId = UUID.randomUUID();
        PagedResponse<SellerInventoryItemDto> mockPage = new PagedResponse<>(
                List.of(SellerInventoryItemDto.builder()
                        .skuId(UUID.randomUUID())
                        .sku("SKU-1")
                        .productName("Item 1")
                        .quantityOnHand(10)
                        .quantityReserved(2)
                        .quantityAvailable(8)
                        .displayPrice(BigDecimal.valueOf(100000))
                        .build()),
                1, 10, 1, 1
        );

        when(sellerInventoryService.getSellerInventory(eq(sellerId), any(), any(), any(), eq(1), eq(10)))
                .thenReturn(mockPage);

        ApiResponse<PagedResponse<SellerInventoryItemDto>> res = controller.getInventory(
                1, 10, "ALL", null, null, sellerId.toString(), null
        );

        assertThat(res.success()).isTrue();
        assertThat(res.data().items()).hasSize(1);
        verify(sellerInventoryService).getSellerInventory(eq(sellerId), eq("ALL"), isNull(), isNull(), eq(1), eq(10));
    }

    @Test
    @DisplayName("POST /seller/inventory/adjust: successfully adjusts stock")
    void adjustStock_success() {
        UUID sellerId = UUID.randomUUID();
        UUID skuId = UUID.randomUUID();
        AdjustStockRequest request = new AdjustStockRequest(skuId, 25, "Nhập hàng", "Ghi chú");
        AdjustStockResponse mockResponse = AdjustStockResponse.builder()
                .skuId(skuId)
                .previousStock(10)
                .newStock(25)
                .change(15)
                .build();

        when(sellerInventoryService.adjustStock(eq(sellerId), anyString(), eq(request)))
                .thenReturn(mockResponse);

        ApiResponse<AdjustStockResponse> res = controller.adjustStock(request, sellerId.toString(), null);

        assertThat(res.success()).isTrue();
        assertThat(res.data().newStock()).isEqualTo(25);
        verify(sellerInventoryService).adjustStock(eq(sellerId), anyString(), eq(request));
    }

    @Test
    @DisplayName("POST /seller/inventory/batch-adjust: successfully adjusts multiple SKUs")
    void batchAdjustStock_success() {
        UUID sellerId = UUID.randomUUID();
        UUID skuId = UUID.randomUUID();
        BatchAdjustStockRequest request = new BatchAdjustStockRequest(List.of(
                new BatchAdjustItemDto(skuId, 5, "Bổ sung")
        ));

        List<SellerInventoryItemDto> mockItems = List.of(
                SellerInventoryItemDto.builder().skuId(skuId).quantityOnHand(15).build()
        );

        when(sellerInventoryService.batchAdjustStock(eq(sellerId), anyString(), eq(request)))
                .thenReturn(mockItems);

        ApiResponse<List<SellerInventoryItemDto>> res = controller.batchAdjustStock(request, sellerId.toString(), null);

        assertThat(res.success()).isTrue();
        assertThat(res.data()).hasSize(1);
    }

    @Test
    @DisplayName("GET /seller/inventory/audit-logs: successfully returns logs")
    void getAuditLogs_success() {
        UUID sellerId = UUID.randomUUID();
        PagedResponse<InventoryAuditLogDto> mockPage = new PagedResponse<>(
                List.of(InventoryAuditLogDto.builder().skuId(UUID.randomUUID()).movementType("RESTOCK").build()),
                1, 10, 1, 1
        );

        when(sellerInventoryService.getInventoryAuditLogs(eq(sellerId), any(), any(), any(), eq(1), eq(10)))
                .thenReturn(mockPage);

        ApiResponse<PagedResponse<InventoryAuditLogDto>> res = controller.getAuditLogs(
                1, 10, "ALL", null, null, sellerId.toString(), null
        );

        assertThat(res.success()).isTrue();
        assertThat(res.data().items()).hasSize(1);
    }
}
