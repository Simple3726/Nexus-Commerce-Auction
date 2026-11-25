package com.nexus.user.address;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.nexus.common.exception.BusinessException;
import com.nexus.user.application.dto.GeocodeLocationResponse;
import com.nexus.user.application.dto.ManualAddressVerifyRequest;
import com.nexus.user.application.dto.StoreRegistrationRequest;
import com.nexus.user.application.dto.StoreRegistrationResponse;
import com.nexus.user.application.port.DomainEventPublisher;
import com.nexus.user.application.service.GeocodingServiceImpl;
import com.nexus.user.application.service.StoreRegistrationServiceImpl;
import com.nexus.user.domain.model.address.*;
import com.nexus.user.infrastructure.address.*;
import com.nexus.user.infrastructure.exception.UserErrorCode;
import com.nexus.user.infrastructure.persistence.StoreRegistrationJpaEntity;
import com.nexus.user.infrastructure.persistence.StoreRegistrationJpaRepository;
import com.nexus.user.infrastructure.persistence.UserAddressJpaRepository;
import com.nexus.user.infrastructure.persistence.UserJpaEntity;
import com.nexus.user.infrastructure.persistence.UserJpaRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.data.redis.RedisConnectionFailureException;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.core.ValueOperations;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.ResourceAccessException;
import org.springframework.web.client.RestTemplate;

import java.lang.reflect.Constructor;
import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.not;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.client.ExpectedCount.once;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.*;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

/**
 * Deterministic offline verification suite covering Phase G2 Google Hybrid scenarios:
 * session tokens, manual geocoding, PCT challenges, anti-tampering, centroid/gibberish rejection,
 * reverse-geocode boundary contradiction checks, quotas, Redis resilience, and Store registration PCT flow.
 */
class GoogleHybridVerificationScenariosG2Test {

    private static final String TEST_SECRET = "g2-google-hybrid-hmac-secret-256bits-min-len-001";

    private AddressVerificationProperties properties;
    private VersionedAdministrativeDivisionCatalog catalog;
    private RestTemplate restTemplate;
    private MockRestServiceServer mockServer;
    private GooglePlacesAddressProvider provider;
    private AddressVerificationTokenService tokenService;
    private AddressTokenReplayGuard replayGuard;
    private AddressVerificationServiceImpl verificationService;
    private GeocodingServiceImpl geocodingService;
    private UUID actorId;

    @BeforeEach
    void setUp() throws Exception {
        properties = new AddressVerificationProperties();
        properties.setMode(AddressVerificationMode.ENFORCE);
        properties.setRequireVerificationToken(true);
        properties.setHmacSecret(TEST_SECRET);
        properties.setEvidenceTtlSeconds(1800L);
        properties.setPinConfirmationTtlSeconds(900L);
        properties.setGooglePlacesApiKey("fake-g2-test-key");
        properties.setGooglePlacesBaseUrl("https://places.example.test/v1");
        properties.setGoogleGeocodingBaseUrl("https://maps.example.test/geocode/json");
        properties.setMaxProviderRetries(0);

        catalog = new VersionedAdministrativeDivisionCatalog();
        restTemplate = new RestTemplate();
        mockServer = MockRestServiceServer.createServer(restTemplate);

        Constructor<GooglePlacesAddressProvider> ctor = GooglePlacesAddressProvider.class.getDeclaredConstructor(
                AddressVerificationProperties.class,
                com.nexus.user.domain.port.address.AdministrativeDivisionCatalog.class,
                RestTemplate.class
        );
        ctor.setAccessible(true);
        provider = ctor.newInstance(properties, catalog, restTemplate);

        Clock clock = Clock.fixed(Instant.parse("2026-11-23T12:00:00Z"), ZoneOffset.UTC);
        tokenService = new AddressVerificationTokenService(properties, clock, new ObjectMapper());
        replayGuard = AddressTokenReplayGuard.inMemoryForUnitTest(properties, clock);

        verificationService = new AddressVerificationServiceImpl(
                properties, provider, catalog, new UnavailableSpatialBoundaryChecker(),
                null, tokenService, replayGuard
        );
        geocodingService = new GeocodingServiceImpl(
                provider, catalog, properties, null, tokenService, verificationService
        );
        actorId = UUID.randomUUID();
    }

