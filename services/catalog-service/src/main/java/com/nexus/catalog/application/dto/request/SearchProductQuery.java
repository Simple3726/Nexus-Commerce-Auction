package com.nexus.catalog.application.dto.request;

import com.nexus.catalog.domain.model.ProductCondition;
import com.nexus.catalog.domain.model.ProductDomainType;
import io.swagger.v3.oas.annotations.Parameter;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Size;

import java.math.BigDecimal;
import java.text.Normalizer;
import java.util.UUID;

public record SearchProductQuery(
    @Parameter(description = "Keyword to search across product name and description", example = "seiko")
    @Size(max = 200, message = "q must not exceed 200 characters")
    String q,

    @Parameter(description = "Category ID to filter by", example = "00000000-0000-0000-0000-000000000001")
    UUID categoryId,

    @Parameter(description = "Minimum price filter (inclusive)", example = "100000")
    @DecimalMin(value = "0.0", inclusive = true, message = "minPrice must be non-negative")
    BigDecimal minPrice,

    @Parameter(description = "Maximum price filter (inclusive)", example = "5000000")
    @DecimalMin(value = "0.0", inclusive = true, message = "maxPrice must be non-negative")
    BigDecimal maxPrice,

    @Parameter(description = "Product condition (NEW, LIKE_NEW, USED)", example = "LIKE_NEW")
    ProductCondition condition,

    @Parameter(description = "Filter by auction type: true = auction only, false = buy now only, null = all", example = "true")
    Boolean isAuction,

    @Parameter(description = "Brand filter", example = "Sony")
    @Size(max = 100, message = "brand must not exceed 100 characters")
    String brand,

    @Parameter(description = "Optional seller ID filter for public storefront", example = "00000000-0000-0000-0000-000000000001")
    UUID sellerId,

    @Parameter(description = "Sort criteria: newest, price_asc, price_desc, relevance, popular", example = "newest")
    String sort,

    @Parameter(description = "Page number (1-based)", example = "1")
    @Min(value = 1, message = "Page must be greater than or equal to 1")
    Integer page,

    @Parameter(description = "Items per page (1 to 100)", example = "20")
    @Min(value = 1, message = "Limit must be at least 1")
    @Max(value = 100, message = "Limit cannot exceed 100")
    Integer limit,

    @Parameter(description = "Optional domain type filter (STANDARD, JOBS, REAL_ESTATE, PRIVATE_SALES)", example = "PRIVATE_SALES")
    ProductDomainType domainType
) {
    public SearchProductQuery(
            String q,
            UUID categoryId,
            BigDecimal minPrice,
            BigDecimal maxPrice,
            ProductCondition condition,
            Boolean isAuction,
            String brand,
            UUID sellerId,
            String sort,
            Integer page,
            Integer limit
    ) {
        this(q, categoryId, minPrice, maxPrice, condition, isAuction, brand, sellerId, sort, page, limit, null);
    }
    public SearchProductQuery {
        if (page == null || page < 1) {
            page = 1;
        }
        if (limit == null || limit < 1) {
            limit = 20;
        } else if (limit > 100) {
            limit = 100;
        }
        if (sort == null || sort.isBlank()) {
            sort = "newest";
        }
        if (q != null) {
            q = Normalizer.normalize(q, Normalizer.Form.NFC).trim().replaceAll("\\s+", " ");
            if (q.isEmpty()) {
                q = null;
            }
        }
        if (brand != null) {
            brand = Normalizer.normalize(brand, Normalizer.Form.NFC).trim();
            if (brand.isEmpty()) {
                brand = null;
            }
        }
    }
}
