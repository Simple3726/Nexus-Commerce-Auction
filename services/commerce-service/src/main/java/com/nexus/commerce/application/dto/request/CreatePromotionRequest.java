package com.nexus.commerce.application.dto.request;

import com.fasterxml.jackson.annotation.JsonAlias;
import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import com.fasterxml.jackson.annotation.JsonSetter;
import jakarta.validation.constraints.NotBlank;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;

@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
@JsonIgnoreProperties(ignoreUnknown = true)
public class CreatePromotionRequest {

    @NotBlank(message = "Promotion code is required")
    private String code;

    @NotBlank(message = "Promotion campaign name is required")
    private String name;

    private String description;

    @JsonAlias({"creator_role"})
    private String creatorRole;

    @JsonAlias({"seller_id"})
    private UUID sellerId;

    @JsonAlias({"store_id"})
    private UUID storeId;

    @JsonAlias({"discount_type"})
    private String discountType;

    @JsonAlias({"discount_value"})
    private BigDecimal discountValue;

    private String discountLabel;

    @JsonAlias({"min_spend", "min_order_value", "minOrderValue"})
    private BigDecimal minSpend;

    @JsonAlias({"max_cap", "max_discount_amount", "maxDiscountAmount"})
    private BigDecimal maxCap;

    @JsonAlias({"total_limit", "usage_limit_total", "usageLimitTotal"})
    private Integer limit;

    @JsonAlias({"usage_limit_per_user"})
    private Integer usageLimitPerUser;

    @JsonAlias({"is_public"})
    private Boolean isPublic;

    private String status;

    private String dateRange;

    @JsonAlias({"start_date", "start_time", "startTime"})
    private String startDate;

    @JsonAlias({"end_date", "end_time", "endTime"})
    private String endDate;

    @JsonAlias({"scope_type", "scopeType"})
    private String scope;

    private List<String> categories;

    @JsonAlias({"category_ids"})
    private List<String> categoryIds;

    private Object targetProducts;

    @JsonAlias({"target_product_ids"})
    private List<String> targetProductIds;

    @JsonAlias({"shipping_options"})
    private Object shippingOptions;

    @JsonAlias({"audience"})
    private String targetAudience;

    @JsonSetter("minSpend")
    public void setMinSpendRaw(Object val) {
        this.minSpend = parseMoney(val);
    }

    @JsonSetter("min_spend")
    public void setMinSpendSnake(Object val) {
        this.minSpend = parseMoney(val);
    }

    @JsonSetter("min_order_value")
    public void setMinOrderValueRaw(Object val) {
        this.minSpend = parseMoney(val);
    }

    @JsonSetter("minOrderValue")
    public void setMinOrderValueCamel(Object val) {
        this.minSpend = parseMoney(val);
    }

    @JsonSetter("maxCap")
    public void setMaxCapRaw(Object val) {
        this.maxCap = parseMoney(val);
    }

    @JsonSetter("max_cap")
    public void setMaxCapSnake(Object val) {
        this.maxCap = parseMoney(val);
    }

    @JsonSetter("max_discount_amount")
    public void setMaxDiscountAmountRaw(Object val) {
        this.maxCap = parseMoney(val);
    }

    @JsonSetter("maxDiscountAmount")
    public void setMaxDiscountAmountCamel(Object val) {
        this.maxCap = parseMoney(val);
    }

    private BigDecimal parseMoney(Object val) {
        if (val == null) return null;
        if (val instanceof Number n) return BigDecimal.valueOf(n.doubleValue());
        String raw = val.toString().trim();
        if (raw.isEmpty() || raw.toLowerCase().contains("no") || raw.toLowerCase().contains("không")) {
            return null;
        }
        if (raw.contains("₫") || raw.toUpperCase().contains("VND") || raw.matches(".*\\.\\d{3}($|\\D.*)")
                || raw.indexOf('.') != raw.lastIndexOf('.')) {
            String digitsOnly = raw.replaceAll("[^0-9]", "");
            return digitsOnly.isEmpty() ? BigDecimal.ZERO : new BigDecimal(digitsOnly);
        }
        String s = raw.replaceAll("[^0-9.]", "").trim();
        if (s.isEmpty()) return BigDecimal.ZERO;
        try {
            return new BigDecimal(s);
        } catch (Exception e) {
            return BigDecimal.ZERO;
        }
    }
}
