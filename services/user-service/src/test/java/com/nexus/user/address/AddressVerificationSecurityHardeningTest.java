package com.nexus.user.address;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.nexus.common.exception.BusinessException;
import com.nexus.user.application.dto.GeocodeLocationResponse;
import com.nexus.user.application.dto.StoreRegistrationRequest;
import com.nexus.user.application.dto.SubmitSellerRegistrationRequest;
import com.nexus.user.application.dto.UserAddressRequest;
import com.nexus.user.application.dto.UserAddressResponse;
import com.nexus.user.application.port.TaxLookupPort;
import com.nexus.user.application.port.UserRepository;
import com.nexus.user.application.service.GeocodingServiceImpl;
import com.nexus.user.application.service.SellerRegistrationServiceImpl;
import com.nexus.user.application.service.StoreRegistrationServiceImpl;
import com.nexus.user.application.service.UserAddressServiceImpl;
import com.nexus.user.domain.model.User;
import com.nexus.user.domain.model.address.*;
import com.nexus.user.domain.port.address.AddressSuggestionProvider;
import com.nexus.user.infrastructure.address.*;
import com.nexus.user.infrastructure.exception.UserErrorCode;
import com.nexus.user.infrastructure.persistence.*;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicLong;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

class AddressVerificationSecurityHardeningTest {

    private static final String TEST_SECRET = "test-only-address-hardening-hmac-secret-9876543210";

    private AddressVerificationProperties properties;
    private VersionedAdministrativeDivisionCatalog catalog;
    private AddressVerificationTokenService tokenService;
    private AddressTokenReplayGuard replayGuard;

    @BeforeEach
    void setUp() {
        properties = new AddressVerificationProperties();
        properties.setMode(AddressVerificationMode.ENFORCE);
        properties.setRequireVerificationToken(true);
        properties.setHmacSecret(TEST_SECRET);
        properties.setEvidenceTtlSeconds(600L);
        properties.setAllowedClockSkewSeconds(30L);
        properties.setRequirePolygonBoundary(false);

        catalog = new VersionedAdministrativeDivisionCatalog();
        Clock clock = Clock.fixed(Instant.parse("2026-11-20T01:00:00Z"), ZoneOffset.UTC);
        tokenService = new AddressVerificationTokenService(properties, clock, new ObjectMapper());
        replayGuard = AddressTokenReplayGuard.inMemoryForUnitTest(properties, clock);
    }

    @AfterEach
    void clearSecurityContext() {
        SecurityContextHolder.clearContext();
    }

    @Test
    @DisplayName("Null or blank verifiedStreet NEVER produces VERIFIED status and blocks in ENFORCE")
    void nullOrBlankVerifiedStreet_neverBecomesVerified() {
        AddressSuggestionProvider provider = mockProviderWithDetail(new PlaceDetailResult(
                "null-street-place",
                "Phường Bến Thành, Thành phố Hồ Chí Minh",
                null,
                "VN-79-26743",
                "Phường Bến Thành",
                "VN-79",
                "Thành phố Hồ Chí Minh",
                "Vietnam",
                new BigDecimal("10.7725100"),
                new BigDecimal("106.6980200"),
                AddressPrecision.ROOFTOP,
                "GOOGLE_PLACES",
                true,
                "places/null-street",
                true,
                "PREMISE"
        ));
        AddressVerificationServiceImpl service = new AddressVerificationServiceImpl(
                properties, provider, catalog, new UnavailableSpatialBoundaryChecker(), null, tokenService, replayGuard
        );

        UUID userId = UUID.randomUUID();
        AddressVerificationCommand cmd = new AddressVerificationCommand(
                "USER_ADDRESS", null, userId, "CREATE",
                "VN-79", "Thành phố Hồ Chí Minh",
                "VN-79-26743", "Phường Bến Thành",
                "123 Đường Lê Lợi", null,
                "null-street-place",
                null, null, null, null, null
        );

        BusinessException ex = assertThrows(BusinessException.class, () -> service.enforceOrAudit(cmd));
        assertEquals(UserErrorCode.USR_ADDRESS_PRECISION_TOO_LOW, ex.getErrorCode());

        properties.setMode(AddressVerificationMode.SHADOW);
        VerificationResult shadowResult = service.verify(cmd);
        assertEquals(AddressVerificationStatus.UNVERIFIED, shadowResult.status());
        assertEquals(AddressFailureReason.LOW_PRECISION, shadowResult.failureReason());
    }

