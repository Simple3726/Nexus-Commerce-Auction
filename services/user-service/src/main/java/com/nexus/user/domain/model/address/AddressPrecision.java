package com.nexus.user.domain.model.address;

public enum AddressPrecision {
    ROOFTOP,
    RANGE_INTERPOLATED,
    STREET,
    WARD_CENTROID,
    PROVINCE_CENTROID,
    APPROXIMATE,
    UNKNOWN;

    public boolean isAcceptableForVerification() {
        return this == ROOFTOP || this == RANGE_INTERPOLATED;
    }

    public boolean isStrictPremiseVerified() {
        return this == ROOFTOP;
    }

    public boolean isInterpolatedPremise() {
        return this == RANGE_INTERPOLATED;
    }
}
