package com.nexus.user.infrastructure.address;

import com.nexus.common.exception.BusinessException;
import com.nexus.user.domain.model.address.AddressPrecision;
import com.nexus.user.domain.model.address.AddressVerificationStatus;
import com.nexus.user.domain.model.address.PlaceDetailResult;
import com.nexus.user.domain.port.address.AddressSuggestionProvider;
import com.nexus.user.infrastructure.persistence.*;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.dao.OptimisticLockingFailureException;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.core.script.DefaultRedisScript;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Enforces Google Maps Platform coordinate retention rules (<= 30 consecutive calendar days)
 * across saved addresses, store entities, and seller registrations without ever deleting
 * user-entered address text, catalog codes, Google Place IDs, or non-Google device GPS coordinates.
 */
@Slf4j
@Service
public class GoogleCoordinateRetentionService {

    public static final String FAILURE_RETENTION_EXPIRED = "PROVIDER_RETENTION_EXPIRED";
    public static final String META_COORDS_PURGED = "google_coords_purged:retention_30d";
    public static final String MAP_PROVIDER_GOOGLE_ANCHOR = "GOOGLE_ANCHOR_CONFIRMED";
    public static final String MAP_PROVIDER_USER_PIN = "USER_CONFIRMED_PIN";
    public static final String MAP_PROVIDER_USER_GPS = "USER_GPS";

    public static final String SWEEP_LOCK_KEY = "addr:retention:sweep:lock";
    private static final Duration SWEEP_LOCK_TTL = Duration.ofMinutes(5);
    private static final Pattern ANCHOR_DIST_PATTERN = Pattern.compile("anchor_dist=(\\d+)m");
    private static final DefaultRedisScript<Long> RELEASE_LOCK_SCRIPT = new DefaultRedisScript<>(
            "if redis.call('get', KEYS[1]) == ARGV[1] then return redis.call('del', KEYS[1]) else return 0 end",
            Long.class
    );

    private final AddressVerificationProperties properties;
    private final UserAddressJpaRepository userAddressRepository;
    private final StoreJpaRepository storeRepository;
    private final StoreRegistrationJpaRepository storeRegistrationRepository;
    private final SellerRegistrationJpaRepository sellerRegistrationRepository;
    private final AddressSuggestionProvider suggestionProvider;
    private final StringRedisTemplate redisTemplate;
    private final Clock clock;

    @Autowired
    public GoogleCoordinateRetentionService(
            AddressVerificationProperties properties,
            UserAddressJpaRepository userAddressRepository,
            StoreJpaRepository storeRepository,
            StoreRegistrationJpaRepository storeRegistrationRepository,
            SellerRegistrationJpaRepository sellerRegistrationRepository,
            @Autowired(required = false) AddressSuggestionProvider suggestionProvider,
            @Autowired(required = false) StringRedisTemplate redisTemplate
    ) {
        this(
                properties,
                userAddressRepository,
                storeRepository,
                storeRegistrationRepository,
                sellerRegistrationRepository,
                suggestionProvider,
                redisTemplate,
                Clock.systemUTC()
        );
    }

    public GoogleCoordinateRetentionService(
            AddressVerificationProperties properties,
            UserAddressJpaRepository userAddressRepository,
            StoreJpaRepository storeRepository,
            StoreRegistrationJpaRepository storeRegistrationRepository,
            SellerRegistrationJpaRepository sellerRegistrationRepository,
            AddressSuggestionProvider suggestionProvider,
            Clock clock
    ) {
        this(
                properties,
                userAddressRepository,
                storeRepository,
                storeRegistrationRepository,
                sellerRegistrationRepository,
                suggestionProvider,
                null,
                clock
        );
    }

    public GoogleCoordinateRetentionService(
            AddressVerificationProperties properties,
            UserAddressJpaRepository userAddressRepository,
            StoreJpaRepository storeRepository,
            StoreRegistrationJpaRepository storeRegistrationRepository,
            SellerRegistrationJpaRepository sellerRegistrationRepository,
            AddressSuggestionProvider suggestionProvider,
            StringRedisTemplate redisTemplate,
            Clock clock
    ) {
        this.properties = properties != null ? properties : new AddressVerificationProperties();
        this.userAddressRepository = userAddressRepository;
        this.storeRepository = storeRepository;
        this.storeRegistrationRepository = storeRegistrationRepository;
        this.sellerRegistrationRepository = sellerRegistrationRepository;
        this.suggestionProvider = suggestionProvider;
        this.redisTemplate = redisTemplate;
        this.clock = clock != null ? clock : Clock.systemUTC();
    }

