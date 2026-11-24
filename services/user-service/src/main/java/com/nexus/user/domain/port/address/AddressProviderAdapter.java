package com.nexus.user.domain.port.address;

import com.nexus.user.domain.model.address.AddressProviderType;

/**
 * Provider adapter contract registered under {@link RoutingAddressSuggestionProvider}.
 * Separating adapter identity from {@link AddressSuggestionProvider} prevents Spring circular injection
 * with the {@code @Primary} router bean.
 */
public interface AddressProviderAdapter extends AddressSuggestionProvider {

    AddressProviderType providerType();

    @Override
    default String providerName() {
        return providerType().name();
    }
}