    @Test
    @DisplayName("Scenario 25: sessionToken lifecycle passed to Places autocomplete & Essentials place-detail omitting primaryType")
    @SuppressWarnings("unchecked")
    void sessionTokenLifecycle_andEssentialsFieldMask_omitsPrimaryType() {
        String sessionToken = "11111111-2222-4333-8444-555555555555";
        StringRedisTemplate redis = mock(StringRedisTemplate.class);
        ValueOperations<String, String> valueOps = mock(ValueOperations.class);
        when(redis.opsForValue()).thenReturn(valueOps);
        when(valueOps.get("addr:sess:" + sessionToken)).thenReturn("1");
        GeocodingServiceImpl cachedGeo = new GeocodingServiceImpl(
                provider, catalog, properties, redis, tokenService, verificationService
        );

        mockServer.expect(once(), requestTo("https://places.example.test/v1/places:autocomplete"))
                .andExpect(method(HttpMethod.POST))
                .andExpect(jsonPath("$.sessionToken").value(sessionToken))
                .andRespond(withSuccess("""
                        {"suggestions":[{"placePrediction":{"placeId":"ChIJ-g2-1","text":{"text":"123 Lê Lợi"}}}]}
                        """, MediaType.APPLICATION_JSON));

        mockServer.expect(once(), requestTo("https://places.example.test/v1/places/ChIJ-g2-1?languageCode=vi&sessionToken=" + sessionToken))
                .andExpect(method(HttpMethod.GET))
                .andExpect(header("X-Goog-FieldMask", not(containsString("primaryType"))))
                .andExpect(header("X-Goog-FieldMask", containsString("viewport")))
                .andRespond(withSuccess("""
                        {
                          "id": "ChIJ-g2-1",
                          "formattedAddress": "123 Đường Lê Lợi, Phường Bến Thành, TP.HCM",
                          "location": { "latitude": 10.77251, "longitude": 106.69802 },
                          "viewport": {
                            "low": { "latitude": 10.7711, "longitude": 106.6966 },
                            "high": { "latitude": 10.7738, "longitude": 106.6993 }
                          },
                          "types": ["street_address"],
                          "addressComponents": [
                            { "longText": "123", "types": ["street_number"] },
                            { "longText": "Đường Lê Lợi", "types": ["route"] },
                            { "longText": "Phường Bến Thành", "types": ["administrative_area_level_3"] },
                            { "longText": "Thành phố Hồ Chí Minh", "types": ["administrative_area_level_1"] }
                          ]
                        }
                        """, MediaType.APPLICATION_JSON));

        var list = cachedGeo.autocomplete("123 Lê Lợi", null, null, "VN-79", "VN-79-26743", sessionToken, null, null, 5);
        assertEquals(1, list.size());

        GeocodeLocationResponse detail = cachedGeo.getPlaceDetail(
                actorId, "USER_ADDRESS", "ChIJ-g2-1", "VN-79", "VN-79-26743", null, sessionToken, null, null
        );
        mockServer.verify();
        assertEquals("VERIFIED", detail.verificationOutcome());
        assertNotNull(detail.verificationToken());
        assertNotNull(detail.viewport());
    }

