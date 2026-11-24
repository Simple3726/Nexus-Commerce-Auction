package com.nexus.user.address;

import com.nexus.common.exception.BusinessException;
import com.nexus.user.application.dto.*;
import com.nexus.user.application.port.DomainEventPublisher;
import com.nexus.user.application.port.TaxLookupPort;
import com.nexus.user.application.port.UserRepository;
import com.nexus.user.application.service.*;
import com.nexus.user.domain.model.User;
import com.nexus.user.domain.model.address.AddressVerificationMode;
import com.nexus.user.domain.model.address.AddressVerificationStatus;
import com.nexus.user.infrastructure.address.*;
import com.nexus.user.infrastructure.exception.UserErrorCode;
import com.nexus.user.infrastructure.persistence.*;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.util.ReflectionTestUtils;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class AddressVerificationWriteEnforcementTest {

    @Mock private UserAddressJpaRepository addressRepository;
    @Mock private UserRepository userDomainRepository;
    @Mock private UserJpaRepository userJpaRepository;
    @Mock private StoreRegistrationJpaRepository storeRegistrationRepository;
    @Mock private SellerRegistrationJpaRepository sellerRegistrationRepository;
    @Mock private StoreJpaRepository storeRepository;
    @Mock private WalletJpaRepository walletRepository;
    @Mock private TaxLookupPort taxLookupPort;
    @Mock private DomainEventPublisher eventPublisher;
    @Mock private PasswordEncoder passwordEncoder;
    @Mock private com.nexus.user.application.port.UserReviewRepository reviewRepository;

    private AddressVerificationProperties properties;
    private FakeDeterministicAddressSuggestionProvider fakeProvider;
    private AddressVerificationServiceImpl verificationService;

    private UserAddressServiceImpl userAddressService;
    private UserServiceImpl userService;
    private StoreRegistrationServiceImpl storeRegistrationService;
    private SellerRegistrationServiceImpl sellerRegistrationService;
    private AdminSellerRegistrationServiceImpl adminSellerRegistrationService;

    private UUID userId;
    private UUID adminId;
    private User domainUser;
    private UserJpaEntity jpaUser;

    @BeforeEach
    void setUp() {
        properties = new AddressVerificationProperties();
        properties.setMode(AddressVerificationMode.ENFORCE);
        fakeProvider = new FakeDeterministicAddressSuggestionProvider();
        VersionedAdministrativeDivisionCatalog catalog = new VersionedAdministrativeDivisionCatalog();

        verificationService = new AddressVerificationServiceImpl(
                properties, fakeProvider, catalog, new UnavailableSpatialBoundaryChecker(), null
        );

        userAddressService = new UserAddressServiceImpl(addressRepository, userDomainRepository, verificationService);
        userService = new UserServiceImpl(userDomainRepository, eventPublisher, passwordEncoder, storeRepository, reviewRepository);
        ReflectionTestUtils.setField(userService, "addressVerificationService", verificationService);

        storeRegistrationService = new StoreRegistrationServiceImpl(
                storeRegistrationRepository, userJpaRepository, addressRepository, eventPublisher, verificationService
        );
        sellerRegistrationService = new SellerRegistrationServiceImpl(
                sellerRegistrationRepository, storeRepository, userDomainRepository, taxLookupPort, eventPublisher, verificationService
        );
        adminSellerRegistrationService = new AdminSellerRegistrationServiceImpl(
                sellerRegistrationRepository, storeRepository, userDomainRepository, walletRepository, taxLookupPort, eventPublisher, verificationService
        );

        userId = UUID.randomUUID();
        adminId = UUID.randomUUID();
        domainUser = User.builder()
                .id(userId)
                .fullName("Buyer One")
                .email("buyer@nexus.vn")
                .phone("0901234567")
                .role("BUYER")
                .status("ACTIVE")
                .address("Legacy Free Text Address")
                .active(true)
                .build();
        jpaUser = UserJpaEntity.builder()
                .id(userId)
                .fullName("Buyer One")
                .email("buyer@nexus.vn")
                .phone("0901234567")
                .role("BUYER")
                .active(true)
                .build();
    }

    @Test
    @DisplayName("CREATE UserAddress succeeds in ENFORCE only with valid verified suggestion and server-overwritten coordinates")
    void createUserAddress_verifiedSucceeds_andUnverifiedRejected() {
        when(userDomainRepository.findByIdNotDeleted(userId)).thenReturn(Optional.of(domainUser));
        when(addressRepository.countByUserId(userId)).thenReturn(0L);
        when(addressRepository.save(any())).thenAnswer(inv -> {
            UserAddressJpaEntity e = inv.getArgument(0);
            e.setId(UUID.randomUUID());
            return e;
        });

        UserAddressRequest validReq = new UserAddressRequest(
                "Home", "Buyer One", "0901234567",
                "Thành phố Hồ Chí Minh", "Phường Bến Thành", "123 Đường Lê Lợi",
                null, "Vietnam", "Gọi trước khi giao",
                null, null, "fake-hcm-ben-thanh-123", "GOOGLE_PLACES", true,
                "SHIPPING", "VN-79", "VN-79-26743", "Tầng 3, Phòng 302", null, null
        );
        UserAddressResponse res = userAddressService.createAddress(userId, validReq);
        assertEquals(AddressVerificationStatus.VERIFIED.name(), res.verificationStatus());
        assertEquals("VN-79", res.provinceCode());
        assertEquals("VN-79-26743", res.wardCode());
        assertEquals("Tầng 3, Phòng 302", res.addressDetail());
        assertEquals(new BigDecimal("10.7725100"), res.latitude());
        assertNotNull(res.verifiedAt());

        // Missing placeId rejected in ENFORCE
        UserAddressRequest unverifiedReq = new UserAddressRequest(
                "Home", "Buyer One", "0901234567",
                "Thành phố Hồ Chí Minh", "Phường Bến Thành", "999 Fake Road",
                null, "Vietnam", null, null, null, null, null, false
        );
        BusinessException ex = assertThrows(BusinessException.class, () -> userAddressService.createAddress(userId, unverifiedReq));
        assertEquals(UserErrorCode.USR_ADDRESS_SUGGESTION_REQUIRED, ex.getErrorCode());
    }

    @Test
    @DisplayName("UPDATE UserAddress preserves legacy UNVERIFIED address on non-spatial metadata edits but enforces verification when location changes")
    void updateUserAddress_legacyNonSpatialPreserved_spatialChangeEnforced() {
        UUID addrId = UUID.randomUUID();
        UserAddressJpaEntity legacyEntity = UserAddressJpaEntity.builder()
                .id(addrId)
                .userId(userId)
                .label("Old Label")
                .recipientName("Old Receiver")
                .phoneNumber("0901234567")
                .province("Thành phố Hồ Chí Minh")
                .ward("Phường Bến Thành")
                .streetAddress("Old Unverified Street")
                .fullAddress("Old Unverified Street, Phường Bến Thành, Thành phố Hồ Chí Minh")
                .country("Vietnam")
                .verificationStatus(AddressVerificationStatus.UNVERIFIED.name())
                .spatialVerificationStatus("NOT_AVAILABLE")
                .isDefault(false)
                .build();

        when(userDomainRepository.findByIdNotDeleted(userId)).thenReturn(Optional.of(domainUser));
        when(addressRepository.findByIdAndUserId(addrId, userId)).thenReturn(Optional.of(legacyEntity));
        when(addressRepository.save(any())).thenAnswer(inv -> inv.getArgument(0));

        // 1. Metadata-only edit (label + recipient + addressDetail + deliveryNotes) -> preserves legacy UNVERIFIED without failing or auto-marking VERIFIED
        UserAddressRequest metaOnlyReq = new UserAddressRequest(
                "Updated Label", "New Receiver", "0909998887",
                "Thành phố Hồ Chí Minh", "Phường Bến Thành", "Old Unverified Street",
                null, "Vietnam", "Call at gate",
                null, null, null, null, false,
                "SHIPPING", null, null, "Lầu 2", null, null
        );
        UserAddressResponse preserved = userAddressService.updateAddress(userId, addrId, metaOnlyReq);
        assertEquals(AddressVerificationStatus.UNVERIFIED.name(), preserved.verificationStatus());
        assertNull(preserved.verifiedAt());
        assertEquals("Updated Label", preserved.label());
        assertEquals("Lầu 2", preserved.addressDetail());

        // 2. Location-changing edit without verified placeId -> rejected in ENFORCE
        UserAddressRequest streetChangeReq = new UserAddressRequest(
                "Updated Label", "New Receiver", "0909998887",
                "Thành phố Hồ Chí Minh", "Phường Bến Thành", "Another Random Street",
                null, "Vietnam", null, null, null, null, null, false
        );
        BusinessException ex = assertThrows(BusinessException.class, () -> userAddressService.updateAddress(userId, addrId, streetChangeReq));
        assertEquals(UserErrorCode.USR_ADDRESS_SUGGESTION_REQUIRED, ex.getErrorCode());
    }

    @Test
    @DisplayName("PUT User Profile cannot bypass address verification in ENFORCE mode while non-address edits pass")
    void updateProfile_cannotBypassAddressVerification() {
        when(userDomainRepository.findByIdNotDeleted(userId)).thenReturn(Optional.of(domainUser));
        when(userDomainRepository.save(any())).thenAnswer(inv -> inv.getArgument(0));

        UpdateProfileRequest nonAddressEdit = new UpdateProfileRequest("Buyer Updated", "Male", null, null, null);
        IdResponse okRes = userService.updateProfile(userId, nonAddressEdit);
        assertEquals(userId, okRes.id());

        UpdateProfileRequest bypassAttempt = new UpdateProfileRequest("Buyer Updated", "Male", "999 Arbitrary Free-Text Road", null, null);
        BusinessException ex = assertThrows(BusinessException.class, () -> userService.updateProfile(userId, bypassAttempt));
        assertEquals(UserErrorCode.USR_ADDRESS_SUGGESTION_REQUIRED, ex.getErrorCode());
    }

    @Test
    @DisplayName("StoreRegistration submit/resubmit and Admin approve enforce verification and propagate metadata")
    void storeRegistration_submitAndAdminApprovalEnforcement() {
        when(userJpaRepository.findByIdAndDeletedAtIsNull(userId)).thenReturn(Optional.of(jpaUser));
        when(storeRegistrationRepository.existsByUserIdAndStatus(userId, "PENDING_REVIEW")).thenReturn(false);
        when(storeRegistrationRepository.existsByStoreNameIgnoreCaseAndStatus("Shop Kho Chuan", "APPROVED")).thenReturn(false);
        when(storeRegistrationRepository.save(any())).thenAnswer(inv -> {
            StoreRegistrationJpaEntity e = inv.getArgument(0);
            if (e.getId() == null) e.setId(UUID.randomUUID());
            return e;
        });

        // Unverified pickup rejected in ENFORCE
        StoreRegistrationRequest invalidStoreReq = new StoreRegistrationRequest(
                "Shop Kho Chuan", "0901234567", "shop@nexus.vn", "INDIVIDUAL",
                "079201009988", "Dia chi ma khong co that", "Thành phố Hồ Chí Minh", "Phường Bến Thành", "Bio"
        );
        BusinessException ex = assertThrows(BusinessException.class, () -> storeRegistrationService.submitRegistration(userId, invalidStoreReq));
        assertEquals(UserErrorCode.USR_ADDRESS_SUGGESTION_REQUIRED, ex.getErrorCode());

        // Verified pickup succeeds and admin approval propagates VERIFIED warehouse UserAddress
        StoreRegistrationRequest validStoreReq = new StoreRegistrationRequest(
                "Shop Kho Chuan", "0901234567", "shop@nexus.vn", "INDIVIDUAL",
                "079201009988", "123 Đường Lê Lợi", "Thành phố Hồ Chí Minh", "Phường Bến Thành", "Bio",
                null, null, null, null, null, null,
                "VN-79", "VN-79-26743", "Kho B", "fake-hcm-ben-thanh-123", null, null, null, null
        );
        StoreRegistrationResponse submitted = storeRegistrationService.submitRegistration(userId, validStoreReq);
        assertEquals("PENDING_REVIEW", submitted.status());

        // Capture saved StoreRegistration and simulate admin approval
        StoreRegistrationJpaEntity storedReg = StoreRegistrationJpaEntity.builder()
                .id(submitted.id())
                .userId(userId)
                .storeName("Shop Kho Chuan")
                .phone("0901234567")
                .email("shop@nexus.vn")
                .identificationNumber("079201009988")
                .pickupAddress("123 Đường Lê Lợi")
                .city("Thành phố Hồ Chí Minh")
                .ward("Phường Bến Thành")
                .pickupProvinceCode("VN-79")
                .pickupWardCode("VN-79-26743")
                .pickupProviderPlaceId("fake-hcm-ben-thanh-123")
                .addressVerificationStatus(AddressVerificationStatus.VERIFIED.name())
                .status("PENDING_REVIEW")
                .build();
        when(storeRegistrationRepository.findById(submitted.id())).thenReturn(Optional.of(storedReg));
        when(addressRepository.save(any())).thenAnswer(inv -> {
            UserAddressJpaEntity a = inv.getArgument(0);
            assertEquals("PICKUP", a.getAddressType());
            assertEquals(AddressVerificationStatus.VERIFIED.name(), a.getVerificationStatus());
            assertEquals("VN-79", a.getProvinceCode());
            assertEquals("VN-79-26743", a.getWardCode());
            return a;
        });

        StoreRegistrationResponse approved = storeRegistrationService.approveRegistration(adminId, submitted.id());
        assertEquals("APPROVED", approved.status());
        verify(addressRepository, times(1)).save(any());
    }

    @Test
    @DisplayName("SellerRegistration submit and AdminSellerRegistration approval enforce verification on Store creation")
    void sellerRegistration_andAdminStoreApproval_enforceVerification() {
        when(userDomainRepository.findById(userId)).thenReturn(Optional.of(domainUser));
        when(storeRepository.existsBySellerId(userId)).thenReturn(false);
        when(sellerRegistrationRepository.existsByUserIdAndStatusIn(eq(userId), any())).thenReturn(false);
        when(storeRepository.existsBySlug("shop-chuan")).thenReturn(false);
        when(taxLookupPort.verifyTaxCode("0312345678")).thenReturn(
                new TaxVerificationResult("0312345678", "CONG TY A", "CONG TY A", "123 Le Loi", true, "MATCHED")
        );
        when(sellerRegistrationRepository.save(any())).thenAnswer(inv -> {
            SellerRegistrationJpaEntity e = inv.getArgument(0);
            if (e.getId() == null) e.setId(UUID.randomUUID());
            return e;
        });

        // Unverified blocked
        SubmitSellerRegistrationRequest unverifiedSellerReq = new SubmitSellerRegistrationRequest(
                "Shop Chuan", "shop-chuan", "bio", null, null, "s@nexus.vn", "0901234567",
                "999 Duong Tu Che", "Thành phố Hồ Chí Minh", null, "Phường Bến Thành",
                "Nguyen Van A", "079200000001", LocalDate.of(2020, 1, 1), "HCM",
                "https://cdn.nexus.com/kyc/front.jpg", "https://cdn.nexus.com/kyc/back.jpg", "https://cdn.nexus.com/kyc/selfie.jpg", "INDIVIDUAL", "0312345678", null, null, null,
                "MB", "123456", "NGUYEN VAN A", true
        );
        assertThrows(BusinessException.class, () -> sellerRegistrationService.submitRegistration(userId, unverifiedSellerReq));

        // Legacy unverified seller registration also blocked at admin approval in ENFORCE
        UUID regId = UUID.randomUUID();
        SellerRegistrationJpaEntity legacyPending = SellerRegistrationJpaEntity.builder()
                .id(regId).userId(userId).storeName("Legacy Shop").storeSlug("legacy-shop")
                .pickupAddress("Free text road").pickupCity("Thành phố Hồ Chí Minh").pickupWard("Phường Bến Thành")
                .addressVerificationStatus(AddressVerificationStatus.UNVERIFIED.name())
                .status("PENDING_APPROVAL")
                .build();
        when(sellerRegistrationRepository.findById(regId)).thenReturn(Optional.of(legacyPending));
        when(storeRepository.existsBySlug("legacy-shop")).thenReturn(false);

        BusinessException approveEx = assertThrows(BusinessException.class, () ->
                adminSellerRegistrationService.reviewRegistration(adminId, regId,
                        new AdminReviewSellerRegistrationRequest("APPROVED", null, "ok")));
        assertEquals(UserErrorCode.USR_ADDRESS_SUGGESTION_REQUIRED, approveEx.getErrorCode());

        // Verified seller registration approved cleanly -> StoreJpaEntity receives VERIFIED metadata
        SubmitSellerRegistrationRequest verifiedSellerReq = new SubmitSellerRegistrationRequest(
                "Shop Chuan", "shop-chuan", "bio", null, null, "s@nexus.vn", "0901234567",
                "123 Đường Lê Lợi", "Thành phố Hồ Chí Minh", null, "Phường Bến Thành",
                "Nguyen Van A", "079200000001", LocalDate.of(2020, 1, 1), "HCM",
                "https://cdn.nexus.com/kyc/front.jpg", "https://cdn.nexus.com/kyc/back.jpg", "https://cdn.nexus.com/kyc/selfie.jpg", "INDIVIDUAL", "0312345678", null, null, null,
                "MB", "123456", "NGUYEN VAN A", true,
                "VN-79", "VN-79-26743", "Kho 1", "fake-hcm-ben-thanh-123", null, null, null, null
        );
        SellerRegistrationResponse regRes = sellerRegistrationService.submitRegistration(userId, verifiedSellerReq);
        assertEquals(AddressVerificationStatus.VERIFIED.name(), regRes.addressVerificationStatus());
    }
}
