package com.nexus.commerce.application.dto.realestate;

import jakarta.validation.constraints.NotBlank;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class AddFavoritePropertyRequest {

    @NotBlank(message = "propertyId is required")
    private String propertyId;
}