    @Test
    @DisplayName("Scenarios 2 & 4: Manual geocoding ROOFTOP + ward alias normalization issues VERIFIED + AVT token")
    void manualGeocoding_rooftopWithMergedWardAlias_returnsVerifiedAndAvt() {
        mockServer.expect(once(), requestTo(containsString("maps.example.test/geocode/json")))
                .andExpect(queryParam("components", "country:VN"))
                .andRespond(withSuccess("""
                        {
                          "status": "OK",
                          "results": [{
                            "place_id": "ChIJ-manual-rooftop",
                            "formatted_address": "123 Đường Lê Lợi, Phường Bến Thành, TP. Hồ Chí Minh, Vietnam",
                            "partial_match": false,
                            "geometry": {
                              "location": { "lat": 10.7712, "lng": 106.6951 },
                              "location_type": "ROOFTOP",
                              "viewport": {
                                "southwest": { "lat": 10.7698, "lng": 106.6938 },
                                "northeast": { "lat": 10.7726, "lng": 106.6964 }
                              }
                            },
                            "types": ["street_address"],
                            "address_components": [
                              { "long_name": "123", "types": ["street_number"] },
                              { "long_name": "Đường Lê Lợi", "types": ["route"] },
                              { "long_name": "Ben Thanh", "types": ["administrative_area_level_3"] },
                              { "long_name": "Thành phố Hồ Chí Minh", "types": ["administrative_area_level_1"] },
                              { "long_name": "Vietnam", "types": ["country"] }
                            ]
                          }]
                        }
                        """, MediaType.APPLICATION_JSON));

        GeocodeLocationResponse res = geocodingService.verifyManualAddress(actorId, new ManualAddressVerifyRequest(
                "VN-79", "VN-79-26743", "123 Lê Lợi", null, "USER_ADDRESS"
        ));

        mockServer.verify();
        assertEquals("VERIFIED", res.verificationOutcome());
        assertNotNull(res.verificationToken());
        assertEquals("VN-79-26743", res.wardCode());
    }

