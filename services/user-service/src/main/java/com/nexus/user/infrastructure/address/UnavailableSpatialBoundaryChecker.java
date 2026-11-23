package com.nexus.user.infrastructure.address;

import com.nexus.user.domain.model.address.SpatialVerificationState;
import com.nexus.user.domain.port.address.SpatialBoundaryChecker;
import org.springframework.stereotype.Component;

import java.math.BigDecimal;

/**
 * Fallback boundary checker until Phase B3 PostGIS ward polygon data is ingested.
 * Explicitly reports NOT_AVAILABLE rather than approximating with bounding boxes or centroids.
 */
@Component
public class UnavailableSpatialBoundaryChecker implements SpatialBoundaryChecker {

    @Override
    public boolean isAvailable() {
        return false;
    }

    @Override
    public SpatialVerificationState verifyContainment(
            String provinceCode,
            String wardCode,
            BigDecimal latitude,
            BigDecimal longitude
    ) {
        return SpatialVerificationState.NOT_AVAILABLE;
    }
}