    /**
     * Checks whether a saved {@link UserAddressJpaEntity} holds Google-derived coordinates past the 30-day ceiling
     * or with a missing/inconsistent verification timestamp.
     * On expiry: attempts Place-ID refresh ONLY when legal and provider is healthy/ROOFTOP/matching;
     * otherwise purges restricted Google coordinates and resets verificationStatus to UNVERIFIED.
     */
    @Transactional
    public UserAddressJpaEntity refreshOrExpireUserAddressOnUse(UserAddressJpaEntity entity) {
        if (!isExpiredGoogleEntity(entity)) {
            return entity;
        }

        if (AddressVerificationStatus.VERIFIED.name().equalsIgnoreCase(entity.getVerificationStatus())
                && entity.getProviderPlaceId() != null && !entity.getProviderPlaceId().isBlank()
                && suggestionProvider != null && suggestionProvider.isAvailable() && suggestionProvider.isAuthoritative()) {
            try {
                Optional<PlaceDetailResult> refreshedOpt = suggestionProvider.getPlaceDetail(
                        entity.getProviderPlaceId().trim(),
                        entity.getProvinceCode(),
                        entity.getWardCode()
                );
                if (refreshedOpt.isPresent() && isFreshVerifiedDetailValid(entity, refreshedOpt.get())) {
                    PlaceDetailResult fresh = refreshedOpt.get();
                    entity.setLatitude(fresh.latitude());
                    entity.setLongitude(fresh.longitude());
                    entity.setFormattedAddress(fresh.formattedAddress());
                    entity.setVerifiedAt(clock.instant());
                    entity.setVerificationFailureReason(null);
                    entity.setVerificationMetadata("google_coords_refreshed:" + fresh.placeId());
                    return userAddressRepository.save(entity);
                }
            } catch (BusinessException ex) {
                log.warn("Failed to refresh expired Google coordinates for address {} ({}); purging stale coordinates",
                        entity.getId(), ex.getErrorCode());
            } catch (Exception ex) {
                log.warn("Unexpected error refreshing expired Google coordinates for address {}; purging stale coordinates",
                        entity.getId());
            }
        }

        purgeExpiredUserAddressCoordinates(entity);
        return userAddressRepository.save(entity);
    }

    /**
     * Returns whether an address holds Google-derived coordinates whose retention window expired
     * or whose timestamp is missing/corrupted.
     */
    public boolean isExpiredGoogleEntity(UserAddressJpaEntity entity) {
        return entity != null
                && hasGoogleDerivedCoordinates(entity, properties)
                && isPastOrInvalidRetentionWindow(entity.getVerifiedAt());
    }