    @Test
    @DisplayName("Scenarios 3, 5, 8, 10, 11, 13, 14, 15, 17: Alley / partial / missing ward -> PCT challenge -> pin confirm (PIN_CONFIRMED != VERIFIED) & security rejections")
    void alleyPinConfirmationFlow_andPctSecurityInvariants() {
        // Alley address returns STREET level without house number -> NEEDS_PIN_CONFIRMATION + PCT
        mockServer.expect(once(), requestTo(containsString("maps.example.test/geocode/json")))
                .andRespond(withSuccess("""
                        {
                          "status": "OK",
                          "results": [{
                            "place_id": "ChIJ-alley-street",
                            "formatted_address": "Đường Lê Văn Sỹ, TP. Hồ Chí Minh, Vietnam",
                            "partial_match": true,
                            "geometry": {
                              "location": { "lat": 10.7890, "lng": 106.6780 },
                              "location_type": "GEOMETRIC_CENTER",
                              "viewport": {
                                "southwest": { "lat": 10.7850, "lng": 106.6740 },
                                "northeast": { "lat": 10.7930, "lng": 106.6820 }
                              }
                            },
                            "types": ["route"],
                            "address_components": [
                              { "long_name": "Đường Lê Văn Sỹ", "types": ["route"] },
                              { "long_name": "Thành phố Hồ Chí Minh", "types": ["administrative_area_level_1"] },
                              { "long_name": "Vietnam", "types": ["country"] }
                            ]
                          }]
                        }
                        """, MediaType.APPLICATION_JSON));

        GeocodeLocationResponse challenge = geocodingService.verifyManualAddress(actorId, new ManualAddressVerifyRequest(
                "VN-79", "VN-79-26743", "123/45/6 Hẻm 12 Lê Văn Sỹ", null, "USER_ADDRESS"
        ));
        assertEquals("NEEDS_PIN_CONFIRMATION", challenge.verificationOutcome());
        assertNotNull(challenge.pinConfirmationToken());
        assertNull(challenge.verificationToken());

        // Scenario 17: Editing street text after PCT issuance is rejected as TAMPERED
        BusinessException textEditEx = assertThrows(BusinessException.class, () ->
                verificationService.enforceOrAudit(new AddressVerificationCommand(
                        "USER_ADDRESS", null, actorId, "CREATE",
                        "VN-79", "Thành phố Hồ Chí Minh", "VN-79-26743", "Phường Bến Thành",
                        "999 Đường Khác", null, null,
                        new BigDecimal("10.7891"), new BigDecimal("106.6781"),
                        null, null, null, "Vietnam", challenge.pinConfirmationToken()
                ))
        );
        assertEquals(UserErrorCode.USR_ADDRESS_VERIFICATION_TAMPERED, textEditEx.getErrorCode());

        // Scenario 14: Spoofing VERIFIED or PIN_CONFIRMED without valid token throws TAMPERED
        BusinessException spoofPinEx = assertThrows(BusinessException.class, () ->
                verificationService.enforceOrAudit(new AddressVerificationCommand(
                        "USER_ADDRESS", null, actorId, "CREATE",
                        "VN-79", "Thành phố Hồ Chí Minh", "VN-79-26743", "Phường Bến Thành",
                        "123/45/6 Hẻm 12 Lê Văn Sỹ", null, null,
                        new BigDecimal("10.7891"), new BigDecimal("106.6781"),
                        "PIN_CONFIRMED", null, null, "Vietnam", null
                ))
        );
        assertEquals(UserErrorCode.USR_ADDRESS_VERIFICATION_TAMPERED, spoofPinEx.getErrorCode());

        // Scenario 13: Pin moved 4km away -> OUT_OF_WARD
        BusinessException farPinEx = assertThrows(BusinessException.class, () ->
                verificationService.enforceOrAudit(new AddressVerificationCommand(
                        "USER_ADDRESS", null, actorId, "CREATE",
                        "VN-79", "Thành phố Hồ Chí Minh", "VN-79-26743", "Phường Bến Thành",
                        "123/45/6 Hẻm 12 Lê Văn Sỹ", null, null,
                        new BigDecimal("10.8250"), new BigDecimal("106.6780"),
                        null, null, null, "Vietnam", challenge.pinConfirmationToken()
                ))
        );
        assertEquals(UserErrorCode.USR_ADDRESS_OUT_OF_WARD_BOUNDARY, farPinEx.getErrorCode());

        // Valid pin inside bounds & <=150m -> PIN_CONFIRMED (distinct from VERIFIED!)
        VerificationResult confirmed = verificationService.enforceOrAudit(new AddressVerificationCommand(
                "USER_ADDRESS", null, actorId, "CREATE",
                "VN-79", "Thành phố Hồ Chí Minh", "VN-79-26743", "Phường Bến Thành",
                "123/45/6 Hẻm 12 Lê Văn Sỹ", null, null,
                new BigDecimal("10.7895"), new BigDecimal("106.6784"),
                null, null, null, "Vietnam", challenge.pinConfirmationToken()
        ));
        assertEquals(AddressVerificationStatus.PIN_CONFIRMED, confirmed.status());
        assertFalse(confirmed.isVerified());
        assertTrue(confirmed.isPinConfirmed());
        assertEquals(SpatialVerificationState.NOT_AVAILABLE, confirmed.spatialVerification());

        // Scenario 16 (in-memory guard parity check): Replaying same PCT fails TAMPERED
        BusinessException replayEx = assertThrows(BusinessException.class, () ->
                verificationService.enforceOrAudit(new AddressVerificationCommand(
                        "USER_ADDRESS", null, actorId, "CREATE",
                        "VN-79", "Thành phố Hồ Chí Minh", "VN-79-26743", "Phường Bến Thành",
                        "123/45/6 Hẻm 12 Lê Văn Sỹ", null, null,
                        new BigDecimal("10.7895"), new BigDecimal("106.6784"),
                        null, null, null, "Vietnam", challenge.pinConfirmationToken()
                ))
        );
        assertEquals(UserErrorCode.USR_ADDRESS_VERIFICATION_TAMPERED, replayEx.getErrorCode());

        // Scenario 15: Expired PCT fails TAMPERED past ttl + skew
        Clock expiredClock = Clock.fixed(Instant.parse("2026-11-23T12:20:00Z"), ZoneOffset.UTC);
        AddressVerificationTokenService expiredVerifier = new AddressVerificationTokenService(properties, expiredClock, new ObjectMapper());
        AddressVerificationServiceImpl expiredService = new AddressVerificationServiceImpl(
                properties, provider, catalog, new UnavailableSpatialBoundaryChecker(), null, expiredVerifier, replayGuard
        );
        BusinessException expEx = assertThrows(BusinessException.class, () ->
                expiredService.enforceOrAudit(new AddressVerificationCommand(
                        "USER_ADDRESS", null, actorId, "CREATE",
                        "VN-79", "Thành phố Hồ Chí Minh", "VN-79-26743", "Phường Bến Thành",
                        "123/45/6 Hẻm 12 Lê Văn Sỹ", null, null,
                        new BigDecimal("10.7895"), new BigDecimal("106.6784"),
                        null, null, null, "Vietnam", challenge.pinConfirmationToken()
                ))
        );
        assertEquals(UserErrorCode.USR_ADDRESS_VERIFICATION_TAMPERED, expEx.getErrorCode());
    }

