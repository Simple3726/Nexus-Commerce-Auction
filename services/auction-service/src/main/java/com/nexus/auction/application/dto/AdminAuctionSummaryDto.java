package com.nexus.auction.application.dto;

import com.fasterxml.jackson.annotation.JsonAnyGetter;
import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import com.fasterxml.jackson.databind.PropertyNamingStrategies;
import com.fasterxml.jackson.databind.annotation.JsonNaming;
import java.math.BigDecimal;
import java.util.LinkedHashMap;
import java.util.Map;

@JsonIgnoreProperties(ignoreUnknown = true)
@JsonNaming(PropertyNamingStrategies.SnakeCaseStrategy.class)
public record AdminAuctionSummaryDto(
        long totalAuctions,
        long activeCount,
        long scheduledCount,
        long endedCount,
        long settledCount,
        long completedCount,
        long unpaidCount,
        long cancelledCount,
        long failedCount,
        long totalBids,
        BigDecimal activeVolume
) {
    @JsonAnyGetter
    public Map<String, Object> camelCaseAliases() {
        Map<String, Object> aliases = new LinkedHashMap<>();
        aliases.put("totalAuctions", totalAuctions);
        aliases.put("activeCount", activeCount);
        aliases.put("scheduledCount", scheduledCount);
        aliases.put("endedCount", endedCount);
        aliases.put("settledCount", settledCount);
        aliases.put("completedCount", completedCount);
        aliases.put("unpaidCount", unpaidCount);
        aliases.put("cancelledCount", cancelledCount);
        aliases.put("failedCount", failedCount);
        aliases.put("totalBids", totalBids);
        aliases.put("activeVolume", activeVolume);
        return aliases;
    }
}
