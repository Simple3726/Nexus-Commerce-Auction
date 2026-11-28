package com.nexus.user.address;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.nexus.common.exception.BusinessException;
import com.nexus.user.application.dto.GeocodeLocationResponse;
import com.nexus.user.application.dto.UserAddressResponse;
import com.nexus.user.application.port.UserRepository;
import com.nexus.user.application.service.GeocodingServiceImpl;
import com.nexus.user.application.service.UserAddressServiceImpl;
import com.nexus.user.domain.model.address.*;
import com.nexus.user.domain.port.address.AddressSuggestionProvider;
import com.nexus.user.infrastructure.address.*;
import com.nexus.user.infrastructure.exception.UserErrorCode;
import com.nexus.user.infrastructure.persistence.*;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.dao.OptimisticLockingFailureException;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.core.ValueOperations;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;
import java.time.temporal.ChronoUnit;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class GoogleCoordinateRetentionServiceTest {

    private static final Instant FIXED_NOW = Instant.parse("2026-11-23T12:00:00Z");
    private static final String TEST_SECRET = "g2-retention-security-secret-256bits-minimum-len-01";

    @Mock private UserAddressJpaRepository userAddressRepository;
    @Mock private StoreJpaRepository storeRepository;
    @Mock private StoreRegistrationJpaRepository storeRegistrationRepository;
    @Mock private SellerRegistrationJpaRepository sellerRegistrationRepository;
    @Mock private UserRepository userRepository;
    @Mock private AddressSuggestionProvider suggestionProvider;

    private AddressVerificationProperties properties;
    private Clock fixedClock;
    private GoogleCoordinateRetentionService retentionService;

    @BeforeEach
    void setUp() {
        properties = new AddressVerificationProperties();
        properties.setMode(AddressVerificationMode.ENFORCE);
        properties.setRequireVerificationToken(true);
        properties.setHmacSecret(TEST_SECRET);
        properties.setEvidenceTtlSeconds(1800L);
        properties.setPinConfirmationTtlSeconds(900L);
        properties.setGoogleCoordinateRetentionDays(30);
        properties.setExemptMovedUserPinFromGoogleRetention(false);
        properties.setMinIndependentPinShiftMeters(25);

        fixedClock = Clock.fixed(FIXED_NOW, ZoneOffset.UTC);
        retentionService = new GoogleCoordinateRetentionService(
                properties,
                userAddressRepository,
                storeRepository,
                storeRegistrationRepository,
                sellerRegistrationRepository,
                suggestionProvider,
                fixedClock
        );

        lenient().when(userAddressRepository.save(any(UserAddressJpaEntity.class))).thenAnswer(inv -> inv.getArgument(0));
        lenient().when(storeRepository.save(any(StoreJpaEntity.class))).thenAnswer(inv -> inv.getArgument(0));
        lenient().when(storeRegistrationRepository.save(any(StoreRegistrationJpaEntity.class))).thenAnswer(inv -> inv.getArgument(0));
        lenient().when(sellerRegistrationRepository.save(any(SellerRegistrationJpaEntity.class))).thenAnswer(inv -> inv.getArgument(0));
    }

    private UserAddressJpaEntity buildUserAddress(
            String status,
            String verificationProvider,
            String mapProvider,
            String precision,
            String placeId,
            Instant verifiedAt,
            String metadata
    ) {
        return UserAddressJpaEntity.builder()
                .id(UUID.randomUUID())
                .userId(UUID.randomUUID())
                .addressType("SHIPPING")
                .label("Nhà riêng")
                .recipientName("Nguyen Van A")
                .phoneNumber("0909123456")
                .streetAddress("123 Đường Lê Lợi")
                .verifiedStreetAddress("123 Đường Lê Lợi")
                .formattedAddress("123 Đường Lê Lợi, Phường Bến Thành, TP.HCM")
                .fullAddress("123 Đường Lê Lợi, Phường Bến Thành, Thành phố Hồ Chí Minh")
                .ward("Phường Bến Thành")
                .province("Thành phố Hồ Chí Minh")
                .provinceCode("VN-79")
                .wardCode("VN-79-26743")
                .country("Vietnam")
                .latitude(new BigDecimal("10.7725100"))
                .longitude(new BigDecimal("106.6980200"))
                .providerPlaceId(placeId)
                .mapProvider(mapProvider)
                .verificationStatus(status)
                .verificationProvider(verificationProvider)
                .locationPrecision(precision)
                .verifiedAt(verifiedAt)
                .verificationMetadata(metadata)
                .build();
    }

    @Test
    @DisplayName("Scheduled retention purges unedited >30d or missing/skewed-timestamp Google coords across all 4 tables while keeping Place ID & text")
    void enforceScheduledRetention_purgesExpiredAndMissingTimestampGoogleCoordsAcrossAllTables() {
        Instant expiredAt = FIXED_NOW.minus(31, ChronoUnit.DAYS);
        Instant futureSkewAt = FIXED_NOW.plus(5, ChronoUnit.DAYS);

        UserAddressJpaEntity placesExpired = buildUserAddress(
                "VERIFIED", "GOOGLE_PLACES", "GOOGLE_PLACES", "ROOFTOP",
                "ChIJ-places-31d", expiredAt, null
        );
        UserAddressJpaEntity missingTimestamp = buildUserAddress(
                "VERIFIED", "GOOGLE_PLACES", "GOOGLE_GEOCODING", "ROOFTOP",
                "ChIJ-missing-ts", null, null
        );
        UserAddressJpaEntity futureSkewedTimestamp = buildUserAddress(
                "VERIFIED", "GOOGLE_PLACES", "GOOGLE_PLACES", "ROOFTOP",
                "ChIJ-future-ts", futureSkewAt, null
        );
        StoreJpaEntity storeExpired = StoreJpaEntity.builder()
                .id(UUID.randomUUID())
                .sellerId(UUID.randomUUID())
                .name("Nexus Store")
                .slug("nexus-store")
                .pickupAddress("123 Lê Lợi")
                .pickupWard("Phường Bến Thành")
                .pickupCity("Thành phố Hồ Chí Minh")
                .pickupProvinceCode("VN-79")
                .pickupWardCode("VN-79-26743")
                .pickupLatitude(new BigDecimal("10.7725100"))
                .pickupLongitude(new BigDecimal("106.6980200"))
                .pickupProviderPlaceId("ChIJ-store-31d")
                .pickupFormattedAddress("123 Lê Lợi, Bến Thành")
                .addressVerificationStatus("VERIFIED")
                .addressVerificationProvider("GOOGLE_PLACES")
                .pickupLocationPrecision("ROOFTOP")
                .addressVerifiedAt(expiredAt)
                .build();
        StoreRegistrationJpaEntity storeRegExpired = StoreRegistrationJpaEntity.builder()
                .id(UUID.randomUUID())
                .userId(UUID.randomUUID())
                .storeName("Reg Store")
                .phone("0909111222")
                .email("reg@nexus.vn")
                .pickupAddress("45 Nguyễn Huệ")
                .ward("Phường Sài Gòn")
                .city("Thành phố Hồ Chí Minh")
                .pickupProvinceCode("VN-79")
                .pickupWardCode("VN-79-26734")
                .pickupLatitude(new BigDecimal("10.7731000"))
                .pickupLongitude(new BigDecimal("106.7031000"))
                .pickupProviderPlaceId("ChIJ-sreg-31d")
                .pickupFormattedAddress("45 Nguyễn Huệ, Sài Gòn")
                .addressVerificationStatus("PIN_CONFIRMED")
                .addressVerificationProvider("GOOGLE_PLACES")
                .pickupLocationPrecision("STREET")
                .addressVerifiedAt(null)
                .build();
        SellerRegistrationJpaEntity sellerRegExpired = SellerRegistrationJpaEntity.builder()
                .id(UUID.randomUUID())
                .userId(UUID.randomUUID())
                .identityFullName("Seller Test")
                .identityNumber("079099000111")
                .cccdFrontUrl("https://cdn.nexus/f.jpg")
                .cccdBackUrl("https://cdn.nexus/b.jpg")
                .portraitUrl("https://cdn.nexus/p.jpg")
                .taxCode("0101234567")
                .storeName("Seller Pickup")
                .pickupAddress("78 Pasteur")
                .pickupWard("Phường Bến Thành")
                .pickupCity("Thành phố Hồ Chí Minh")
                .pickupProvinceCode("VN-79")
                .pickupWardCode("VN-79-26743")
                .pickupLatitude(new BigDecimal("10.7740000"))
                .pickupLongitude(new BigDecimal("106.6990000"))
                .pickupProviderPlaceId("ChIJ-selreg-31d")
                .pickupFormattedAddress("78 Pasteur, Bến Thành")
                .addressVerificationStatus("VERIFIED")
                .addressVerificationProvider("GOOGLE_PLACES")
                .pickupLocationPrecision("ROOFTOP")
                .addressVerifiedAt(expiredAt)
                .build();

        when(userAddressRepository.findGoogleRetentionCandidates(
                FIXED_NOW.minus(30, ChronoUnit.DAYS), FIXED_NOW.plus(1, ChronoUnit.DAYS)))
                .thenReturn(List.of(placesExpired, missingTimestamp, futureSkewedTimestamp));
        when(storeRepository.findGoogleRetentionCandidates(any(), any()))
                .thenReturn(List.of(storeExpired));
        when(storeRegistrationRepository.findGoogleRetentionCandidates(any(), any()))
                .thenReturn(List.of(storeRegExpired));
        when(sellerRegistrationRepository.findGoogleRetentionCandidates(any(), any()))
                .thenReturn(List.of(sellerRegExpired));

        GoogleCoordinateRetentionService.RetentionSweepResult result = retentionService.enforceScheduledRetention();

        assertEquals(3, result.userAddressesPurged());
        assertEquals(1, result.storesPurged());
        assertEquals(1, result.storeRegistrationsPurged());
        assertEquals(1, result.sellerRegistrationsPurged());

        for (UserAddressJpaEntity ua : List.of(placesExpired, missingTimestamp, futureSkewedTimestamp)) {
            assertNull(ua.getLatitude());
            assertNull(ua.getLongitude());
            assertNull(ua.getFormattedAddress());
            assertNull(ua.getVerifiedStreetAddress());
            assertNull(ua.getVerifiedAt());
            assertEquals("UNVERIFIED", ua.getVerificationStatus());
            assertEquals("UNKNOWN", ua.getLocationPrecision());
            assertEquals("PROVIDER_RETENTION_EXPIRED", ua.getVerificationFailureReason());
            assertEquals("google_coords_purged:retention_30d", ua.getVerificationMetadata());
            assertNotNull(ua.getProviderPlaceId());
            assertEquals("123 Đường Lê Lợi", ua.getStreetAddress());
            assertEquals("VN-79", ua.getProvinceCode());
            assertEquals("VN-79-26743", ua.getWardCode());
        }

        assertNull(storeExpired.getPickupLatitude());
        assertEquals("UNVERIFIED", storeExpired.getAddressVerificationStatus());
        assertEquals("ChIJ-store-31d", storeExpired.getPickupProviderPlaceId());

        assertNull(storeRegExpired.getPickupLatitude());
        assertEquals("UNVERIFIED", storeRegExpired.getAddressVerificationStatus());
        assertEquals("ChIJ-sreg-31d", storeRegExpired.getPickupProviderPlaceId());

        assertNull(sellerRegExpired.getPickupLatitude());
        assertEquals("UNVERIFIED", sellerRegExpired.getAddressVerificationStatus());
        assertEquals("ChIJ-selreg-31d", sellerRegExpired.getPickupProviderPlaceId());
    }

    @Test
    @DisplayName("Conservative pin provenance expires small/anchored Google pins by default; legal opt-in only exempts >=25m shifts")
    void enforceScheduledRetention_conservativePinProvenanceAndLegalOptInThreshold() {
        Instant expiredAt = FIXED_NOW.minus(45, ChronoUnit.DAYS);

        UserAddressJpaEntity smallNudgePin = buildUserAddress(
                "PIN_CONFIRMED", "GOOGLE_PLACES", "USER_CONFIRMED_PIN", "USER_PIN_CONFIRMED",
                "ChIJ-anchor-15m", expiredAt, "pin_confirmed:anchor_dist=15m"
        );
        UserAddressJpaEntity movedPin45m = buildUserAddress(
                "PIN_CONFIRMED", "GOOGLE_PLACES", "USER_CONFIRMED_PIN", "USER_PIN_CONFIRMED",
                "ChIJ-anchor-45m", expiredAt, "pin_confirmed:anchor_dist=45m"
        );
        UserAddressJpaEntity unmovedGoogleAnchor = buildUserAddress(
                "PIN_CONFIRMED", "GOOGLE_PLACES", "GOOGLE_ANCHOR_CONFIRMED", "USER_PIN_CONFIRMED",
                "ChIJ-anchor-0m", expiredAt, "pin_confirmed:anchor_dist=0m"
        );
        UserAddressJpaEntity deviceGps = buildUserAddress(
                "PIN_CONFIRMED", "USER_GPS", "USER_GPS", "APPROXIMATE",
                null, expiredAt, "user_gps"
        );

        when(userAddressRepository.findGoogleRetentionCandidates(any(), any()))
                .thenReturn(List.of(smallNudgePin, movedPin45m, unmovedGoogleAnchor, deviceGps));
        when(storeRepository.findGoogleRetentionCandidates(any(), any())).thenReturn(List.of());
        when(storeRegistrationRepository.findGoogleRetentionCandidates(any(), any())).thenReturn(List.of());
        when(sellerRegistrationRepository.findGoogleRetentionCandidates(any(), any())).thenReturn(List.of());

        // Conservative default (exemptMovedUserPinFromGoogleRetention=false): ALL Google-anchored pins purge at >30d; only USER_GPS survives
        GoogleCoordinateRetentionService.RetentionSweepResult conservativeResult = retentionService.enforceScheduledRetention();
        assertEquals(3, conservativeResult.userAddressesPurged());
        assertNull(smallNudgePin.getLatitude());
        assertNull(movedPin45m.getLatitude());
        assertNull(unmovedGoogleAnchor.getLatitude());
        assertEquals(new BigDecimal("10.7725100"), deviceGps.getLatitude());

        // When explicit legal approval sets exemptMovedUserPinFromGoogleRetention=true, >=25m shift survives while <25m still expires
        properties.setExemptMovedUserPinFromGoogleRetention(true);
        UserAddressJpaEntity tinyShiftAfterApproval = buildUserAddress(
                "PIN_CONFIRMED", "GOOGLE_PLACES", "USER_CONFIRMED_PIN", "USER_PIN_CONFIRMED",
                "ChIJ-anchor-10m", expiredAt, "pin_confirmed:anchor_dist=10m"
        );
        UserAddressJpaEntity largeShiftAfterApproval = buildUserAddress(
                "PIN_CONFIRMED", "GOOGLE_PLACES", "USER_CONFIRMED_PIN", "USER_PIN_CONFIRMED",
                "ChIJ-anchor-60m", expiredAt, "pin_confirmed:anchor_dist=60m"
        );
        when(userAddressRepository.findGoogleRetentionCandidates(any(), any()))
                .thenReturn(List.of(tinyShiftAfterApproval, largeShiftAfterApproval));

        GoogleCoordinateRetentionService.RetentionSweepResult optedInResult = retentionService.enforceScheduledRetention();
        assertEquals(1, optedInResult.userAddressesPurged());
        assertNull(tinyShiftAfterApproval.getLatitude());
        assertEquals(new BigDecimal("10.7725100"), largeShiftAfterApproval.getLatitude());
        assertEquals("PIN_CONFIRMED", largeShiftAfterApproval.getVerificationStatus());
    }

    @Test
    @DisplayName("Multi-instance Redis lock prevents concurrent duplicate sweeps and per-row optimistic locking continues batch")
    @SuppressWarnings("unchecked")
    void enforceScheduledRetention_multiInstanceLockAndOptimisticConflictSafety() {
        StringRedisTemplate redis = mock(StringRedisTemplate.class);
        ValueOperations<String, String> valueOps = mock(ValueOperations.class);
        when(redis.opsForValue()).thenReturn(valueOps);
        when(valueOps.setIfAbsent(eq(GoogleCoordinateRetentionService.SWEEP_LOCK_KEY), anyString(), any(Duration.class)))
                .thenReturn(false)
                .thenReturn(true);

        GoogleCoordinateRetentionService clusteredRetention = new GoogleCoordinateRetentionService(
                properties, userAddressRepository, storeRepository, storeRegistrationRepository,
                sellerRegistrationRepository, suggestionProvider, redis, fixedClock
        );

        // Pod B sees lock held -> skips sweep without touching DB
        GoogleCoordinateRetentionService.RetentionSweepResult skipped = clusteredRetention.enforceScheduledRetention();
        assertEquals(0, skipped.totalPurged());
        verifyNoInteractions(userAddressRepository);

        // Pod A acquires lock; optimistic conflict on row 1 skips gracefully while row 2 still purges
        Instant expiredAt = FIXED_NOW.minus(35, ChronoUnit.DAYS);
        UserAddressJpaEntity racingRow = buildUserAddress("VERIFIED", "GOOGLE_PLACES", "GOOGLE_PLACES", "ROOFTOP", "ChIJ-race", expiredAt, null);
        UserAddressJpaEntity cleanRow = buildUserAddress("VERIFIED", "GOOGLE_PLACES", "GOOGLE_PLACES", "ROOFTOP", "ChIJ-ok", expiredAt, null);

        when(userAddressRepository.findGoogleRetentionCandidates(any(), any())).thenReturn(List.of(racingRow, cleanRow));
        when(userAddressRepository.save(racingRow)).thenThrow(new OptimisticLockingFailureException("concurrent update"));
        when(userAddressRepository.save(cleanRow)).thenReturn(cleanRow);
        when(storeRepository.findGoogleRetentionCandidates(any(), any())).thenReturn(List.of());
        when(storeRegistrationRepository.findGoogleRetentionCandidates(any(), any())).thenReturn(List.of());
        when(sellerRegistrationRepository.findGoogleRetentionCandidates(any(), any())).thenReturn(List.of());

        GoogleCoordinateRetentionService.RetentionSweepResult podAResult = clusteredRetention.enforceScheduledRetention();
        assertEquals(1, podAResult.userAddressesPurged());
        assertNull(cleanRow.getLatitude());
        verify(redis).execute(any(), eq(List.of(GoogleCoordinateRetentionService.SWEEP_LOCK_KEY)), anyString());
    }

    @Test
    @DisplayName("Active checkout/read refreshes expired VERIFIED address on healthy ROOFTOP match, redacts list read, and purges on outage/downgrade")
    void getAddressByIdAndList_refreshAndFailClosedBehaviourOnExpiry() {
        Instant expiredAt = FIXED_NOW.minus(35, ChronoUnit.DAYS);
        AddressVerificationServiceImpl dummyVerification = mock(AddressVerificationServiceImpl.class);
        UserAddressServiceImpl addressService = new UserAddressServiceImpl(
                userAddressRepository, userRepository, dummyVerification, retentionService
        );

        // List endpoint redacts expired Google coordinates in-flight even prior to sweep
        UserAddressJpaEntity unsweptExpired = buildUserAddress(
                "VERIFIED", "GOOGLE_PLACES", "GOOGLE_PLACES", "ROOFTOP",
                "ChIJ-unswept", expiredAt, null
        );
        when(userAddressRepository.findByUserIdOrderByIsDefaultDescCreatedAtDesc(unsweptExpired.getUserId()))
                .thenReturn(List.of(unsweptExpired));
        List<UserAddressResponse> listResponses = addressService.getAddresses(unsweptExpired.getUserId());
        assertEquals(1, listResponses.size());
        assertEquals("UNVERIFIED", listResponses.get(0).verificationStatus());
        assertNull(listResponses.get(0).latitude());
        assertNull(listResponses.get(0).formattedAddress());
        assertEquals("ChIJ-unswept", listResponses.get(0).providerPlaceId());

        // Case A: Healthy Place-ID refresh
        UserAddressJpaEntity healthyExpired = buildUserAddress(
                "VERIFIED", "GOOGLE_PLACES", "GOOGLE_PLACES", "ROOFTOP",
                "ChIJ-refresh-ok", expiredAt, null
        );
        when(userAddressRepository.findByIdAndUserId(healthyExpired.getId(), healthyExpired.getUserId()))
                .thenReturn(Optional.of(healthyExpired));
        when(suggestionProvider.isAvailable()).thenReturn(true);
        when(suggestionProvider.isAuthoritative()).thenReturn(true);
        when(suggestionProvider.getPlaceDetail("ChIJ-refresh-ok", "VN-79", "VN-79-26743"))
                .thenReturn(Optional.of(new PlaceDetailResult(
                        "ChIJ-refresh-ok", "123 Lê Lợi Refreshed", "123 Đường Lê Lợi",
                        "VN-79-26743", "Phường Bến Thành", "VN-79", "Thành phố Hồ Chí Minh", "Vietnam",
                        new BigDecimal("10.7725900"), new BigDecimal("106.6980900"),
                        AddressPrecision.ROOFTOP, "GOOGLE_PLACES", true, "g:ChIJ-refresh-ok"
                )));

        UserAddressResponse refreshed = addressService.getAddressById(healthyExpired.getUserId(), healthyExpired.getId());
        assertEquals("VERIFIED", refreshed.verificationStatus());
        assertEquals(new BigDecimal("10.7725900"), refreshed.latitude());
        assertEquals(FIXED_NOW, refreshed.verifiedAt());

        // Case B: Provider outage -> purge & reset UNVERIFIED
        UserAddressJpaEntity outageExpired = buildUserAddress(
                "VERIFIED", "GOOGLE_PLACES", "GOOGLE_PLACES", "ROOFTOP",
                "ChIJ-outage", expiredAt, null
        );
        when(userAddressRepository.findByIdAndUserId(outageExpired.getId(), outageExpired.getUserId()))
                .thenReturn(Optional.of(outageExpired));
        when(suggestionProvider.isAvailable()).thenReturn(false);

        UserAddressResponse outageRes = addressService.getAddressById(outageExpired.getUserId(), outageExpired.getId());
        assertEquals("UNVERIFIED", outageRes.verificationStatus());
        assertNull(outageRes.latitude());
        assertNull(outageRes.longitude());
        assertEquals("PROVIDER_RETENTION_EXPIRED", outageRes.verificationFailureReason());
        assertEquals("ChIJ-outage", outageRes.providerPlaceId());

        // Case C: Provider downgrades to STREET -> purge & reset UNVERIFIED
        UserAddressJpaEntity downgradedExpired = buildUserAddress(
                "VERIFIED", "GOOGLE_PLACES", "GOOGLE_PLACES", "ROOFTOP",
                "ChIJ-downgrade", expiredAt, null
        );
        when(userAddressRepository.findByIdAndUserId(downgradedExpired.getId(), downgradedExpired.getUserId()))
                .thenReturn(Optional.of(downgradedExpired));
        when(suggestionProvider.isAvailable()).thenReturn(true);
        when(suggestionProvider.getPlaceDetail("ChIJ-downgrade", "VN-79", "VN-79-26743"))
                .thenReturn(Optional.of(new PlaceDetailResult(
                        "ChIJ-downgrade", "Đường Lê Lợi", "Đường Lê Lợi",
                        "VN-79-26743", "Phường Bến Thành", "VN-79", "Thành phố Hồ Chí Minh", "Vietnam",
                        new BigDecimal("10.7725900"), new BigDecimal("106.6980900"),
                        AddressPrecision.STREET, "GOOGLE_PLACES", true, "g:ChIJ-downgrade",
                        false, "ROUTE", null, false, 1, false
                )));

        UserAddressResponse downgradedRes = addressService.getAddressById(downgradedExpired.getUserId(), downgradedExpired.getId());
        assertEquals("UNVERIFIED", downgradedRes.verificationStatus());
        assertNull(downgradedRes.latitude());
        assertEquals("PROVIDER_RETENTION_EXPIRED", downgradedRes.verificationFailureReason());

        // Case D: Expired GOOGLE_ANCHOR_CONFIRMED PIN_CONFIRMED -> never auto-promoted to VERIFIED
        UserAddressJpaEntity expiredAnchorPin = buildUserAddress(
                "PIN_CONFIRMED", "GOOGLE_PLACES", "GOOGLE_ANCHOR_CONFIRMED", "USER_PIN_CONFIRMED",
                "ChIJ-anchor-pin", expiredAt, "pin_confirmed:anchor_dist=0m"
        );
        when(userAddressRepository.findByIdAndUserId(expiredAnchorPin.getId(), expiredAnchorPin.getUserId()))
                .thenReturn(Optional.of(expiredAnchorPin));

        UserAddressResponse anchorRes = addressService.getAddressById(expiredAnchorPin.getUserId(), expiredAnchorPin.getId());
        assertEquals("UNVERIFIED", anchorRes.verificationStatus());
        assertNull(anchorRes.latitude());
    }

    @Test
    @DisplayName("Shared Redis detail cache never caches or leaks user-bound AVT tokens across different actors")
    @SuppressWarnings("unchecked")
    void crossUserRedisDetailCache_doesNotLeakSignedTokensAcrossUsers() {
        VersionedAdministrativeDivisionCatalog catalog = new VersionedAdministrativeDivisionCatalog();
        AddressVerificationTokenService tokenService = new AddressVerificationTokenService(properties, fixedClock, new ObjectMapper());
        AddressTokenReplayGuard replayGuard = AddressTokenReplayGuard.inMemoryForUnitTest(properties, fixedClock);
        AddressVerificationServiceImpl verificationService = new AddressVerificationServiceImpl(
                properties, suggestionProvider, catalog, new UnavailableSpatialBoundaryChecker(),
                null, tokenService, replayGuard
        );

        Map<String, String> redisStore = new HashMap<>();
        StringRedisTemplate redis = mock(StringRedisTemplate.class);
        ValueOperations<String, String> valueOps = mock(ValueOperations.class);
        when(redis.opsForValue()).thenReturn(valueOps);
        when(valueOps.get(anyString())).thenAnswer(inv -> redisStore.get(inv.<String>getArgument(0)));
        doAnswer(inv -> {
            redisStore.put(inv.getArgument(0), inv.getArgument(1));
            return null;
        }).when(valueOps).set(anyString(), anyString(), any(Duration.class));

        when(suggestionProvider.isAvailable()).thenReturn(true);
        when(suggestionProvider.isAuthoritative()).thenReturn(true);
        when(suggestionProvider.providerName()).thenReturn("GOOGLE_PLACES");
        when(suggestionProvider.getPlaceDetail("ChIJ-shared-place", "VN-79", "VN-79-26743"))
                .thenReturn(Optional.of(new PlaceDetailResult(
                        "ChIJ-shared-place", "123 Lê Lợi, Phường Bến Thành, TP.HCM", "123 Đường Lê Lợi",
                        "VN-79-26743", "Phường Bến Thành", "VN-79", "Thành phố Hồ Chí Minh", "Vietnam",
                        new BigDecimal("10.7725100"), new BigDecimal("106.6980200"),
                        AddressPrecision.ROOFTOP, "GOOGLE_PLACES", true, "g:ChIJ-shared-place"
                )));

        GeocodingServiceImpl cachedGeo = new GeocodingServiceImpl(
                suggestionProvider, catalog, properties, redis, tokenService, verificationService
        );

        UUID userA = UUID.randomUUID();
        UUID userB = UUID.randomUUID();

        GeocodeLocationResponse resA = cachedGeo.getPlaceDetail(
                userA, "USER_ADDRESS", "ChIJ-shared-place", "VN-79", "VN-79-26743", null, null, null, null
        );
        GeocodeLocationResponse resB = cachedGeo.getPlaceDetail(
                userB, "USER_ADDRESS", "ChIJ-shared-place", "VN-79", "VN-79-26743", null, null, null, null
        );

        verify(suggestionProvider, times(1)).getPlaceDetail("ChIJ-shared-place", "VN-79", "VN-79-26743");
        assertEquals(1, redisStore.size());
        String cachedJson = redisStore.values().iterator().next();
        assertFalse(cachedJson.contains(resA.verificationToken()), "Cached Redis JSON must never embed actor tokens");
        assertNotEquals(resA.verificationToken(), resB.verificationToken());

        BusinessException crossUserEx = assertThrows(BusinessException.class, () -> verificationService.enforceOrAudit(
                new AddressVerificationCommand(
                        "USER_ADDRESS", null, userA, "CREATE",
                        "VN-79", "Thành phố Hồ Chí Minh", "VN-79-26743", "Phường Bến Thành",
                        "123 Đường Lê Lợi", null, "ChIJ-shared-place",
                        new BigDecimal("10.7725100"), new BigDecimal("106.6980200"),
                        null, null, resB.verificationToken(), "Vietnam", null
                )
        ));
        assertEquals(UserErrorCode.USR_ADDRESS_VERIFICATION_TAMPERED, crossUserEx.getErrorCode());

        VerificationResult validB = verificationService.enforceOrAudit(
                new AddressVerificationCommand(
                        "USER_ADDRESS", null, userB, "CREATE",
                        "VN-79", "Thành phố Hồ Chí Minh", "VN-79-26743", "Phường Bến Thành",
                        "123 Đường Lê Lợi", null, "ChIJ-shared-place",
                        new BigDecimal("10.7725100"), new BigDecimal("106.6980200"),
                        null, null, resB.verificationToken(), "Vietnam", null
                )
        );
        assertTrue(validB.isVerified());
    }
}