    @Test
    @DisplayName("Scenarios 6, 7, 9, 12, 18, 19: Gibberish, centroids, wrong province/ward, ZERO_RESULTS, 429 & timeout")
    void adversarialAndProviderErrors_failClosedCorrectly() {
        // Scenario 9: Nonsense gibberish rejected before external HTTP call
        BusinessException gibberishEx = assertThrows(BusinessException.class, () ->
                geocodingService.verifyManualAddress(actorId, new ManualAddressVerifyRequest(
                        "VN-79", "VN-79-26743", "asdfghjkl 123", null, "USER_ADDRESS"
                ))
        );
        assertEquals(UserErrorCode.USR_ADDRESS_SUGGESTION_REQUIRED, gibberishEx.getErrorCode());
        mockServer.verify(); // Zero HTTP calls fired
        mockServer.reset();

        // Scenario 12: Administrative centroid without route rejected as LOW_PRECISION
        mockServer.expect(once(), requestTo(containsString("maps.example.test/geocode/json")))
                .andRespond(withSuccess("""
                        {
                          "status": "OK",
                          "results": [{
                            "place_id": "ChIJ-prov-centroid",
                            "formatted_address": "Thành phố Hồ Chí Minh, Vietnam",
                            "geometry": { "location": { "lat": 10.823, "lng": 106.629 }, "location_type": "APPROXIMATE" },
                            "types": ["administrative_area_level_1"],
                            "address_components": [{ "long_name": "Thành phố Hồ Chí Minh", "types": ["administrative_area_level_1"] }]
                          }]
                        }
                        """, MediaType.APPLICATION_JSON));
        BusinessException centroidEx = assertThrows(BusinessException.class, () ->
                geocodingService.verifyManualAddress(actorId, new ManualAddressVerifyRequest(
                        "VN-79", "VN-79-26743", "10 Đường Nguyễn Trãi", null, "USER_ADDRESS"
                ))
        );
        assertEquals(UserErrorCode.USR_ADDRESS_PRECISION_TOO_LOW, centroidEx.getErrorCode());
        mockServer.verify();
        mockServer.reset();

        // Scenario 18: ZERO_RESULTS -> USR_ADDRESS_PLACE_NOT_FOUND
        mockServer.expect(once(), requestTo(containsString("maps.example.test/geocode/json")))
                .andRespond(withSuccess("""
                        {"status":"ZERO_RESULTS","results":[]}
                        """, MediaType.APPLICATION_JSON));
        BusinessException notFoundEx = assertThrows(BusinessException.class, () ->
                geocodingService.verifyManualAddress(actorId, new ManualAddressVerifyRequest(
                        "VN-79", "VN-79-26743", "10 Đường Nguyễn Trãi", null, "USER_ADDRESS"
                ))
        );
        assertEquals(UserErrorCode.USR_ADDRESS_PLACE_NOT_FOUND, notFoundEx.getErrorCode());
        mockServer.verify();
        mockServer.reset();

        // Scenario 19a: OVER_QUERY_LIMIT -> USR_ADDRESS_RATE_LIMITED
        mockServer.expect(once(), requestTo(containsString("maps.example.test/geocode/json")))
                .andRespond(withSuccess("""
                        {"status":"OVER_QUERY_LIMIT","results":[]}
                        """, MediaType.APPLICATION_JSON));
        BusinessException rateEx = assertThrows(BusinessException.class, () ->
                geocodingService.verifyManualAddress(actorId, new ManualAddressVerifyRequest(
                        "VN-79", "VN-79-26743", "10 Đường Nguyễn Trãi", null, "USER_ADDRESS"
                ))
        );
        assertEquals(UserErrorCode.USR_ADDRESS_RATE_LIMITED, rateEx.getErrorCode());
        mockServer.verify();
        mockServer.reset();

        // Scenario 19b: Socket timeout -> USR_ADDRESS_PROVIDER_UNAVAILABLE (never silent VERIFIED)
        mockServer.expect(once(), requestTo(containsString("maps.example.test/geocode/json")))
                .andRespond(req -> {
                    throw new ResourceAccessException("Read timed out");
                });
        BusinessException timeoutEx = assertThrows(BusinessException.class, () ->
                geocodingService.verifyManualAddress(actorId, new ManualAddressVerifyRequest(
                        "VN-79", "VN-79-26743", "10 Đường Nguyễn Trãi", null, "USER_ADDRESS"
                ))
        );
        assertEquals(UserErrorCode.USR_ADDRESS_PROVIDER_UNAVAILABLE, timeoutEx.getErrorCode());
    }

