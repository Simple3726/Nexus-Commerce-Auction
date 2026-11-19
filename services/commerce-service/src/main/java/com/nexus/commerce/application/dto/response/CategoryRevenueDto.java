package com.nexus.commerce.application.dto.response;

import java.math.BigDecimal;
import java.util.UUID;

public record CategoryRevenueDto(
        UUID categoryId,
        String name,
        BigDecimal revenue,
        double percentage
) {
}