    @Test
    @DisplayName("hasStreetNumber=false or UNKNOWN precision NEVER becomes VERIFIED even with a valid signed HMAC token")
    void lowPrecisionOrMissingHouseNumber_rejectedEvenWithValidHmacToken() {
        PlaceDetailResult unknownDetail = new PlaceDetailResult(
                "vietmap-unknown-place",
                "123 Đường Lê Lợi, Phường Bến Thành, Thành phố Hồ Chí Minh",
                "123 Đường Lê Lợi",
                "VN-79-26743",
                "Phường Bến Thành",
                "VN-79",
                "Thành phố Hồ Chí Minh",
                "Vietnam",
                new BigDecimal("10.7725100"),
                new BigDecimal("106.6980200"),
                AddressPrecision.UNKNOWN,
                "VIETMAP",
                true,
                "vietmap_v4:unknown",
                true,
                "PREMISE"
        );
        AddressSuggestionProvider provider = mockProviderWithDetail(unknownDetail);
        GeocodingServiceImpl geocodingService = new GeocodingServiceImpl(
                provider, catalog, properties, null, tokenService
        );
        AddressVerificationServiceImpl verificationService = new AddressVerificationServiceImpl(
                properties, provider, catalog, new UnavailableSpatialBoundaryChecker(), null, tokenService, replayGuard
        );

        UUID userId = UUID.randomUUID();

        // 1. GeocodingService must NOT mint a token for UNKNOWN precision
        GeocodeLocationResponse geocodeResp = geocodingService.getPlaceDetail(
                userId, "USER_ADDRESS", "vietmap-unknown-place", "VN-79", "VN-79-26743", null, null
        );
        assertNull(geocodeResp.verificationToken());

        // 2. Even if an attacker or misconfigured component somehow obtained a valid HMAC token matching the fingerprint,
        // AddressVerificationServiceImpl still rejects UNKNOWN precision as LOW_PRECISION!
        String fp = CanonicalAddressFingerprint.compute(
                "Vietnam", "VN-79", "VN-79-26743", "123 Đường Lê Lợi",
                null, unknownDetail.latitude(), unknownDetail.longitude(),
                unknownDetail.provider(), unknownDetail.placeId()
        );
        String validToken = tokenService.mintToken(
                userId, "USER_ADDRESS", unknownDetail.provider(), unknownDetail.placeId(), fp, catalog.metadata().version()
        ).token();

        AddressVerificationCommand cmd = new AddressVerificationCommand(
                "USER_ADDRESS", null, userId, "CREATE",
                "VN-79", "Thành phố Hồ Chí Minh",
                "VN-79-26743", "Phường Bến Thành",
                "123 Đường Lê Lợi", null,
                "vietmap-unknown-place",
                null, null, null, null, validToken
        );
        BusinessException ex = assertThrows(BusinessException.class, () -> verificationService.enforceOrAudit(cmd));
        assertEquals(UserErrorCode.USR_ADDRESS_PRECISION_TOO_LOW, ex.getErrorCode());

        // Same enforcement for hasStreetNumber=false even when precision is labeled ROOFTOP
        PlaceDetailResult noHouseNumDetail = new PlaceDetailResult(
                "poi-no-number",
                "Đường Lê Lợi, Phường Bến Thành, Thành phố Hồ Chí Minh",
                "Đường Lê Lợi",
                "VN-79-26743",
                "Phường Bến Thành",
                "VN-79",
                "Thành phố Hồ Chí Minh",
                "Vietnam",
                new BigDecimal("10.7725100"),
                new BigDecimal("106.6980200"),
                AddressPrecision.ROOFTOP,
                "GOOGLE_PLACES",
                true,
                "places/poi",
                false,
                "ROUTE"
        );
        AddressSuggestionProvider poiProvider = mockProviderWithDetail(noHouseNumDetail);
        GeocodingServiceImpl poiGeo = new GeocodingServiceImpl(poiProvider, catalog, properties, null, tokenService);
        assertNull(poiGeo.getPlaceDetail(userId, "USER_ADDRESS", "poi-no-number", "VN-79", "VN-79-26743", null, null)
                .verificationToken());

        AddressVerificationServiceImpl poiVerif = new AddressVerificationServiceImpl(
                properties, poiProvider, catalog, new UnavailableSpatialBoundaryChecker(), null, tokenService, replayGuard
        );
        String poiFp = CanonicalAddressFingerprint.compute(
                "Vietnam", "VN-79", "VN-79-26743", "Đường Lê Lợi",
                null, noHouseNumDetail.latitude(), noHouseNumDetail.longitude(),
                noHouseNumDetail.provider(), noHouseNumDetail.placeId()
        );
        String poiToken = tokenService.mintToken(
                userId, "USER_ADDRESS", noHouseNumDetail.provider(), noHouseNumDetail.placeId(), poiFp, catalog.metadata().version()
        ).token();
        AddressVerificationCommand poiCmd = new AddressVerificationCommand(
                "USER_ADDRESS", null, userId, "CREATE",
                "VN-79", "Thành phố Hồ Chí Minh",
                "VN-79-26743", "Phường Bến Thành",
                "Đường Lê Lợi", null,
                "poi-no-number",
                null, null, null, null, poiToken
        );
        BusinessException poiEx = assertThrows(BusinessException.class, () -> poiVerif.enforceOrAudit(poiCmd));
        assertEquals(UserErrorCode.USR_ADDRESS_PRECISION_TOO_LOW, poiEx.getErrorCode());
    }

