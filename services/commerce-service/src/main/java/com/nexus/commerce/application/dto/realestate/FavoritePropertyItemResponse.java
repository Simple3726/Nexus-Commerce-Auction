package com.nexus.commerce.application.dto.realestate;

import com.fasterxml.jackson.annotation.JsonInclude;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;
import java.time.Instant;

@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
@JsonInclude(JsonInclude.Include.NON_NULL)
public class FavoritePropertyItemResponse {

    private String propertyId;
    private String title;
    private BigDecimal price;
    private String location;
    private PropertySpecsDto specs;
    private Instant savedAt;
}

