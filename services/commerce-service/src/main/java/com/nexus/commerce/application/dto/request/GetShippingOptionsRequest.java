package com.nexus.commerce.application.dto.request;

import com.nexus.commerce.application.dto.ShippingAddressDto;
import jakarta.validation.Valid;

import java.util.UUID;

public record GetShippingOptionsRequest(
        @Valid
        ShippingAddressDto shippingAddress,

        Integer totalWeightGrams,
        Integer lengthCm,
        Integer widthCm,
        Integer heightCm,
        UUID shippingAddressId
) {
    public GetShippingOptionsRequest(ShippingAddressDto shippingAddress) {
        this(shippingAddress, null, null, null, null, null);
    }

    public GetShippingOptionsRequest(
            ShippingAddressDto shippingAddress,
            Integer totalWeightGrams,
            Integer lengthCm,
            Integer widthCm,
            Integer heightCm
    ) {
        this(shippingAddress, totalWeightGrams, lengthCm, widthCm, heightCm, null);
    }
}