    @Test
    @DisplayName("Full token lifecycle across GeocodingServiceImpl and UserAddressServiceImpl enforces binding, safe deliveryNotes/addressDetail, failed-validation preservation, and replay protection")
    void fullFlow_tokenLifecycleAndSecurityInvariants() {
        FakeDeterministicAddressSuggestionProvider fakeProvider = new FakeDeterministicAddressSuggestionProvider();
        GeocodingServiceImpl geocodingService = new GeocodingServiceImpl(
                fakeProvider, catalog, properties, null, tokenService
        );
        AddressVerificationServiceImpl verificationService = new AddressVerificationServiceImpl(
                properties, fakeProvider, catalog, new UnavailableSpatialBoundaryChecker(), null, tokenService, replayGuard
        );

        UserAddressJpaRepository addressRepo = mock(UserAddressJpaRepository.class);
        UserRepository userRepo = mock(UserRepository.class);
        UUID userId = UUID.randomUUID();
        UUID otherUserId = UUID.randomUUID();

        when(userRepo.findByIdNotDeleted(any())).thenAnswer(inv -> Optional.of(User.builder()
                .id(inv.getArgument(0))
                .fullName("Buyer Security")
                .email("sec@nexus.vn")
                .phone("0901234567")
                .role("BUYER")
                .active(true)
                .build()));
        when(addressRepo.countByUserId(any())).thenReturn(0L);
        when(addressRepo.save(any())).thenAnswer(inv -> {
            UserAddressJpaEntity e = inv.getArgument(0);
            if (e.getId() == null) e.setId(UUID.randomUUID());
            return e;
        });

        UserAddressServiceImpl userAddressService = new UserAddressServiceImpl(
                addressRepo, userRepo, verificationService
        );

        // Step 1: Mint signed token via backend /place-detail binding target addressDetail
        GeocodeLocationResponse placeDetail = geocodingService.getPlaceDetail(
                userId, "USER_ADDRESS", "fake-hcm-ben-thanh-123", "VN-79", "VN-79-26743", "Tầng 5, Phòng 502", null, null
        );
        assertNotNull(placeDetail.verificationToken());
        assertNotNull(placeDetail.evidenceExpiresAt());
        assertEquals(Boolean.TRUE, placeDetail.hasStreetNumber());

        // Step 2: Cross-user attempt with userId's token fails & does NOT burn user's token
        UserAddressRequest stolenReq = new UserAddressRequest(
                "Home", "Attacker", "0909999999",
                "Thành phố Hồ Chí Minh", "Phường Bến Thành", "123 Đường Lê Lợi",
                null, "Vietnam", null,
                placeDetail.latitude(), placeDetail.longitude(), "fake-hcm-ben-thanh-123", null, true,
                "SHIPPING", "VN-79", "VN-79-26743", "Tầng 5", null, null,
                placeDetail.verificationToken()
        );
        BusinessException crossUserEx = assertThrows(BusinessException.class,
                () -> userAddressService.createAddress(otherUserId, stolenReq));
        assertEquals(UserErrorCode.USR_ADDRESS_VERIFICATION_TAMPERED, crossUserEx.getErrorCode());

        // Step 3: addressDetail smuggling fails & does NOT burn token
        UserAddressRequest smuggleReq = new UserAddressRequest(
                "Home", "Buyer", "0901234567",
                "Thành phố Hồ Chí Minh", "Phường Bến Thành", "123 Đường Lê Lợi",
                null, "Vietnam", null,
                placeDetail.latitude(), placeDetail.longitude(), "fake-hcm-ben-thanh-123", null, true,
                "SHIPPING", "VN-79", "VN-79-26743", "Phòng 102, 456 Đường Nguyễn Trãi", null, null,
                placeDetail.verificationToken()
        );
        BusinessException smuggleEx = assertThrows(BusinessException.class,
                () -> userAddressService.createAddress(userId, smuggleReq));
        assertEquals(UserErrorCode.USR_ADDRESS_VERIFICATION_TAMPERED, smuggleEx.getErrorCode());

        // Step 4: Missing token fails closed under requireVerificationToken=true
        UserAddressRequest missingTokenReq = new UserAddressRequest(
                "Home", "Buyer", "0901234567",
                "Thành phố Hồ Chí Minh", "Phường Bến Thành", "123 Đường Lê Lợi",
                null, "Vietnam", null,
                placeDetail.latitude(), placeDetail.longitude(), "fake-hcm-ben-thanh-123", null, true,
                "SHIPPING", "VN-79", "VN-79-26743", "Tầng 5, Phòng 502", null, null,
                null
        );
        assertEquals(UserErrorCode.USR_ADDRESS_VERIFICATION_TAMPERED,
                assertThrows(BusinessException.class, () -> userAddressService.createAddress(userId, missingTokenReq))
                        .getErrorCode());

        // Step 5: Valid save by legitimate user with safe addressDetail & arbitrary deliveryNotes succeeds!
        UserAddressRequest validReq = new UserAddressRequest(
                "Home", "Buyer", "0901234567",
                "Thành phố Hồ Chí Minh", "Phường Bến Thành", "123 Đường Lê Lợi",
                null, "Vietnam", "Gọi bảo vệ cổng sau 18h",
                placeDetail.latitude(), placeDetail.longitude(), "fake-hcm-ben-thanh-123", null, true,
                "SHIPPING", "VN-79", "VN-79-26743", "Tầng 5, Phòng 502", null, null,
                placeDetail.verificationToken()
        );
        TransactionSynchronizationManager.initSynchronization();
        UserAddressResponse saved;
        try {
            saved = userAddressService.createAddress(userId, validReq);
            for (TransactionSynchronization sync : TransactionSynchronizationManager.getSynchronizations()) {
                sync.afterCompletion(TransactionSynchronization.STATUS_COMMITTED);
            }
        } finally {
            TransactionSynchronizationManager.clearSynchronization();
        }
        assertEquals(AddressVerificationStatus.VERIFIED.name(), saved.verificationStatus());
        assertEquals("Tầng 5, Phòng 502", saved.addressDetail());
        assertEquals("Gọi bảo vệ cổng sau 18h", saved.deliveryNotes());

        // Step 6: Replay of same verificationToken after commit is blocked!
        BusinessException replayEx = assertThrows(BusinessException.class,
                () -> userAddressService.createAddress(userId, validReq));
        assertEquals(UserErrorCode.USR_ADDRESS_VERIFICATION_TAMPERED, replayEx.getErrorCode());

        // Step 7: Update smuggling addressDetail without changing street/placeId triggers re-verification & throws TAMPERED
        UUID existingAddrId = saved.id();
        UserAddressJpaEntity persistedEntity = UserAddressJpaEntity.builder()
                .id(existingAddrId)
                .userId(userId)
                .province("Thành phố Hồ Chí Minh")
                .ward("Phường Bến Thành")
                .streetAddress("123 Đường Lê Lợi")
                .provinceCode("VN-79")
                .wardCode("VN-79-26743")
                .providerPlaceId("fake-hcm-ben-thanh-123")
                .latitude(placeDetail.latitude())
                .longitude(placeDetail.longitude())
                .verificationStatus(AddressVerificationStatus.VERIFIED.name())
                .isDefault(true)
                .build();
        when(addressRepo.findByIdAndUserId(existingAddrId, userId)).thenReturn(Optional.of(persistedEntity));

        UserAddressRequest updateSmuggleReq = new UserAddressRequest(
                "Home", "Buyer", "0901234567",
                "Thành phố Hồ Chí Minh", "Phường Bến Thành", "123 Đường Lê Lợi",
                null, "Vietnam", "Ghi chú giao hàng mới",
                placeDetail.latitude(), placeDetail.longitude(), "fake-hcm-ben-thanh-123", null, true,
                "SHIPPING", "VN-79", "VN-79-26743", "999 Đường Tự Nhập", null, null,
                null
        );
        BusinessException updateSmuggleEx = assertThrows(BusinessException.class,
                () -> userAddressService.updateAddress(userId, existingAddrId, updateSmuggleReq));
        assertEquals(UserErrorCode.USR_ADDRESS_VERIFICATION_TAMPERED, updateSmuggleEx.getErrorCode());
    }

