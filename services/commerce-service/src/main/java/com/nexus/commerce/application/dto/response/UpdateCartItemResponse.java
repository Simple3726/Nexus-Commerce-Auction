package com.nexus.commerce.application.dto.response;

import com.fasterxml.jackson.annotation.JsonProperty;
import java.math.BigDecimal;

public record UpdateCartItemResponse(
        @JsonProperty("subtotal")
        BigDecimal subtotal
) {}
