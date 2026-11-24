package com.nexus.user.domain.port.address;

import com.nexus.user.domain.model.address.SpatialVerificationState;

import java.math.BigDecimal;

public interface SpatialBoundaryChecker {

    boolean isAvailable();

    SpatialVerificationState verifyContainment(
            String provinceCode,
            String wardCode,
            BigDecimal latitude,
            BigDecimal longitude
    );
}
