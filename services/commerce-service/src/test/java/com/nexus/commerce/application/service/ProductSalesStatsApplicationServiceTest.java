package com.nexus.commerce.application.service;

import com.nexus.commerce.application.dto.response.ProductSalesStatsResponse;
import com.nexus.commerce.domain.model.ProductSalesStats;
import com.nexus.commerce.domain.repository.OrderItemRepository;
import com.nexus.common.exception.BusinessException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class ProductSalesStatsApplicationServiceTest {

    @Mock
    private OrderItemRepository orderItemRepository;

    private ProductSalesStatsApplicationService service;

    @BeforeEach
    void setUp() {
        service = new ProductSalesStatsApplicationService(orderItemRepository);
    }

    @Test
    void returnsEmptyListForNullOrEmptyInput() {
        assertTrue(service.getProductSalesStatsBatch(null).isEmpty());
        assertTrue(service.getProductSalesStatsBatch(List.of()).isEmpty());
        verifyNoInteractions(orderItemRepository);
    }

    @Test
    void dedupesIdsFillsMissingWithZeroAndUsesIncludedStatuses() {
        UUID p1 = UUID.randomUUID();
        UUID p2 = UUID.randomUUID();

        when(orderItemRepository.getSalesStatsByProductIds(any(), eq(ProductSalesStatsApplicationService.INCLUDED_STATUSES)))
                .thenReturn(List.of(new ProductSalesStats(p1, 4L, 12L)));

        List<ProductSalesStatsResponse> res = service.getProductSalesStatsBatch(Arrays.asList(p1, null, p1, p2));

        assertEquals(2, res.size());
        assertEquals(p1, res.get(0).productId());
        assertEquals(4L, res.get(0).buyerCount());
        assertEquals(12L, res.get(0).soldQuantity());

        assertEquals(p2, res.get(1).productId());
        assertEquals(0L, res.get(1).buyerCount());
        assertEquals(0L, res.get(1).soldQuantity());

        assertTrue(ProductSalesStatsApplicationService.INCLUDED_STATUSES.containsAll(
                List.of("PAID", "CONFIRMED", "PROCESSING", "SHIPPED", "DELIVERED")
        ));
        assertFalse(ProductSalesStatsApplicationService.INCLUDED_STATUSES.contains("PENDING_PAYMENT"));
        assertFalse(ProductSalesStatsApplicationService.INCLUDED_STATUSES.contains("CANCELLED"));
        assertFalse(ProductSalesStatsApplicationService.INCLUDED_STATUSES.contains("REFUNDED"));
    }

    @Test
    void throwsBusinessExceptionWhenExceedingMaxBatchSize() {
        List<UUID> ids = new ArrayList<>();
        for (int i = 0; i < ProductSalesStatsApplicationService.MAX_BATCH_SIZE + 1; i++) {
            ids.add(UUID.randomUUID());
        }
        assertThrows(BusinessException.class, () -> service.getProductSalesStatsBatch(ids));
        verifyNoInteractions(orderItemRepository);
    }
}