    @Test
    @DisplayName("Scenarios 20 & 24: Redis outage falls back gracefully; STORE_REGISTRATION PCT succeeds and rejects USER_ADDRESS purpose")
    @SuppressWarnings("unchecked")
    void redisFailureResilience_andStoreRegistrationPctPurpose() {
        StringRedisTemplate brokenRedis = mock(StringRedisTemplate.class);
        ValueOperations<String, String> brokenOps = mock(ValueOperations.class);
        when(brokenRedis.opsForValue()).thenReturn(brokenOps);
        when(brokenOps.get(any())).thenThrow(new RedisConnectionFailureException("Redis down"));

        GeocodingServiceImpl resilientGeo = new GeocodingServiceImpl(
                provider, catalog, properties, brokenRedis, tokenService, verificationService
        );

        mockServer.expect(once(), requestTo(containsString("maps.example.test/geocode/json")))
                .andRespond(withSuccess("""
                        {
                          "status": "OK",
                          "results": [{
                            "place_id": "ChIJ-store-alley",
                            "formatted_address": "Đường Điện Biên Phủ, Phường Bến Thành, TP.HCM, Vietnam",
                            "geometry": { "location": { "lat": 10.7790, "lng": 106.6900 }, "location_type": "GEOMETRIC_CENTER" },
                            "types": ["route"],
                            "address_components": [
                              { "long_name": "Đường Điện Biên Phủ", "types": ["route"] },
                              { "long_name": "Phường Bến Thành", "types": ["administrative_area_level_3"] },
                              { "long_name": "Thành phố Hồ Chí Minh", "types": ["administrative_area_level_1"] }
                            ]
                          }]
                        }
                        """, MediaType.APPLICATION_JSON));

        GeocodeLocationResponse challenge = resilientGeo.verifyManualAddress(actorId, new ManualAddressVerifyRequest(
                "VN-79", "VN-79-26743", "Hẻm 200 Điện Biên Phủ", "Kho B", "STORE_REGISTRATION"
        ));
        assertEquals("NEEDS_PIN_CONFIRMATION", challenge.verificationOutcome());

        StoreRegistrationJpaRepository storeRegRepo = mock(StoreRegistrationJpaRepository.class);
        UserJpaRepository userRepo = mock(UserJpaRepository.class);
        UserAddressJpaRepository addrRepo = mock(UserAddressJpaRepository.class);
        DomainEventPublisher eventPublisher = mock(DomainEventPublisher.class);
        when(userRepo.findByIdAndDeletedAtIsNull(actorId)).thenReturn(Optional.of(UserJpaEntity.builder()
                .id(actorId).role("BUYER").email("store@nexus.vn").active(true).build()));
        when(storeRegRepo.existsByUserIdAndStatus(actorId, "PENDING_REVIEW")).thenReturn(false);
        when(storeRegRepo.existsByStoreNameIgnoreCaseAndStatus("Hẻm Warehouse", "APPROVED")).thenReturn(false);
        when(storeRegRepo.save(any(StoreRegistrationJpaEntity.class))).thenAnswer(inv -> {
            StoreRegistrationJpaEntity e = inv.getArgument(0);
            e.setId(UUID.randomUUID());
            return e;
        });

        StoreRegistrationServiceImpl storeService = new StoreRegistrationServiceImpl(
                storeRegRepo, userRepo, addrRepo, eventPublisher, verificationService
        );
        StoreRegistrationResponse submitted = storeService.submitRegistration(actorId, new StoreRegistrationRequest(
                "Hẻm Warehouse", "0901234567", "store@nexus.vn", "INDIVIDUAL",
                "079201009988", "Hẻm 200 Điện Biên Phủ", "Thành phố Hồ Chí Minh", "Phường Bến Thành", "Bio",
                null, null, null, null, null, null,
                "VN-79", "VN-79-26743", "Kho B", null,
                new BigDecimal("10.7791"), new BigDecimal("106.6901"), null, null,
                null, challenge.pinConfirmationToken()
        ));
        assertEquals("PENDING_REVIEW", submitted.status());

        // Cross-purpose rejection: STORE_REGISTRATION PCT cannot be reused for USER_ADDRESS
        BusinessException crossPurposeEx = assertThrows(BusinessException.class, () ->
                verificationService.enforceOrAudit(new AddressVerificationCommand(
                        "USER_ADDRESS", null, actorId, "CREATE",
                        "VN-79", "Thành phố Hồ Chí Minh", "VN-79-26743", "Phường Bến Thành",
                        "Hẻm 200 Điện Biên Phủ", "Kho B", null,
                        new BigDecimal("10.7791"), new BigDecimal("106.6901"),
                        null, null, null, "Vietnam", challenge.pinConfirmationToken()
                ))
        );
        assertEquals(UserErrorCode.USR_ADDRESS_VERIFICATION_TAMPERED, crossPurposeEx.getErrorCode());
    }

