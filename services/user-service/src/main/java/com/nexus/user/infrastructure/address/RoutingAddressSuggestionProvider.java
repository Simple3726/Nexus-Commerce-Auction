package com.nexus.user.infrastructure.address;

import com.nexus.common.exception.BusinessException;
import com.nexus.user.domain.model.address.AddressProviderType;
import com.nexus.user.domain.model.address.AddressSuggestion;
import com.nexus.user.domain.model.address.AddressSuggestionQuery;
import com.nexus.user.domain.model.address.PlaceDetailResult;
import com.nexus.user.domain.port.address.AddressProviderAdapter;
import com.nexus.user.domain.port.address.AddressSuggestionProvider;
import com.nexus.user.infrastructure.exception.UserErrorCode;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.annotation.Primary;
import org.springframework.stereotype.Component;

import java.math.BigDecimal;
import java.util.*;

/**
 * Provider-neutral {@link AddressSuggestionProvider} router.
 * Dispatches strictly to the configured {@code nexus.address.verification.provider};
 * never falls back silently to another provider if configured provider is disabled,
 * unrecognized, or not registered in this build.
 */
@Slf4j
@Primary
@Component
public class RoutingAddressSuggestionProvider implements AddressSuggestionProvider {

    private final AddressVerificationProperties properties;
    private final Map<AddressProviderType, AddressProviderAdapter> adaptersByType;

    @Autowired
    public RoutingAddressSuggestionProvider(
            AddressVerificationProperties properties,
            List<AddressProviderAdapter> adapters
    ) {
        this.properties = Objects.requireNonNull(properties, "properties is required");
        EnumMap<AddressProviderType, AddressProviderAdapter> map = new EnumMap<>(AddressProviderType.class);
        if (adapters != null) {
            for (AddressProviderAdapter adapter : adapters) {
                if (adapter == null || adapter.providerType() == null) {
                    continue;
                }
                AddressProviderAdapter existing = map.putIfAbsent(adapter.providerType(), adapter);
                if (existing != null) {
                    throw new IllegalStateException(
                            "Duplicate AddressProviderAdapter registered for type " + adapter.providerType()
                    );
                }
            }
        }
        this.adaptersByType = Collections.unmodifiableMap(map);
    }

    @Override
    public String providerName() {
        return resolveActiveAdapter()
                .map(AddressSuggestionProvider::providerName)
                .orElseGet(() -> properties.resolveProviderType()
                        .map(Enum::name)
                        .orElse("UNCONFIGURED"));
    }

    @Override
    public boolean isAuthoritative() {
        return resolveActiveAdapter()
                .map(AddressSuggestionProvider::isAuthoritative)
                .orElse(false);
    }

    @Override
    public boolean isAvailable() {
        return resolveActiveAdapter()
                .map(AddressSuggestionProvider::isAvailable)
                .orElse(false);
    }

    @Override
    public List<AddressSuggestion> suggest(AddressSuggestionQuery query) {
        AddressProviderAdapter adapter = requireActiveAdapter();
        return adapter.suggest(query);
    }

    @Override
    public Optional<PlaceDetailResult> getPlaceDetail(
            String placeId,
            String expectedProvinceCode,
            String expectedWardCode
    ) {
        AddressProviderAdapter adapter = requireActiveAdapter();
        return adapter.getPlaceDetail(placeId, expectedProvinceCode, expectedWardCode);
    }

    @Override
    public Optional<PlaceDetailResult> getPlaceDetail(
            String placeId,
            String expectedProvinceCode,
            String expectedWardCode,
            String sessionToken
    ) {
        AddressProviderAdapter adapter = requireActiveAdapter();
        return adapter.getPlaceDetail(placeId, expectedProvinceCode, expectedWardCode, sessionToken);
    }

    @Override
    public Optional<PlaceDetailResult> geocodeManualAddress(
            String streetAddress,
            String wardName,
            String provinceName,
            String expectedProvinceCode,
            String expectedWardCode
    ) {
        AddressProviderAdapter adapter = requireActiveAdapter();
        return adapter.geocodeManualAddress(streetAddress, wardName, provinceName, expectedProvinceCode, expectedWardCode);
    }

    @Override
    public Optional<PlaceDetailResult> reverseGeocodeCoordinates(BigDecimal latitude, BigDecimal longitude) {
        AddressProviderAdapter adapter = requireActiveAdapter();
        return adapter.reverseGeocodeCoordinates(latitude, longitude);
    }

    private Optional<AddressProviderAdapter> resolveActiveAdapter() {
        Optional<AddressProviderType> configured = properties.resolveProviderType();
        if (configured.isEmpty() || configured.get() == AddressProviderType.NONE) {
            return Optional.empty();
        }
        return Optional.ofNullable(adaptersByType.get(configured.get()));
    }

    private AddressProviderAdapter requireActiveAdapter() {
        Optional<AddressProviderType> configured = properties.resolveProviderType();
        if (configured.isEmpty()) {
            log.warn("Invalid address verification provider configuration: '{}'", properties.getProvider());
            throw new BusinessException(
                    UserErrorCode.USR_ADDRESS_PROVIDER_UNAVAILABLE,
                    "Configured address verification provider is invalid or not recognized"
            );
        }
        if (configured.get() == AddressProviderType.NONE) {
            throw new BusinessException(
                    UserErrorCode.USR_ADDRESS_PROVIDER_UNAVAILABLE,
                    "Address verification provider is explicitly disabled (NONE)"
            );
        }
        AddressProviderAdapter adapter = adaptersByType.get(configured.get());
        if (adapter == null) {
            log.warn("Configured address verification provider '{}' has no registered adapter", configured.get());
            throw new BusinessException(
                    UserErrorCode.USR_ADDRESS_PROVIDER_UNAVAILABLE,
                    "Configured address verification provider '" + configured.get().name() + "' is not active in this build"
            );
        }
        return adapter;
    }
}
