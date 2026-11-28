package com.nexus.user.infrastructure.address;

import com.nexus.user.domain.model.address.AddressProviderType;
import com.nexus.user.domain.model.address.AddressVerificationMode;
import lombok.Getter;
import lombok.Setter;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.stereotype.Component;

import java.util.Optional;

@Getter
@Setter
@Component
@ConfigurationProperties(prefix = "nexus.address.verification")
public class AddressVerificationProperties {

    private AddressVerificationMode mode = AddressVerificationMode.SHADOW;
    private String provider = "GOOGLE_PLACES";
    private String googlePlacesApiKey = "";
    private String googlePlacesBaseUrl = "https://places.googleapis.com/v1";
    private String googleGeocodingBaseUrl = "https://maps.googleapis.com/maps/api/geocode/json";
    private String vietmapApiKey = "";
    private String vietmapBaseUrl = "https://maps.vietmap.vn";
    private int vietmapDisplayType = 1;
    private int connectTimeoutMs = 2500;
    private int readTimeoutMs = 4000;
    private int maxProviderRetries = 1;
    private long suggestionCacheTtlSeconds = 300L;
    private long placeDetailCacheTtlSeconds = 86400L;
    private int suggestionRateLimitPerMinute = 30;
    private double coordinateToleranceDegrees = 0.0002;
    private boolean legacyPreserveNonSpatialUpdates = true;
    private boolean requirePolygonBoundary = false;
    private String spatialProvider = "UNAVAILABLE";
    private String hmacSecret = "";
    private String hmacPreviousSecret = "";
    private String hmacKeyId = "v1";
    private String hmacPreviousKeyId = "";
    private long evidenceTtlSeconds = 1800L;
    private long pinConfirmationTtlSeconds = 900L;
    private boolean allowRangeInterpolated = false;
    private int pinMaxDriftPremiseMeters = 500;
    private int pinMaxDriftStreetMeters = 1500;
    private int pinMaxDriftAreaMeters = 3000;
    private double pinViewportBufferMeters = 350.0;
    private double pinReverseGeocodeTriggerMeters = 150.0;
    private long allowedClockSkewSeconds = 30L;
    private int maxLocalRateLimitEntries = 4096;
    private int googleCoordinateRetentionDays = 30;
    private boolean exemptMovedUserPinFromGoogleRetention = false;
    private int minIndependentPinShiftMeters = 25;
    private int maxSessionAutocompleteCalls = 20;
    private boolean requireVerificationToken = false;
    private boolean failClosedReplayOnRedisError = true;

    public Optional<AddressProviderType> resolveProviderType() {
        return AddressProviderType.fromConfig(provider);
    }
}