    @Test
    @DisplayName("Scenarios 8, 13, 14, 19c, 22 & Task 4: Nonexistent house number, cross-user PCT, reverse-province contradiction, key non-leakage & session abuse")
    @SuppressWarnings("unchecked")
    void acceptanceHardening_securityCostAndProvenanceInvariants() {
        // Scenario 8: Nonexistent house number ("999999999 Lê Lợi") partial_match + RANGE_INTERPOLATED -> NEEDS_PIN_CONFIRMATION, never VERIFIED
        mockServer.expect(once(), requestTo(containsString("maps.example.test/geocode/json")))
                .andRespond(withSuccess("""
                        {
                          "status": "OK",
                          "results": [{
                            "place_id": "ChIJ-nonexistent-house",
                            "formatted_address": "Đường Lê Lợi, Phường Bến Thành, TP.HCM, Vietnam",
                            "partial_match": true,
                            "geometry": {
                              "location": { "lat": 10.7720, "lng": 106.6970 },
                              "location_type": "RANGE_INTERPOLATED",
                              "viewport": {
                                "southwest": { "lat": 10.7680, "lng": 106.6920 },
                                "northeast": { "lat": 10.7760, "lng": 106.7020 }
                              }
                            },
                            "types": ["street_address"],
                            "address_components": [
                              { "long_name": "Đường Lê Lợi", "types": ["route"] },
                              { "long_name": "Phường Bến Thành", "types": ["administrative_area_level_3"] },
                              { "long_name": "Thành phố Hồ Chí Minh", "types": ["administrative_area_level_1"] }
                            ]
                          }]
                        }
                        """, MediaType.APPLICATION_JSON));

        GeocodeLocationResponse nonexistentHouseRes = geocodingService.verifyManualAddress(actorId, new ManualAddressVerifyRequest(
                "VN-79", "VN-79-26743", "999999999 Đường Lê Lợi", null, "USER_ADDRESS"
        ));
        mockServer.verify();
        mockServer.reset();
        assertEquals("NEEDS_PIN_CONFIRMATION", nonexistentHouseRes.verificationOutcome());
        assertNotNull(nonexistentHouseRes.pinConfirmationToken());
        assertNull(nonexistentHouseRes.verificationToken());

        // Cross-user PCT reuse rejected as TAMPERED_VERIFICATION
        UUID attackerId = UUID.randomUUID();
        BusinessException crossUserEx = assertThrows(BusinessException.class, () ->
                verificationService.enforceOrAudit(new AddressVerificationCommand(
                        "USER_ADDRESS", null, attackerId, "CREATE",
                        "VN-79", "Thành phố Hồ Chí Minh", "VN-79-26743", "Phường Bến Thành",
                        "999999999 Đường Lê Lợi", null, null,
                        new BigDecimal("10.7721"), new BigDecimal("106.6971"),
                        null, null, null, "Vietnam", nonexistentHouseRes.pinConfirmationToken()
                ))
        );
        assertEquals(UserErrorCode.USR_ADDRESS_VERIFICATION_TAMPERED, crossUserEx.getErrorCode());

        // Scenario 13: Pin moved >150m inside nominal radius but reverse geocode reveals wrong province (Hanoi VN-01) -> PROVINCE_MISMATCH
        mockServer.expect(once(), requestTo(containsString("maps.example.test/geocode/json")))
                .andRespond(withSuccess("""
                        {
                          "status": "OK",
                          "results": [{
                            "place_id": "ChIJ-rev-hanoi",
                            "formatted_address": "Hà Nội, Vietnam",
                            "geometry": { "location": { "lat": 10.7755, "lng": 106.7000 }, "location_type": "ROOFTOP" },
                            "types": ["street_address"],
                            "address_components": [
                              { "long_name": "Thành phố Hà Nội", "types": ["administrative_area_level_1"] },
                              { "long_name": "Vietnam", "types": ["country"] }
                            ]
                          }]
                        }
                        """, MediaType.APPLICATION_JSON));
        BusinessException revProvEx = assertThrows(BusinessException.class, () ->
                verificationService.enforceOrAudit(new AddressVerificationCommand(
                        "USER_ADDRESS", null, actorId, "CREATE",
                        "VN-79", "Thành phố Hồ Chí Minh", "VN-79-26743", "Phường Bến Thành",
                        "999999999 Đường Lê Lợi", null, null,
                        new BigDecimal("10.7740"), new BigDecimal("106.6980"),
                        null, null, null, "Vietnam", nonexistentHouseRes.pinConfirmationToken()
                ))
        );
        mockServer.verify();
        mockServer.reset();
        assertEquals(UserErrorCode.USR_ADDRESS_PROVINCE_MISMATCH, revProvEx.getErrorCode());

        // Scenario 19c + Task 4 #9: Provider error never exposes secret GOOGLE_PLACES_API_KEY in exception message
        mockServer.expect(once(), requestTo(containsString("maps.example.test/geocode/json")))
                .andRespond(org.springframework.test.web.client.response.MockRestResponseCreators.withStatus(org.springframework.http.HttpStatus.FORBIDDEN)
                        .body("{\"error\":\"key=unit-test-google-key rejected\"}"));
        BusinessException authEx = assertThrows(BusinessException.class, () ->
                geocodingService.verifyManualAddress(actorId, new ManualAddressVerifyRequest(
                        "VN-79", "VN-79-26743", "10 Đường Nguyễn Du", null, "USER_ADDRESS"
                ))
        );
        mockServer.verify();
        mockServer.reset();
        assertEquals(UserErrorCode.USR_ADDRESS_PROVIDER_UNAVAILABLE, authEx.getErrorCode());
        assertFalse(authEx.getMessage().contains("unit-test-google-key"));

        // Task 4 #3: Malformed sessionToken rejected; excessive reuse (>20) of same UUID sessionToken rate-limited
        assertThrows(BusinessException.class, () ->
                geocodingService.autocomplete("123 Lê Lợi", null, null, "VN-79", "VN-79-26743", "not-a-uuid", null, null, 5)
        );
        String abusedUuid = "22222222-2222-4333-8444-555555555555";
        StringRedisTemplate redis = mock(StringRedisTemplate.class);
        ValueOperations<String, String> valueOps = mock(ValueOperations.class);
        when(redis.opsForValue()).thenReturn(valueOps);
        when(valueOps.get("addr:sess:" + abusedUuid)).thenReturn("20");
        GeocodingServiceImpl cappedGeo = new GeocodingServiceImpl(
                provider, catalog, properties, redis, tokenService, verificationService
        );
        BusinessException sessionCapEx = assertThrows(BusinessException.class, () ->
                cappedGeo.autocomplete("123 Lê Lợi", null, null, "VN-79", "VN-79-26743", abusedUuid, null, null, 5)
        );
        assertEquals(UserErrorCode.USR_ADDRESS_RATE_LIMITED, sessionCapEx.getErrorCode());
    }
}