    @Test
    @DisplayName("P1-1: Sub-premise changes (Apartment/Tower/Gate/Warehouse) and non-Vietnam country cannot reuse tokens or preserve VERIFIED")
    void subPremiseChanges_invalidatePriorTokenAndRequireReverificationOnVerifiedUpdate() {
        FakeDeterministicAddressSuggestionProvider fakeProvider = new FakeDeterministicAddressSuggestionProvider();
        GeocodingServiceImpl geocodingService = new GeocodingServiceImpl(
                fakeProvider, catalog, properties, null, tokenService
        );
        AddressVerificationServiceImpl verificationService = new AddressVerificationServiceImpl(
                properties, fakeProvider, catalog, new UnavailableSpatialBoundaryChecker(), null, tokenService, replayGuard
        );

        UserAddressJpaRepository addressRepo = mock(UserAddressJpaRepository.class);
        UserRepository userRepo = mock(UserRepository.class);
        UUID userId = UUID.randomUUID();
        when(userRepo.findByIdNotDeleted(userId)).thenReturn(Optional.of(User.builder()
                .id(userId).fullName("Buyer P1").email("p1@nexus.vn").phone("0901234567").role("BUYER").active(true).build()));
        when(addressRepo.save(any())).thenAnswer(inv -> inv.getArgument(0));
        UserAddressServiceImpl userAddressService = new UserAddressServiceImpl(addressRepo, userRepo, verificationService);

        // Token minted for Apartment 201 CANNOT be reused for Apartment 902, Tower B, Gate 3, or Warehouse B
        GeocodeLocationResponse apt201Detail = geocodingService.getPlaceDetail(
                userId, "USER_ADDRESS", "fake-hcm-ben-thanh-123", "VN-79", "VN-79-26743", "Apartment 201", null, null
        );
        for (String changedUnit : List.of("Apartment 902", "Tower B", "Gate 3", "Warehouse B")) {
            UserAddressRequest alteredReq = new UserAddressRequest(
                    "Home", "Buyer P1", "0901234567",
                    "Thành phố Hồ Chí Minh", "Phường Bến Thành", "123 Đường Lê Lợi",
                    null, "Vietnam", null,
                    apt201Detail.latitude(), apt201Detail.longitude(), "fake-hcm-ben-thanh-123", null, true,
                    "SHIPPING", "VN-79", "VN-79-26743", changedUnit, null, null,
                    apt201Detail.verificationToken()
            );
            assertEquals(UserErrorCode.USR_ADDRESS_VERIFICATION_TAMPERED,
                    assertThrows(BusinessException.class, () -> userAddressService.createAddress(userId, alteredReq))
                            .getErrorCode());
        }

        // Updating a VERIFIED address with purely SAFE_FORMATTING ('apartment   201') preserves VERIFIED without new token,
        // while changing Apartment 201 -> Apartment 902 triggers re-verification and rejects missing token in ENFORCE!
        UUID addrId = UUID.randomUUID();
        UserAddressJpaEntity verifiedEntity = UserAddressJpaEntity.builder()
                .id(addrId).userId(userId)
                .label("Home").recipientName("Buyer P1").phoneNumber("0901234567")
                .province("Thành phố Hồ Chí Minh").ward("Phường Bến Thành").streetAddress("123 Đường Lê Lợi")
                .addressDetail("Apartment 201").country("Vietnam")
                .provinceCode("VN-79").wardCode("VN-79-26743")
                .providerPlaceId("fake-hcm-ben-thanh-123")
                .latitude(apt201Detail.latitude()).longitude(apt201Detail.longitude())
                .verificationStatus(AddressVerificationStatus.VERIFIED.name())
                .isDefault(true).build();
        when(addressRepo.findByIdAndUserId(addrId, userId)).thenReturn(Optional.of(verifiedEntity));

        UserAddressRequest safeFormattingUpdate = new UserAddressRequest(
                "Home", "Buyer P1", "0901234567",
                "Thành phố Hồ Chí Minh", "Phường Bến Thành", "123 Đường Lê Lợi",
                null, "Việt Nam", "Call when arrived",
                apt201Detail.latitude(), apt201Detail.longitude(), "fake-hcm-ben-thanh-123", null, true,
                "SHIPPING", "VN-79", "VN-79-26743", "  apartment   201 ", null, null,
                null
        );
        UserAddressResponse preserved = userAddressService.updateAddress(userId, addrId, safeFormattingUpdate);
        assertEquals(AddressVerificationStatus.VERIFIED.name(), preserved.verificationStatus());

        for (String mutatedUnit : List.of("Apartment 902", "Tower B", "Gate 3", "Warehouse B")) {
            UserAddressRequest criticalUpdate = new UserAddressRequest(
                    "Home", "Buyer P1", "0901234567",
                    "Thành phố Hồ Chí Minh", "Phường Bến Thành", "123 Đường Lê Lợi",
                    null, "Vietnam", null,
                    apt201Detail.latitude(), apt201Detail.longitude(), "fake-hcm-ben-thanh-123", null, true,
                    "SHIPPING", "VN-79", "VN-79-26743", mutatedUnit, null, null,
                    null
            );
            assertEquals(UserErrorCode.USR_ADDRESS_VERIFICATION_TAMPERED,
                    assertThrows(BusinessException.class, () -> userAddressService.updateAddress(userId, addrId, criticalUpdate))
                            .getErrorCode());
        }

        // Non-Vietnam country is rejected cleanly rather than verified
        AddressVerificationCommand foreignCmd = new AddressVerificationCommand(
                "USER_ADDRESS", null, userId, "CREATE",
                "VN-79", "Thành phố Hồ Chí Minh",
                "VN-79-26743", "Phường Bến Thành",
                "123 Đường Lê Lợi", "Apartment 201",
                "fake-hcm-ben-thanh-123",
                null, null, null, null, null, "Singapore"
        );
        assertEquals(UserErrorCode.USR_ADDRESS_PROVINCE_MISMATCH,
                assertThrows(BusinessException.class, () -> verificationService.enforceOrAudit(foreignCmd))
                        .getErrorCode());
    }

