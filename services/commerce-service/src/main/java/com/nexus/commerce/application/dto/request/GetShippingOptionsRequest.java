package com.nexus.commerce.application.dto.request;

import com.nexus.commerce.application.dto.ShippingAddressDto;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;

public record GetShippingOptionsRequest(
        @NotNull(message = "Shipping address is required")
        @Valid
        ShippingAddressDto shippingAddress
) {
}

