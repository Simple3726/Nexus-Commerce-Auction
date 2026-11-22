package com.nexus.commerce.interfaces.rest;

import com.nexus.commerce.application.dto.response.ProductSalesStatsResponse;
import com.nexus.commerce.application.service.ProductSalesStatsApplicationService;
import com.nexus.common.api.ApiResponse;
import com.nexus.common.logging.TraceIdFilter;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.slf4j.MDC;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/orders")
@RequiredArgsConstructor
@Tag(name = "Product Sales Stats", description = "Public APIs for product sold count and distinct buyer count")
public class ProductSalesStatsController {

    private final ProductSalesStatsApplicationService productSalesStatsApplicationService;

    @GetMapping("/product-sales/batch")
    @Operation(
            summary = "Batch get product sales stats",
            description = "Public API to fetch total sold quantity and distinct buyer count across all variants for multiple products"
    )
    public ApiResponse<List<ProductSalesStatsResponse>> getProductSalesStatsBatch(
            @RequestParam(name = "productIds", required = false) List<UUID> productIds
    ) {
        List<ProductSalesStatsResponse> response =
                productSalesStatsApplicationService.getProductSalesStatsBatch(productIds);
        return ApiResponse.ok(response, traceId());
    }

    private String traceId() {
        return MDC.get(TraceIdFilter.MDC_KEY);
    }
}
