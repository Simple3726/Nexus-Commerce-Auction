package com.nexus.commerce.application.dto.request;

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

    @JsonSetter("maxCap")
    public void setMaxCapRaw(Object val) {
        this.maxCap = parseMoney(val);
    }

    private BigDecimal parseMoney(Object val) {
        if (val == null) return null;
        if (val instanceof Number n) return BigDecimal.valueOf(n.doubleValue());
        String s = val.toString().replaceAll("[^0-9.]", "").trim();
        if (s.isEmpty()) return BigDecimal.ZERO;
        try {
            return new BigDecimal(s);
        } catch (Exception e) {
            return BigDecimal.ZERO;
        }
    }
}

