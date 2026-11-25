package com.nexus.user.address;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.nexus.common.exception.BusinessException;
import com.nexus.user.application.dto.AdminCreateUserRequest;
import com.nexus.user.application.dto.AdminUpdateUserRequest;
import com.nexus.user.application.dto.IdResponse;
import com.nexus.user.application.dto.UserAddressRequest;
import com.nexus.user.application.dto.UserAddressResponse;
import com.nexus.user.application.port.DomainEventPublisher;
import com.nexus.user.application.port.UserRepository;
import com.nexus.user.application.service.UserAddressServiceImpl;
import com.nexus.user.application.service.UserServiceImpl;
import com.nexus.user.domain.model.User;
import com.nexus.user.domain.model.address.AddressVerificationMode;
import com.nexus.user.domain.model.address.AddressVerificationStatus;
import com.nexus.user.domain.model.address.CanonicalAddressFingerprint;
import com.nexus.user.infrastructure.address.*;
import com.nexus.user.infrastructure.exception.UserErrorCode;
import com.nexus.user.infrastructure.persistence.*;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.util.ReflectionTestUtils;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class AddressWritePathProtectionB4Test {

    private static final String TEST_SECRET = "nexus-b4-address-protection-secret-key-256-bits-min";

    @Mock private UserAddressJpaRepository addressRepository;
    @Mock private UserRepository userRepository;
    @Mock private AddressVerificationAuditLogJpaRepository auditLogRepository;
    @Mock private DomainEventPublisher eventPublisher;
    @Mock private PasswordEncoder passwordEncoder;
    @Mock private StoreJpaRepository storeRepository;
    @Mock private com.nexus.user.application.port.UserReviewRepository reviewRepository;

    private AddressVerificationProperties properties;
    private FakeDeterministicAddressSuggestionProvider fakeProvider;
    private VersionedAdministrativeDivisionCatalog catalog;
    private AddressVerificationTokenService tokenService;
    private AddressTokenReplayGuard replayGuard;
    private AddressVerificationServiceImpl verificationService;
    private UserAddressServiceImpl userAddressService;
    private UserServiceImpl userService;

    private UUID userId;
    private UUID adminId;
    private User buyerUser;

    @BeforeEach
    void setUp() {
        properties = new AddressVerificationProperties();
        properties.setMode(AddressVerificationMode.ENFORCE);
        properties.setRequireVerificationToken(true);
        properties.setHmacSecret(TEST_SECRET);
        properties.setEvidenceTtlSeconds(600L);
        properties.setAllowedClockSkewSeconds(30L);
        properties.setRequirePolygonBoundary(false);

        fakeProvider = new FakeDeterministicAddressSuggestionProvider();
        catalog = new VersionedAdministrativeDivisionCatalog();
        Clock clock = Clock.fixed(Instant.parse("2026-11-20T01:00:00Z"), ZoneOffset.UTC);
        tokenService = new AddressVerificationTokenService(properties, clock, new ObjectMapper());
        replayGuard = AddressTokenReplayGuard.inMemoryForUnitTest(properties, clock);

        verificationService = new AddressVerificationServiceImpl(
                properties, fakeProvider, catalog, new UnavailableSpatialBoundaryChecker(),
                auditLogRepository, tokenService, replayGuard
        );

        userAddressService = new UserAddressServiceImpl(addressRepository, userRepository, verificationService);
        userService = new UserServiceImpl(userRepository, eventPublisher, passwordEncoder, storeRepository, reviewRepository);
        ReflectionTestUtils.setField(userService, "addressVerificationService", verificationService);

        userId = UUID.randomUUID();
        adminId = UUID.randomUUID();
        buyerUser = User.builder()
                .id(userId)
                .fullName("Buyer One")
                .email("buyer1@nexus.vn")
                .phone("0901234567")
                .role("BUYER")
                .status("ACTIVE")
                .active(true)
                .build();
    }

    private String mintTokenForActor(UUID actorId, String placeId, String street, String provinceCode, String wardCode,
                                     String addressDetail, double lat, double lng) {
        String fingerprint = CanonicalAddressFingerprint.compute(
                "Vietnam",
                provinceCode,
                wardCode,
                street,
                addressDetail,
                BigDecimal.valueOf(lat),
                BigDecimal.valueOf(lng),
                fakeProvider.providerName(),
                placeId
        );
        return tokenService.mintToken(
                actorId,
                AddressVerificationTokenService.PURPOSE_USER_ADDRESS,
                fakeProvider.providerName(),
                placeId,
                fingerprint,
                catalog.metadata().version()
        ).token();
    }

    private String mintUserAddressToken(String placeId, String street, String provinceCode, String wardCode,
                                        String addressDetail, double lat, double lng) {
        return mintTokenForActor(userId, placeId, street, provinceCode, wardCode, addressDetail, lat, lng);
    }

    @Test
    @DisplayName("P1-1: Client-supplied fullAddress is ignored on CREATE and UPDATE (spatial & metadata-only) and never syncs spoofed text to users.address")
    void clientSuppliedFullAddress_isIgnoredEverywhereAndServerRecomputes() {
        when(userRepository.findByIdNotDeleted(userId)).thenReturn(Optional.of(buyerUser));
        when(addressRepository.countByUserId(userId)).thenReturn(0L);
        when(addressRepository.save(any())).thenAnswer(inv -> {
            UserAddressJpaEntity e = inv.getArgument(0);
            if (e.getId() == null) e.setId(UUID.randomUUID());
            return e;
        });

        String token = mintUserAddressToken(
                "fake-hcm-ben-thanh-123", "123 Đường Lê Lợi",
                "VN-79", "VN-79-26743", "Tầng 2", 10.77251, 106.69802
        );

        // 1. Spoofed fullAddress on CREATE is completely ignored
        UserAddressRequest createSpoof = new UserAddressRequest(
                "Home", "Buyer One", "0901234567",
                "Thành phố Hồ Chí Minh", "Phường Bến Thành", "123 Đường Lê Lợi",
                "99 Fake Street, Hà Nội", "Vietnam", "Gọi trước 5p",
                null, null, "fake-hcm-ben-thanh-123", "VIETMAP", true,
                "SHIPPING", "VN-79", "VN-79-26743", "Tầng 2", null, null, token
        );

        UserAddressResponse created = userAddressService.createAddress(userId, createSpoof);
        assertEquals(AddressVerificationStatus.VERIFIED.name(), created.verificationStatus());
        assertEquals("Tầng 2, 123 Đường Lê Lợi, Phường Bến Thành, Thành phố Hồ Chí Minh", created.fullAddress());
        assertEquals("Tầng 2, 123 Đường Lê Lợi, Phường Bến Thành, Thành phố Hồ Chí Minh", buyerUser.getAddress());

        // 2. Metadata-only UPDATE (safe formatting / deliveryNotes / label + spoofed fullAddress) keeps VERIFIED and ignores spoofed fullAddress
        UserAddressJpaEntity stored = UserAddressJpaEntity.builder()
                .id(created.id())
                .userId(userId)
                .addressType("SHIPPING")
                .label("Home")
                .recipientName("Buyer One")
                .phoneNumber("0901234567")
                .province("Thành phố Hồ Chí Minh")
                .ward("Phường Bến Thành")
                .provinceCode("VN-79")
                .wardCode("VN-79-26743")
                .streetAddress("123 Đường Lê Lợi")
                .verifiedStreetAddress("123 Đường Lê Lợi")
                .addressDetail("Tầng 2")
                .fullAddress(created.fullAddress())
                .country("Vietnam")
                .latitude(BigDecimal.valueOf(10.7725100))
                .longitude(BigDecimal.valueOf(106.6980200))
                .providerPlaceId("fake-hcm-ben-thanh-123")
                .verificationStatus(AddressVerificationStatus.VERIFIED.name())
                .spatialVerificationStatus("NOT_AVAILABLE")
                .verifiedAt(created.verifiedAt())
                .isDefault(true)
                .build();
        when(addressRepository.findByIdAndUserId(created.id(), userId)).thenReturn(Optional.of(stored));

        UserAddressRequest metaSpoof = new UserAddressRequest(
                "Văn phòng chính", "Buyer Renamed", "0909888777",
                "Thành phố Hồ Chí Minh", "Phường Bến Thành", "123 Đường Lê Lợi",
                "888 Spoofed Road, Hải Phòng", "Vietnam", "Gửi lễ tân",
                null, null, "fake-hcm-ben-thanh-123", "VIETMAP", true,
                "SHIPPING", "VN-79", "VN-79-26743", "tầng 2", null, null, null
        );
        UserAddressResponse updatedMeta = userAddressService.updateAddress(userId, created.id(), metaSpoof);
        assertEquals(AddressVerificationStatus.VERIFIED.name(), updatedMeta.verificationStatus());
        assertEquals(created.verifiedAt(), updatedMeta.verifiedAt());
        assertEquals("Văn phòng chính", updatedMeta.label());
        assertEquals("Gửi lễ tân", updatedMeta.deliveryNotes());
        assertEquals("tầng 2, 123 Đường Lê Lợi, Phường Bến Thành, Thành phố Hồ Chí Minh", updatedMeta.fullAddress());
        assertEquals("tầng 2, 123 Đường Lê Lợi, Phường Bến Thành, Thành phố Hồ Chí Minh", buyerUser.getAddress());
    }

    @Test
    @DisplayName("P1-1 Spoofing: conflicting provinceCode/wardCode, wrong street, mutated tower detail, forged VERIFIED/coords, wrong actor HMAC are blocked")
    void directApiSpoofing_allVectorsBlockedInEnforce_andNoFalseEvidenceInShadow() {
        when(userRepository.findByIdNotDeleted(userId)).thenReturn(Optional.of(buyerUser));
        when(addressRepository.countByUserId(userId)).thenReturn(0L);
        when(addressRepository.save(any())).thenAnswer(inv -> {
            UserAddressJpaEntity e = inv.getArgument(0);
            if (e.getId() == null) e.setId(UUID.randomUUID());
            return e;
        });

        String validTok = mintUserAddressToken(
                "fake-hcm-ben-thanh-123", "123 Đường Lê Lợi",
                "VN-79", "VN-79-26743", "Tòa A", 10.77251, 106.69802
        );

        // 1. Conflicting provinceCode ("VN-01") vs province ("Thành phố Hồ Chí Minh") -> PROVINCE_MISMATCH
        UserAddressRequest conflictingProvCode = new UserAddressRequest(
                "Home", "Buyer One", "0901234567",
                "Thành phố Hồ Chí Minh", "Phường Bến Thành", "123 Đường Lê Lợi",
                null, "Vietnam", null, null, null, "fake-hcm-ben-thanh-123", "VIETMAP", false,
                "SHIPPING", "VN-01", "VN-79-26743", null, null, null, validTok
        );
        assertEquals(UserErrorCode.USR_ADDRESS_PROVINCE_MISMATCH,
                assertThrows(BusinessException.class, () -> userAddressService.createAddress(userId, conflictingProvCode)).getErrorCode());

        // 2. Ward from another province ("VN-01-00082") under VN-79 -> OUT_OF_WARD_BOUNDARY
        UserAddressRequest foreignWardCode = new UserAddressRequest(
                "Home", "Buyer One", "0901234567",
                "Thành phố Hồ Chí Minh", "Phường Cửa Nam", "123 Đường Lê Lợi",
                null, "Vietnam", null, null, null, "fake-hcm-ben-thanh-123", "VIETMAP", false,
                "SHIPPING", "VN-79", "VN-01-00082", null, null, null, validTok
        );
        assertEquals(UserErrorCode.USR_ADDRESS_OUT_OF_WARD_BOUNDARY,
                assertThrows(BusinessException.class, () -> userAddressService.createAddress(userId, foreignWardCode)).getErrorCode());

        // 3. Rewritten street different from placeId -> SUGGESTION_REQUIRED
        UserAddressRequest rewrittenStreet = new UserAddressRequest(
                "Home", "Buyer One", "0901234567",
                "Thành phố Hồ Chí Minh", "Phường Bến Thành", "999 Đường Khác",
                null, "Vietnam", null, null, null, "fake-hcm-ben-thanh-123", "VIETMAP", false,
                "SHIPPING", "VN-79", "VN-79-26743", "Tòa A", null, null, validTok
        );
        assertEquals(UserErrorCode.USR_ADDRESS_SUGGESTION_REQUIRED,
                assertThrows(BusinessException.class, () -> userAddressService.createAddress(userId, rewrittenStreet)).getErrorCode());

        // 4. Mutated building/tower addressDetail against Tòa A token -> TAMPERED
        UserAddressRequest mutatedDetail = new UserAddressRequest(
                "Home", "Buyer One", "0901234567",
                "Thành phố Hồ Chí Minh", "Phường Bến Thành", "123 Đường Lê Lợi",
                null, "Vietnam", null, null, null, "fake-hcm-ben-thanh-123", "VIETMAP", false,
                "SHIPPING", "VN-79", "VN-79-26743", "Tòa Z", null, null, validTok
        );
        assertEquals(UserErrorCode.USR_ADDRESS_VERIFICATION_TAMPERED,
                assertThrows(BusinessException.class, () -> userAddressService.createAddress(userId, mutatedDetail)).getErrorCode());

        // 5. Wrong actor token (issued for another user) -> TAMPERED
        String otherUserToken = mintTokenForActor(
                UUID.randomUUID(), "fake-hcm-ben-thanh-123", "123 Đường Lê Lợi",
                "VN-79", "VN-79-26743", "Tòa A", 10.77251, 106.69802
        );
        UserAddressRequest wrongActorReq = new UserAddressRequest(
                "Home", "Buyer One", "0901234567",
                "Thành phố Hồ Chí Minh", "Phường Bến Thành", "123 Đường Lê Lợi",
                null, "Vietnam", null, null, null, "fake-hcm-ben-thanh-123", "VIETMAP", false,
                "SHIPPING", "VN-79", "VN-79-26743", "Tòa A", null, null, otherUserToken
        );
        assertEquals(UserErrorCode.USR_ADDRESS_VERIFICATION_TAMPERED,
                assertThrows(BusinessException.class, () -> userAddressService.createAddress(userId, wrongActorReq)).getErrorCode());

        // 6. Forged client VERIFIED and forged coords rejected even in SHADOW
        properties.setMode(AddressVerificationMode.SHADOW);
        UserAddressRequest forgedVerifiedReq = new UserAddressRequest(
                "Home", "Buyer One", "0901234567",
                "Thành phố Hồ Chí Minh", "Phường Bến Thành", "123 Đường Lê Lợi",
                "99 Fake", "Vietnam", null, null, null, null, null, false,
                "SHIPPING", "VN-79", "VN-79-26743", null, "VERIFIED", true, null
        );
        assertEquals(UserErrorCode.USR_ADDRESS_VERIFICATION_TAMPERED,
                assertThrows(BusinessException.class, () -> userAddressService.createAddress(userId, forgedVerifiedReq)).getErrorCode());

        UserAddressRequest forgedCoordsReq = new UserAddressRequest(
                "Home", "Buyer One", "0901234567",
                "Thành phố Hồ Chí Minh", "Phường Bến Thành", "123 Đường Lê Lợi",
                null, "Vietnam", null, BigDecimal.valueOf(21.0285), BigDecimal.valueOf(105.8542),
                "fake-hcm-ben-thanh-123", "VIETMAP", false,
                "SHIPPING", "VN-79", "VN-79-26743", null, null, null, null
        );
        assertEquals(UserErrorCode.USR_ADDRESS_VERIFICATION_TAMPERED,
                assertThrows(BusinessException.class, () -> userAddressService.createAddress(userId, forgedCoordsReq)).getErrorCode());

        // 7. SHADOW saves legacy conflicting code / manual coords without bogus placeId/coords/VERIFIED
        UserAddressRequest shadowBadCodes = new UserAddressRequest(
                "Home", "Buyer One", "0901234567",
                "Thành phố Hồ Chí Minh", "Phường Cửa Nam", "99 Free Text",
                "99 Fake, Hà Nội", "Vietnam", null, BigDecimal.valueOf(21.0285), BigDecimal.valueOf(105.8542),
                "nonexistent-place", "VIETMAP", false,
                "SHIPPING", "VN-79", "VN-01-00082", null, null, null, null
        );
        UserAddressResponse shadowSaved = userAddressService.createAddress(userId, shadowBadCodes);
        assertEquals(AddressVerificationStatus.UNVERIFIED.name(), shadowSaved.verificationStatus());
        assertNull(shadowSaved.verifiedAt());
        assertNull(shadowSaved.latitude());
        assertNull(shadowSaved.longitude());
        assertNull(shadowSaved.providerPlaceId());
        assertNull(shadowSaved.wardCode());
        assertEquals("99 Free Text, Phường Cửa Nam, Thành phố Hồ Chí Minh", shadowSaved.fullAddress());
    }

    @Test
    @DisplayName("P1-2 AdminCreateUser & AdminUpdateUser: ENFORCE blocks direct free-text bypass; SHADOW audits UNVERIFIED and normalizes whitespace")
    void adminCreateAndUpdateUser_enforcesOrAuditsFreeTextAddressPolicy() {
        when(userRepository.existsByEmail(anyString())).thenReturn(false);
        when(passwordEncoder.encode(anyString())).thenReturn("encoded-pw");
        when(userRepository.save(any(User.class))).thenAnswer(inv -> {
            User u = inv.getArgument(0);
            if (u.getId() == null) u.setId(UUID.randomUUID());
            return u;
        });

        // 1. SHADOW: AdminCreateUser with free-text address normalizes whitespace, audits ADMIN_USER / ADMIN_USER_CREATE, never promotes VERIFIED
        properties.setMode(AddressVerificationMode.SHADOW);
        AdminCreateUserRequest createWithAddr = new AdminCreateUserRequest(
                "Shadow Buyer", "shadow.buyer@nexus.vn", "0901234568", "Password123@",
                "BUYER", "ACTIVE", "MALE", "  123   Fake Free Street,   Q1  ",
                LocalDate.of(1999, 1, 1), null
        );
        IdResponse shadowCreated = userService.createUser(adminId, createWithAddr);
        assertNotNull(shadowCreated.id());

        ArgumentCaptor<User> userCaptor = ArgumentCaptor.forClass(User.class);
        verify(userRepository, atLeastOnce()).save(userCaptor.capture());
        assertEquals("123 Fake Free Street, Q1", userCaptor.getValue().getAddress());
        verify(auditLogRepository).save(argThat(log ->
                "ADMIN_USER".equals(log.getTargetType())
                        && "ADMIN_USER_CREATE".equals(log.getActionType())
                        && "SHADOW".equals(log.getRolloutMode())
                        && "UNVERIFIED".equals(log.getVerificationStatus())
                        && Boolean.FALSE.equals(log.getBlocked())
        ));

        // 2. ENFORCE: AdminCreateUser with direct free-text address is rejected (rollback via BusinessException)
        properties.setMode(AddressVerificationMode.ENFORCE);
        AdminCreateUserRequest blockedCreate = new AdminCreateUserRequest(
                "Enforce Buyer", "enforce.buyer@nexus.vn", "0901234569", "Password123@",
                "BUYER", "ACTIVE", "FEMALE", "99 Unverified Road, Hanoi",
                LocalDate.of(1999, 1, 1), null
        );
        BusinessException createEx = assertThrows(BusinessException.class,
                () -> userService.createUser(adminId, blockedCreate));
        assertEquals(UserErrorCode.USR_ADDRESS_SUGGESTION_REQUIRED, createEx.getErrorCode());

        // 3. ENFORCE: AdminCreateUser WITHOUT address (null/blank) still succeeds cleanly
        AdminCreateUserRequest createNoAddr = new AdminCreateUserRequest(
                "Clean Buyer", "clean.buyer@nexus.vn", "0901234570", "Password123@",
                "BUYER", "ACTIVE", "OTHER", "   ",
                LocalDate.of(1999, 1, 1), null
        );
        IdResponse cleanCreated = userService.createUser(adminId, createNoAddr);
        assertNotNull(cleanCreated.id());

        // 4. ENFORCE: AdminUpdateUser with direct free-text address is also blocked with ADMIN_USER_UPDATE audit
        when(userRepository.findByIdNotDeleted(userId)).thenReturn(Optional.of(buyerUser));
        AdminUpdateUserRequest updateWithAddr = new AdminUpdateUserRequest(
                "BUYER", "ACTIVE", null, null, null, null, "Free Text Bypass Attempt", null
        );
        BusinessException updateEx = assertThrows(BusinessException.class,
                () -> userService.updateUser(adminId, userId, updateWithAddr));
        assertEquals(UserErrorCode.USR_ADDRESS_SUGGESTION_REQUIRED, updateEx.getErrorCode());
    }
}