    @Test
    @DisplayName("P1-4: Client hints cannot synthesize missing provider divisions, and caller actionType='ADMIN_APPROVE' cannot bypass token check")
    void clientHintsCannotFabricateEvidence_andAdminBypassCannotBeTriggeredByCallerString() {
        PlaceDetailResult missingWardDetail = new PlaceDetailResult(
                "no-ward-place",
                "123 Đường Lê Lợi, Thành phố Hồ Chí Minh",
                "123 Đường Lê Lợi",
                null,
                null,
                "VN-79",
                "Thành phố Hồ Chí Minh",
                "Vietnam",
                new BigDecimal("10.7725100"),
                new BigDecimal("106.6980200"),
                AddressPrecision.ROOFTOP,
                "GOOGLE_PLACES",
                true,
                "places/no-ward",
                true,
                "PREMISE"
        );
        AddressSuggestionProvider provider = mockProviderWithDetail(missingWardDetail);
        GeocodingServiceImpl geocodingService = new GeocodingServiceImpl(provider, catalog, properties, null, tokenService);

        UUID userId = UUID.randomUUID();
        // Passing ?wardCode=VN-79-26743 hint must NOT mint a token when provider ward is blank
        GeocodeLocationResponse noWardResp = geocodingService.getPlaceDetail(
                userId, "USER_ADDRESS", "no-ward-place", "VN-79", "VN-79-26743", null, null, null
        );
        assertNull(noWardResp.verificationToken());

        // Conflicting province hint also suppresses token minting on valid place
        FakeDeterministicAddressSuggestionProvider fakeProvider = new FakeDeterministicAddressSuggestionProvider();
        GeocodingServiceImpl fakeGeo = new GeocodingServiceImpl(fakeProvider, catalog, properties, null, tokenService);
        GeocodeLocationResponse conflictingHintResp = fakeGeo.getPlaceDetail(
                userId, "USER_ADDRESS", "fake-hcm-ben-thanh-123", "VN-01", null, null, null, null
        );
        assertNull(conflictingHintResp.verificationToken());

        // Caller passing actionType="ADMIN_APPROVE" to public enforceOrAudit CANNOT bypass token requirement
        AddressVerificationServiceImpl verificationService = new AddressVerificationServiceImpl(
                properties, fakeProvider, catalog, new UnavailableSpatialBoundaryChecker(), null, tokenService, replayGuard
        );
        AddressVerificationCommand spoofedActionCmd = new AddressVerificationCommand(
                "STORE_REGISTRATION", UUID.randomUUID(), userId, "ADMIN_APPROVE",
                "VN-79", "Thành phố Hồ Chí Minh", "VN-79-26743", "Phường Bến Thành",
                "123 Đường Lê Lợi", "Warehouse A", "fake-hcm-ben-thanh-123",
                null, null, null, null, null, "Vietnam"
        );
        assertEquals(UserErrorCode.USR_ADDRESS_VERIFICATION_TAMPERED,
                assertThrows(BusinessException.class, () -> verificationService.enforceOrAudit(spoofedActionCmd))
                        .getErrorCode());

        // Direct call to typed admin method under ROLE_BUYER security context is blocked with USR_PERMISSION_FORBIDDEN
        SecurityContextHolder.getContext().setAuthentication(
                new UsernamePasswordAuthenticationToken("buyer", "pw", List.of(new SimpleGrantedAuthority("ROLE_BUYER")))
        );
        assertEquals(UserErrorCode.USR_PERMISSION_FORBIDDEN,
                assertThrows(BusinessException.class, () -> verificationService.enforceOrAuditAdminReverification(spoofedActionCmd))
                        .getErrorCode());

        // Under ROLE_ADMIN security context, explicit typed admin re-verification succeeds cleanly
        SecurityContextHolder.getContext().setAuthentication(
                new UsernamePasswordAuthenticationToken("admin", "pw", List.of(new SimpleGrantedAuthority("ROLE_ADMIN")))
        );
        VerificationResult adminResult = verificationService.enforceOrAuditAdminReverification(spoofedActionCmd);
        assertEquals(AddressVerificationStatus.VERIFIED, adminResult.status());
    }

