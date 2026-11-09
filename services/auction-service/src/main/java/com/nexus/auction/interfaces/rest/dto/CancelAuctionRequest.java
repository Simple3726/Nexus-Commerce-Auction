package com.nexus.auction.interfaces.rest.dto;

import com.fasterxml.jackson.databind.PropertyNamingStrategies;
import com.fasterxml.jackson.databind.annotation.JsonNaming;
import jakarta.validation.constraints.NotBlank;

@JsonNaming(PropertyNamingStrategies.SnakeCaseStrategy.class)
public record CancelAuctionRequest(
        @NotBlank(message = "Lý do hủy không được để trống")
        String reason
) {}
