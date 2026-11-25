package com.nexus.user.domain.model.address;

import java.util.Locale;
import java.util.Optional;

public enum AddressProviderType {
    GOOGLE_PLACES,
    VIETMAP,
    GOONG,
    NONE;

    public static Optional<AddressProviderType> fromConfig(String raw) {
        if (raw == null || raw.isBlank()) {
            return Optional.empty();
        }
        String normalized = raw.trim().toUpperCase(Locale.ROOT).replace('-', '_');
        for (AddressProviderType candidate : values()) {
            if (candidate.name().equals(normalized)) {
                return Optional.of(candidate);
            }
        }
        return Optional.empty();
    }
}