    @Test
    @DisplayName("StoreRegistration and SellerRegistration enforce purpose-bound tokens and downgrade expired tokens safely in SHADOW")
    void storeAndSellerRegistrations_enforcePurposeBindingAndShadowExpiredFallback() {
        FakeDeterministicAddressSuggestionProvider fakeProvider = new FakeDeterministicAddressSuggestionProvider();
        AtomicLong timeOffset = new AtomicLong(0);
        Instant baseTime = Instant.parse("2026-11-20T01:00:00Z");
        Clock mutableClock = new Clock() {
            @Override public ZoneOffset getZone() { return ZoneOffset.UTC; }
            @Override public Clock withZone(java.time.ZoneId zone) { return this; }
            @Override public Instant instant() { return baseTime.plusSeconds(timeOffset.get()); }
        };
        AddressVerificationTokenService timedTokenSvc = new AddressVerificationTokenService(properties, mutableClock, new ObjectMapper());
        AddressTokenReplayGuard timedReplay = AddressTokenReplayGuard.inMemoryForUnitTest(properties, timedClockOrNull(mutableClock));
        GeocodingServiceImpl geo = new GeocodingServiceImpl(fakeProvider, catalog, properties, null, timedTokenSvc);
        AddressVerificationServiceImpl verif = new AddressVerificationServiceImpl(
                properties, fakeProvider, catalog, new UnavailableSpatialBoundaryChecker(), null, timedTokenSvc, timedReplay
        );

        UUID userId = UUID.randomUUID();
        UserJpaRepository userJpaRepo = mock(UserJpaRepository.class);
        when(userJpaRepo.findByIdAndDeletedAtIsNull(userId)).thenReturn(Optional.of(
                UserJpaEntity.builder().id(userId).fullName("Merchant").email("m@nexus.vn").phone("0901234567").role("BUYER").active(true).build()));
        StoreRegistrationJpaRepository storeRegRepo = mock(StoreRegistrationJpaRepository.class);
        when(storeRegRepo.existsByUserIdAndStatus(userId, "PENDING_REVIEW")).thenReturn(false);
        when(storeRegRepo.existsByStoreNameIgnoreCaseAndStatus(any(), any())).thenReturn(false);
        when(storeRegRepo.save(any())).thenAnswer(inv -> {
            StoreRegistrationJpaEntity e = inv.getArgument(0);
            if (e.getId() == null) e.setId(UUID.randomUUID());
            return e;
        });
        StoreRegistrationServiceImpl storeService = new StoreRegistrationServiceImpl(
                storeRegRepo, userJpaRepo, mock(UserAddressJpaRepository.class), null, verif
        );

        // Wrong purpose USER_ADDRESS rejected by StoreRegistrationServiceImpl
        String wrongPurposeToken = geo.getPlaceDetail(
                userId, "USER_ADDRESS", "fake-hcm-ben-thanh-123", "VN-79", "VN-79-26743", "Warehouse A", null, null
        ).verificationToken();
        StoreRegistrationRequest wrongStoreReq = new StoreRegistrationRequest(
                "Merchant Hub", "0901234567", "m@nexus.vn", "INDIVIDUAL", "079201001122",
                "123 Đường Lê Lợi", "Thành phố Hồ Chí Minh", "Phường Bến Thành", "Bio",
                null, null, null, null, null, null,
                "VN-79", "VN-79-26743", "Warehouse A", "fake-hcm-ben-thanh-123", null, null, null, null, wrongPurposeToken
        );
        assertEquals(UserErrorCode.USR_ADDRESS_VERIFICATION_TAMPERED,
                assertThrows(BusinessException.class, () -> storeService.submitRegistration(userId, wrongStoreReq))
                        .getErrorCode());

        // Correct STORE_REGISTRATION token succeeds
        String storeToken = geo.getPlaceDetail(
                userId, "STORE_REGISTRATION", "fake-hcm-ben-thanh-123", "VN-79", "VN-79-26743", "Warehouse A", null, null
        ).verificationToken();
        StoreRegistrationRequest validStoreReq = new StoreRegistrationRequest(
                "Merchant Hub", "0901234567", "m@nexus.vn", "INDIVIDUAL", "079201001122",
                "123 Đường Lê Lợi", "Thành phố Hồ Chí Minh", "Phường Bến Thành", "Bio",
                null, null, null, null, null, null,
                "VN-79", "VN-79-26743", "Warehouse A", "fake-hcm-ben-thanh-123", null, null, null, null, storeToken
        );
        assertEquals("PENDING_REVIEW", storeService.submitRegistration(userId, validStoreReq).status());

        // SellerRegistrationServiceImpl enforces SELLER_REGISTRATION token & allows expired token cleanly in SHADOW
        SellerRegistrationJpaRepository sellerRegRepo = mock(SellerRegistrationJpaRepository.class);
        UserRepository userDomainRepo = mock(UserRepository.class);
        StoreJpaRepository storeRepo = mock(StoreJpaRepository.class);
        TaxLookupPort taxPort = mock(TaxLookupPort.class);
        when(userDomainRepo.findById(userId)).thenReturn(Optional.of(
                User.builder().id(userId).fullName("Merchant").email("m@nexus.vn").phone("0901234567").role("BUYER").active(true).build()));
        when(sellerRegRepo.existsByUserIdAndStatusIn(any(), any())).thenReturn(false);
        when(storeRepo.existsBySlug(any())).thenReturn(false);
        when(taxPort.verifyTaxCode(any())).thenReturn(new com.nexus.user.application.dto.TaxVerificationResult(
                "0123456789", "Merchant Co", null, "123 Le Loi", true, "OK"));
        when(sellerRegRepo.save(any())).thenAnswer(inv -> {
            SellerRegistrationJpaEntity r = inv.getArgument(0);
            if (r.getId() == null) r.setId(UUID.randomUUID());
            return r;
        });

        SellerRegistrationServiceImpl sellerService = new SellerRegistrationServiceImpl(
                sellerRegRepo, storeRepo, userDomainRepo, taxPort, mock(com.nexus.user.application.port.DomainEventPublisher.class), verif
        );
        String sellerToken = geo.getPlaceDetail(
                userId, "SELLER_REGISTRATION", "fake-hcm-ben-thanh-123", "VN-79", "VN-79-26743", "Kho 1", null, null
        ).verificationToken();
        SubmitSellerRegistrationRequest validSellerReq = new SubmitSellerRegistrationRequest(
                "Seller One", "seller-one", "Bio", null, null, "m@nexus.vn", "0901234567",
                "123 Đường Lê Lợi", "Thành phố Hồ Chí Minh", null, "Phường Bến Thành",
                "Merchant", "079201001122", LocalDate.of(2020, 1, 1), "Cục CS",
                "https://cdn.nexus.com/kyc/front.jpg", "https://cdn.nexus.com/kyc/back.jpg", "https://cdn.nexus.com/kyc/portrait.jpg", "INDIVIDUAL", "0123456789", "Merchant", "123 Le Loi", null,
                "VCB", "0123456789", "MERCHANT", true,
                "VN-79", "VN-79-26743", "Kho 1", "fake-hcm-ben-thanh-123", null, null, null, null, sellerToken
        );
        assertEquals("PENDING_APPROVAL", sellerService.submitRegistration(userId, validSellerReq).status());

        // Expired token in SHADOW mode does not block long KYB registration submission
        String expShadowToken = geo.getPlaceDetail(
                userId, "SELLER_REGISTRATION", "fake-hcm-ben-thanh-123", "VN-79", "VN-79-26743", "Kho 1", null, null
        ).verificationToken();
        timeOffset.set(700L);
        properties.setMode(AddressVerificationMode.SHADOW);
        SubmitSellerRegistrationRequest shadowExpiredReq = new SubmitSellerRegistrationRequest(
                "Seller Two", "seller-two", "Bio", null, null, "m@nexus.vn", "0901234567",
                "123 Đường Lê Lợi", "Thành phố Hồ Chí Minh", null, "Phường Bến Thành",
                "Merchant", "079201001122", LocalDate.of(2020, 1, 1), "Cục CS",
                "https://cdn.nexus.com/kyc/front.jpg", "https://cdn.nexus.com/kyc/back.jpg", "https://cdn.nexus.com/kyc/portrait.jpg", "INDIVIDUAL", "0123456789", "Merchant", "123 Le Loi", null,
                "VCB", "0123456789", "MERCHANT", true,
                "VN-79", "VN-79-26743", "Kho 1", "fake-hcm-ben-thanh-123", null, null, null, null, expShadowToken
        );
        var shadowResp = sellerService.submitRegistration(userId, shadowExpiredReq);
        assertEquals("PENDING_APPROVAL", shadowResp.status());
        assertEquals(AddressVerificationStatus.UNVERIFIED.name(), shadowResp.addressVerificationStatus());
    }

    private static Clock timedClockOrNull(Clock clock) {
        return clock;
    }

    private static AddressSuggestionProvider mockProviderWithDetail(PlaceDetailResult detail) {
        AddressSuggestionProvider provider = mock(AddressSuggestionProvider.class);
        when(provider.providerName()).thenReturn(detail.provider());
        when(provider.isAvailable()).thenReturn(true);
        when(provider.isAuthoritative()).thenReturn(detail.authoritative());
        when(provider.getPlaceDetail(org.mockito.ArgumentMatchers.eq(detail.placeId()), any(), any()))
                .thenReturn(Optional.of(detail));
        return provider;
    }
}
