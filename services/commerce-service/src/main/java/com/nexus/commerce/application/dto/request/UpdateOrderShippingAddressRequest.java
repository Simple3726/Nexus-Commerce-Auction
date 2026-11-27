package com.nexus.commerce.application.dto.request;

import com.nexus.commerce.application.dto.ShippingAddressDto;
import java.util.UUID;

public record UpdateOrderShippingAddressRequest(
        UUID shippingAddressId,
        ShippingAddressDto shippingAddress
) {
}

