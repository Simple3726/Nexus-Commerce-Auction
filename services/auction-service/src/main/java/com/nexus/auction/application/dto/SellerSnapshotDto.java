package com.nexus.auction.application.dto;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import com.fasterxml.jackson.annotation.JsonInclude;
import com.fasterxml.jackson.annotation.JsonProperty;
import com.fasterxml.jackson.databind.PropertyNamingStrategies;
import com.fasterxml.jackson.databind.annotation.JsonNaming;
import java.util.UUID;

@JsonIgnoreProperties(ignoreUnknown = true)
@JsonInclude(JsonInclude.Include.NON_NULL)
@JsonNaming(PropertyNamingStrategies.SnakeCaseStrategy.class)
public record SellerSnapshotDto(
        UUID id,
        UUID storeId,
        String name,
        String avatar
) {
    @JsonProperty("sellerId")
    public UUID sellerIdCamel() {
        return id;
    }

    @JsonProperty("storeId")
    public UUID storeIdCamel() {
        return storeId;
    }

    @JsonProperty("avatarUrl")
    public String avatarUrlCamel() {
        return avatar;
    }
}