    /**
     * Scheduled retention sweep handling rows whose owner has not edited them in > 30 days
     * or whose verification timestamp is missing/inconsistent.
     * Coordinated via Redis lock across instances, with per-row optimistic locking resilience.
     */
    @Scheduled(fixedDelayString = "${nexus.address.verification.retention-purge-interval-ms:3600000}")
    @Transactional
    public RetentionSweepResult enforceScheduledRetention() {
        String lockToken = tryAcquireSweepLock();
        if (lockToken == null) {
            return new RetentionSweepResult(0, 0, 0, 0);
        }
        try {
            Instant cutoff = retentionCutoff();
            Instant futureCutoff = futureSkewCutoff();
            int purgedAddresses = 0;
            int purgedStores = 0;
            int purgedStoreRegs = 0;
            int purgedSellerRegs = 0;

            if (userAddressRepository != null) {
                List<UserAddressJpaEntity> candidates = userAddressRepository.findGoogleRetentionCandidates(cutoff, futureCutoff);
                for (UserAddressJpaEntity entity : candidates) {
                    if (hasGoogleDerivedCoordinates(entity, properties) && isPastOrInvalidRetentionWindow(entity.getVerifiedAt())) {
                        try {
                            purgeExpiredUserAddressCoordinates(entity);
                            userAddressRepository.save(entity);
                            purgedAddresses++;
                        } catch (OptimisticLockingFailureException ex) {
                            log.warn("Concurrent modification while purging expired user address {}; deferring to next sweep", entity.getId());
                        }
                    }
                }
            }

            if (storeRepository != null) {
                for (StoreJpaEntity store : storeRepository.findGoogleRetentionCandidates(cutoff, futureCutoff)) {
                    if (hasGoogleDerivedPickupCoordinates(
                            store.getAddressVerificationStatus(), store.getAddressVerificationProvider(), properties)
                            && isPastOrInvalidRetentionWindow(store.getAddressVerifiedAt())) {
                        try {
                            store.setPickupLatitude(null);
                            store.setPickupLongitude(null);
                            store.setPickupFormattedAddress(null);
                            store.setAddressVerificationStatus(AddressVerificationStatus.UNVERIFIED.name());
                            store.setPickupLocationPrecision(AddressPrecision.UNKNOWN.name());
                            store.setAddressVerifiedAt(null);
                            store.setAddressVerificationFailureReason(FAILURE_RETENTION_EXPIRED);
                            storeRepository.save(store);
                            purgedStores++;
                        } catch (OptimisticLockingFailureException ex) {
                            log.warn("Concurrent modification while purging expired store {}; deferring", store.getId());
                        }
                    }
                }
            }

            if (storeRegistrationRepository != null) {
                for (StoreRegistrationJpaEntity reg : storeRegistrationRepository.findGoogleRetentionCandidates(cutoff, futureCutoff)) {
                    if (hasGoogleDerivedPickupCoordinates(
                            reg.getAddressVerificationStatus(), reg.getAddressVerificationProvider(), properties)
                            && isPastOrInvalidRetentionWindow(reg.getAddressVerifiedAt())) {
                        try {
                            reg.setPickupLatitude(null);
                            reg.setPickupLongitude(null);
                            reg.setPickupFormattedAddress(null);
                            reg.setAddressVerificationStatus(AddressVerificationStatus.UNVERIFIED.name());
                            reg.setPickupLocationPrecision(AddressPrecision.UNKNOWN.name());
                            reg.setAddressVerifiedAt(null);
                            reg.setAddressVerificationFailureReason(FAILURE_RETENTION_EXPIRED);
                            storeRegistrationRepository.save(reg);
                            purgedStoreRegs++;
                        } catch (OptimisticLockingFailureException ex) {
                            log.warn("Concurrent modification while purging expired store registration {}; deferring", reg.getId());
                        }
                    }
                }
            }

            if (sellerRegistrationRepository != null) {
                for (SellerRegistrationJpaEntity reg : sellerRegistrationRepository.findGoogleRetentionCandidates(cutoff, futureCutoff)) {
                    if (hasGoogleDerivedPickupCoordinates(
                            reg.getAddressVerificationStatus(), reg.getAddressVerificationProvider(), properties)
                            && isPastOrInvalidRetentionWindow(reg.getAddressVerifiedAt())) {
                        try {
                            reg.setPickupLatitude(null);
                            reg.setPickupLongitude(null);
                            reg.setPickupFormattedAddress(null);
                            reg.setAddressVerificationStatus(AddressVerificationStatus.UNVERIFIED.name());
                            reg.setPickupLocationPrecision(AddressPrecision.UNKNOWN.name());
                            reg.setAddressVerifiedAt(null);
                            reg.setAddressVerificationFailureReason(FAILURE_RETENTION_EXPIRED);
                            sellerRegistrationRepository.save(reg);
                            purgedSellerRegs++;
                        } catch (OptimisticLockingFailureException ex) {
                            log.warn("Concurrent modification while purging expired seller registration {}; deferring", reg.getId());
                        }
                    }
                }
            }

            RetentionSweepResult result = new RetentionSweepResult(purgedAddresses, purgedStores, purgedStoreRegs, purgedSellerRegs);
            if (result.totalPurged() > 0) {
                log.info("Google coordinate 30-day retention sweep purged {} user_addresses, {} stores, {} store_registrations, {} seller_registrations",
                        purgedAddresses, purgedStores, purgedStoreRegs, purgedSellerRegs);
            }
            return result;
        } finally {
            releaseSweepLock(lockToken);
        }
    }

    public static boolean hasGoogleDerivedCoordinates(UserAddressJpaEntity entity) {
        return hasGoogleDerivedCoordinates(entity, new AddressVerificationProperties());
    }

    public static boolean hasGoogleDerivedCoordinates(
            UserAddressJpaEntity entity,
            AddressVerificationProperties props
    ) {
        if (entity == null || entity.getLatitude() == null || entity.getLongitude() == null) {
            return false;
        }
        String mapProvider = entity.getMapProvider();
        if (MAP_PROVIDER_USER_GPS.equalsIgnoreCase(mapProvider)) {
            return false;
        }
        String status = entity.getVerificationStatus();
        if (AddressVerificationStatus.VERIFIED.name().equalsIgnoreCase(status)
                || MAP_PROVIDER_GOOGLE_ANCHOR.equalsIgnoreCase(mapProvider)) {
            return true;
        }
        if (AddressVerificationStatus.PIN_CONFIRMED.name().equalsIgnoreCase(status)) {
            boolean allowExemption = props != null && props.isExemptMovedUserPinFromGoogleRetention();
            int minShiftMeters = props != null ? Math.max(props.getMinIndependentPinShiftMeters(), 1) : 25;
            if (allowExemption
                    && MAP_PROVIDER_USER_PIN.equalsIgnoreCase(mapProvider)
                    && parseAnchorDistanceMeters(entity.getVerificationMetadata()) >= minShiftMeters) {
                return false;
            }
            return true;
        }
        return "GOOGLE_PLACES".equalsIgnoreCase(entity.getVerificationProvider())
                && ("GOOGLE_PLACES".equalsIgnoreCase(mapProvider) || "GOOGLE_GEOCODING".equalsIgnoreCase(mapProvider));
    }

