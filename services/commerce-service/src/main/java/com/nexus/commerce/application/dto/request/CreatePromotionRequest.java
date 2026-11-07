package com.nexus.commerce.application.dto.request;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import com.fasterxml.jackson.annotation.JsonSetter;
import jakarta.validation.constraints.NotBlank;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;
import java.util.List;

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

    private String discountType;

    private BigDecimal discountValue;

    private String discountLabel;

    private BigDecimal minSpend;

    private BigDecimal maxCap;

    private Integer limit;

    private String status;

    private String dateRange;

    private String scope;

    private List<String> categories;

    private String targetAudience;

    @JsonSetter("minSpend")
    public void setMinSpendRaw(Object val) {
        this.minSpend = parseMoney(val);
    }

    @JsonSetter("min_order_value")
    public void setMinOrderValueRaw(Object val) {
        this.minSpend = parseMoney(val);
    }

    @JsonSetter("maxCap")
    public void setMaxCapRaw(Object val) {
        this.maxCap = parseMoney(val);
    }

    @JsonSetter("max_discount_amount")
    public void setMaxDiscountAmountRaw(Object val) {
        this.maxCap = parseMoney(val);
    }

    @JsonSetter("discount_value")
    public void setDiscountValueSnake(BigDecimal val) {
        this.discountValue = val;
    }

    @JsonSetter("discount_type")
    public void setDiscountTypeSnake(String val) {
        this.discountType = val;
    }

    @JsonSetter("usage_limit_total")
    public void setUsageLimitTotalSnake(Integer val) {
        this.limit = val;
    }

    @JsonSetter("scope_type")
    public void setScopeTypeSnake(String val) {
        this.scope = val;
    }

    private BigDecimal parseMoney(Object val) {
        if (val == null) return null;
        if (val instanceof Number n) return BigDecimal.valueOf(n.doubleValue());
        String raw = val.toString().trim();
        if (raw.isEmpty() || raw.toLowerCase().contains("no") || raw.toLowerCase().contains("không")) {
            return null;
        }
        // Handle Vietnamese currency formatting where '.' is thousands separator (e.g., "100.000 ₫" or "1.000.000")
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