    public static int parseAnchorDistanceMeters(String verificationMetadata) {
        if (verificationMetadata == null || verificationMetadata.isBlank()) {
            return 0;
        }
        Matcher m = ANCHOR_DIST_PATTERN.matcher(verificationMetadata);
        if (!m.find()) {
            return 0;
        }
        try {
            return Integer.parseInt(m.group(1));
        } catch (NumberFormatException ex) {
            return 0;
        }
    }

    private static boolean hasGoogleDerivedPickupCoordinates(
            String status,
            String provider,
            AddressVerificationProperties props
    ) {
        if (MAP_PROVIDER_USER_GPS.equalsIgnoreCase(provider)) {
            return false;
        }
        if (MAP_PROVIDER_USER_PIN.equalsIgnoreCase(provider)
                && props != null && props.isExemptMovedUserPinFromGoogleRetention()) {
            return false;
        }
        if (AddressVerificationStatus.VERIFIED.name().equalsIgnoreCase(status)) {
            return true;
        }
        return "GOOGLE_PLACES".equalsIgnoreCase(provider)
                || "GOOGLE_GEOCODING".equalsIgnoreCase(provider)
                || MAP_PROVIDER_GOOGLE_ANCHOR.equalsIgnoreCase(provider);
    }

    private String tryAcquireSweepLock() {
        String token = UUID.randomUUID().toString();
        if (redisTemplate == null) {
            return token;
        }
        try {
            Boolean acquired = redisTemplate.opsForValue().setIfAbsent(SWEEP_LOCK_KEY, token, SWEEP_LOCK_TTL);
            return Boolean.TRUE.equals(acquired) ? token : null;
        } catch (Exception ex) {
            // Do not skip compliance expiry on transient Redis blip; per-row optimistic locking remains active
            log.warn("Redis lock unavailable for Google coordinate retention sweep ({}); running local sweep", ex.getMessage());
            return token;
        }
    }

    private void releaseSweepLock(String token) {
        if (redisTemplate == null || token == null) {
            return;
        }
        try {
            redisTemplate.execute(RELEASE_LOCK_SCRIPT, List.of(SWEEP_LOCK_KEY), token);
        } catch (Exception ex) {
            log.debug("Failed releasing retention sweep lock cleanly: {}", ex.getMessage());
        }
    }

    private static void purgeExpiredUserAddressCoordinates(UserAddressJpaEntity entity) {
        entity.setLatitude(null);
        entity.setLongitude(null);
        entity.setFormattedAddress(null);
        entity.setVerifiedStreetAddress(null);
        entity.setVerificationStatus(AddressVerificationStatus.UNVERIFIED.name());
        entity.setLocationPrecision(AddressPrecision.UNKNOWN.name());
        entity.setVerifiedAt(null);
        entity.setVerificationFailureReason(FAILURE_RETENTION_EXPIRED);
        entity.setVerificationMetadata(META_COORDS_PURGED);
    }

    private static boolean isFreshVerifiedDetailValid(UserAddressJpaEntity entity, PlaceDetailResult fresh) {
        if (fresh == null || !fresh.authoritative() || fresh.latitude() == null || fresh.longitude() == null) {
            return false;
        }
        if (fresh.precision() != AddressPrecision.ROOFTOP || !fresh.hasStreetNumber()) {
            return false;
        }
        if (entity.getProvinceCode() != null && fresh.provinceCode() != null
                && !entity.getProvinceCode().equalsIgnoreCase(fresh.provinceCode())) {
            return false;
        }
        if (entity.getWardCode() != null && fresh.wardCode() != null
                && !entity.getWardCode().equalsIgnoreCase(fresh.wardCode())) {
            return false;
        }
        return true;
    }

    private boolean isPastOrInvalidRetentionWindow(Instant verifiedAt) {
        if (verifiedAt == null) {
            return true;
        }
        return verifiedAt.isBefore(retentionCutoff()) || verifiedAt.isAfter(futureSkewCutoff());
    }

    private Instant retentionCutoff() {
        int days = Math.min(Math.max(properties.getGoogleCoordinateRetentionDays(), 1), 30);
        return clock.instant().minus(days, ChronoUnit.DAYS);
    }

    private Instant futureSkewCutoff() {
        return clock.instant().plus(1, ChronoUnit.DAYS);
    }

    public record RetentionSweepResult(
            int userAddressesPurged,
            int storesPurged,
            int storeRegistrationsPurged,
            int sellerRegistrationsPurged
    ) {
        public int totalPurged() {
            return userAddressesPurged + storesPurged + storeRegistrationsPurged + sellerRegistrationsPurged;
        }
    }
}
