package com.nexus.user.application.service;

import com.nexus.common.exception.BusinessException;
import com.nexus.user.application.dto.*;
import com.nexus.user.application.port.DomainEventPublisher;
import com.nexus.user.domain.model.address.AddressVerificationMode;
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
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.Pageable;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class StoreRegistrationServiceTest {

    @Mock
    private StoreRegistrationJpaRepository storeRegistrationRepository;

    @Mock
    private UserJpaRepository userRepository;

    @Mock
    private UserAddressJpaRepository userAddressRepository;

    @Mock
    private DomainEventPublisher eventPublisher;

    @Mock
    private WalletJpaRepository walletRepository;

    @Mock
    private StoreJpaRepository storeRepository;

    private StoreRegistrationServiceImpl storeRegistrationService;

    private UUID userId;
    private UUID adminId;
    private UserJpaEntity buyerUser;
    private StoreRegistrationRequest sampleRequest;

    @BeforeEach
    void setUp() {
        AddressVerificationProperties props = new AddressVerificationProperties();
        props.setMode(AddressVerificationMode.SHADOW);
        VersionedAdministrativeDivisionCatalog catalog = new VersionedAdministrativeDivisionCatalog();
        AddressVerificationServiceImpl verificationService = new AddressVerificationServiceImpl(
                props,
                new GooglePlacesAddressProvider(props, catalog),
                catalog,
                new UnavailableSpatialBoundaryChecker(),
                null
        );
        storeRegistrationService = new StoreRegistrationServiceImpl(
                storeRegistrationRepository,
                userRepository,
                userAddressRepository,
                eventPublisher,
                verificationService,
                walletRepository,
                storeRepository
        );

        userId = UUID.randomUUID();
        adminId = UUID.randomUUID();

        buyerUser = UserJpaEntity.builder()
                .id(userId)
                .fullName("Lê Nguyên Ngọc")
                .email("ngoc@nexus.io")
                .phone("0916671227")
                .role("BUYER")
                .active(true)
                .build();

        sampleRequest = new StoreRegistrationRequest(
                "NEXUS Vintage Gear",
                "0916671227",
                "vintage@nexus.io",
                "INDIVIDUAL",
                "079201009988",
                "123 Nguyễn Huệ, Phường Bến Nghé",
                "Thành phố Hồ Chí Minh",
                "Phường Bến Nghé",
                "Cửa hàng chuyên đồ cổ và đồng hồ cơ chính hãng"
        );
    }

    @Test
    @DisplayName("Buyer nộp đơn đăng ký mở gian hàng thành công")
    void submitRegistration_success() {
        when(userRepository.findByIdAndDeletedAtIsNull(userId)).thenReturn(Optional.of(buyerUser));
        when(storeRegistrationRepository.existsByUserIdAndStatus(userId, "PENDING_REVIEW")).thenReturn(false);
        when(storeRegistrationRepository.existsByStoreNameIgnoreCaseAndStatus("NEXUS Vintage Gear", "APPROVED")).thenReturn(false);

        StoreRegistrationJpaEntity savedEntity = StoreRegistrationJpaEntity.builder()
                .id(UUID.randomUUID())
                .userId(userId)
                .storeName("NEXUS Vintage Gear")
                .status("PENDING_REVIEW")
                .build();
        when(storeRegistrationRepository.save(any(StoreRegistrationJpaEntity.class))).thenReturn(savedEntity);

        StoreRegistrationResponse response = storeRegistrationService.submitRegistration(userId, sampleRequest);

        assertNotNull(response);
        assertEquals("PENDING_REVIEW", response.status());
        assertEquals("NEXUS Vintage Gear", response.storeName());
        verify(storeRegistrationRepository).save(any(StoreRegistrationJpaEntity.class));
    }

    @Test
    @DisplayName("Nộp đơn thất bại nếu tài khoản đã là SELLER")
    void submitRegistration_failsWhenAlreadySeller() {
        buyerUser.setRole("SELLER");
        when(userRepository.findByIdAndDeletedAtIsNull(userId)).thenReturn(Optional.of(buyerUser));

        BusinessException ex = assertThrows(BusinessException.class, () ->
                storeRegistrationService.submitRegistration(userId, sampleRequest));
        assertEquals(UserErrorCode.USR_STORE_ALREADY_SELLER.code(), ex.getErrorCode().code());
    }

    @Test
    @DisplayName("Nộp đơn thất bại nếu đang có đơn PENDING_REVIEW")
    void submitRegistration_failsWhenPendingExists() {
        when(userRepository.findByIdAndDeletedAtIsNull(userId)).thenReturn(Optional.of(buyerUser));
        when(storeRegistrationRepository.existsByUserIdAndStatus(userId, "PENDING_REVIEW")).thenReturn(true);

        BusinessException ex = assertThrows(BusinessException.class, () ->
                storeRegistrationService.submitRegistration(userId, sampleRequest));
        assertEquals(UserErrorCode.USR_STORE_REGISTRATION_PENDING.code(), ex.getErrorCode().code());
    }

    @Test
    @DisplayName("Nộp đơn thất bại nếu tên gian hàng đã được duyệt cho shop khác")
    void submitRegistration_failsWhenStoreNameTaken() {
        when(userRepository.findByIdAndDeletedAtIsNull(userId)).thenReturn(Optional.of(buyerUser));
        when(storeRegistrationRepository.existsByUserIdAndStatus(userId, "PENDING_REVIEW")).thenReturn(false);
        when(storeRegistrationRepository.existsByStoreNameIgnoreCaseAndStatus("NEXUS Vintage Gear", "APPROVED")).thenReturn(true);

        BusinessException ex = assertThrows(BusinessException.class, () ->
                storeRegistrationService.submitRegistration(userId, sampleRequest));
        assertEquals(UserErrorCode.USR_STORE_NAME_ALREADY_EXISTS.code(), ex.getErrorCode().code());
    }

    @Test
    @DisplayName("Tra cứu trạng thái khi người dùng chưa từng nộp đơn -> NONE")
    void getRegistrationStatus_none() {
        when(userRepository.findByIdAndDeletedAtIsNull(userId)).thenReturn(Optional.of(buyerUser));
        when(storeRegistrationRepository.findFirstByUserIdOrderByCreatedAtDesc(userId)).thenReturn(Optional.empty());

        StoreRegistrationStatusResponse status = storeRegistrationService.getRegistrationStatus(userId);
        assertFalse(status.hasSubmitted());
        assertEquals("NONE", status.status());
    }

    @Test
    @DisplayName("Tra cứu trạng thái khi đang có đơn chờ duyệt -> PENDING_REVIEW")
    void getRegistrationStatus_pending() {
        StoreRegistrationJpaEntity reg = StoreRegistrationJpaEntity.builder()
                .id(UUID.randomUUID())
                .userId(userId)
                .storeName("My Vintage Store")
                .status("PENDING_REVIEW")
                .createdAt(Instant.now())
                .build();

        when(userRepository.findByIdAndDeletedAtIsNull(userId)).thenReturn(Optional.of(buyerUser));
        when(storeRegistrationRepository.findFirstByUserIdOrderByCreatedAtDesc(userId)).thenReturn(Optional.of(reg));

        StoreRegistrationStatusResponse status = storeRegistrationService.getRegistrationStatus(userId);
        assertTrue(status.hasSubmitted());
        assertEquals("PENDING_REVIEW", status.status());
        assertEquals("My Vintage Store", status.storeName());
    }

    @Test
    @DisplayName("Admin phê duyệt đơn mở shop thành công -> user role thành SELLER và tạo địa chỉ kho")
    void approveRegistration_success() {
        UUID regId = UUID.randomUUID();
        StoreRegistrationJpaEntity reg = StoreRegistrationJpaEntity.builder()
                .id(regId)
                .userId(userId)
                .storeName("NEXUS Watch Boutique")
                .phone("0916671227")
                .email("watch@nexus.io")
                .identificationNumber("079201009988")
                .pickupAddress("45 Lê Lợi")
                .city("Thành phố Hồ Chí Minh")
                .ward("Phường Bến Nghé")
                .description("Luxury mechanical watches")
                .status("PENDING_REVIEW")
                .build();

        UUID generatedStoreId = UUID.randomUUID();
        when(storeRegistrationRepository.findById(regId)).thenReturn(Optional.of(reg));
        when(userRepository.findByIdAndDeletedAtIsNull(userId)).thenReturn(Optional.of(buyerUser));
        when(walletRepository.findByUserIdAndType(userId, "SELLER")).thenReturn(Optional.empty());
        when(storeRepository.findBySellerId(userId)).thenReturn(Optional.empty());
        when(storeRepository.save(any(StoreJpaEntity.class))).thenAnswer(inv -> {
            StoreJpaEntity entity = inv.getArgument(0);
            entity.setId(generatedStoreId);
            return entity;
        });

        StoreRegistrationResponse response = storeRegistrationService.approveRegistration(adminId, regId);

        assertEquals("APPROVED", response.status());
        assertEquals("SELLER", buyerUser.getRole());
        assertEquals("NEXUS Watch Boutique", buyerUser.getAlias());
        assertEquals("079201009988", buyerUser.getIdentificationNumber());

        verify(storeRegistrationRepository).save(reg);
        verify(userRepository).save(buyerUser);
        ArgumentCaptor<StoreJpaEntity> storeCaptor = ArgumentCaptor.forClass(StoreJpaEntity.class);
        verify(storeRepository).save(storeCaptor.capture());
        StoreJpaEntity savedStore = storeCaptor.getValue();
        assertEquals(userId, savedStore.getSellerId());
        assertEquals("NEXUS Watch Boutique", savedStore.getName());
        assertEquals("nexus-watch-boutique", savedStore.getSlug());
        assertEquals("ACTIVE", savedStore.getStatus());

        ArgumentCaptor<WalletJpaEntity> walletCaptor = ArgumentCaptor.forClass(WalletJpaEntity.class);
        verify(walletRepository).save(walletCaptor.capture());
        WalletJpaEntity createdWallet = walletCaptor.getValue();
        assertEquals(userId, createdWallet.getUserId());
        assertEquals(generatedStoreId, createdWallet.getStoreId());
        assertEquals("SELLER", createdWallet.getType());
        assertEquals("VND", createdWallet.getCurrency());
        assertEquals(0, BigDecimal.ZERO.compareTo(createdWallet.getBalance()));
        assertEquals(0, BigDecimal.ZERO.compareTo(createdWallet.getHoldBalance()));
        assertEquals("ACTIVE", createdWallet.getStatus());
        verify(userAddressRepository).save(any(UserAddressJpaEntity.class));
        verify(eventPublisher).publish(eq("STORE_REGISTRATION"), eq(regId.toString()), eq("STORE_APPROVED"), any());
    }

    @Test
    @DisplayName("Admin phê duyệt thất bại nếu đơn không còn ở trạng thái PENDING_REVIEW")
    void approveRegistration_failsWhenAlreadyProcessed() {
        UUID regId = UUID.randomUUID();
        StoreRegistrationJpaEntity reg = StoreRegistrationJpaEntity.builder()
                .id(regId)
                .userId(userId)
                .status("APPROVED")
                .build();

        when(storeRegistrationRepository.findById(regId)).thenReturn(Optional.of(reg));

        BusinessException ex = assertThrows(BusinessException.class, () ->
                storeRegistrationService.approveRegistration(adminId, regId));
        assertEquals(UserErrorCode.USR_STORE_REGISTRATION_ALREADY_PROCESSED.code(), ex.getErrorCode().code());
    }

    @Test
    @DisplayName("Admin từ chối đơn mở shop kèm lý do")
    void rejectRegistration_success() {
        UUID regId = UUID.randomUUID();
        StoreRegistrationJpaEntity reg = StoreRegistrationJpaEntity.builder()
                .id(regId)
                .userId(userId)
                .storeName("Fake Shop")
                .status("PENDING_REVIEW")
                .build();

        when(storeRegistrationRepository.findById(regId)).thenReturn(Optional.of(reg));

        StoreRegistrationResponse response = storeRegistrationService.rejectRegistration(adminId, regId, "CCCD bị mờ, không đọc được số");

        assertEquals("REJECTED", response.status());
        assertEquals("CCCD bị mờ, không đọc được số", reg.getRejectionReason());
        assertEquals(adminId, reg.getReviewedBy());
        verify(storeRegistrationRepository).save(reg);
        verify(eventPublisher).publish(eq("STORE_REGISTRATION"), eq(regId.toString()), eq("STORE_REJECTED"), any());
    }

    @Test
    @DisplayName("Admin từ chối thất bại nếu không cung cấp lý do")
    void rejectRegistration_failsWhenReasonBlank() {
        UUID regId = UUID.randomUUID();

        BusinessException ex = assertThrows(BusinessException.class, () ->
                storeRegistrationService.rejectRegistration(adminId, regId, "   "));
        assertEquals(UserErrorCode.USR_STORE_REJECTION_REASON_REQUIRED.code(), ex.getErrorCode().code());
    }

    @Test
    @DisplayName("Admin tra cứu danh sách đơn đăng ký có phân trang")
    void listRegistrations_success() {
        StoreRegistrationJpaEntity reg = StoreRegistrationJpaEntity.builder()
                .id(UUID.randomUUID())
                .userId(userId)
                .storeName("Boutique Shop")
                .status("PENDING_REVIEW")
                .build();

        Page<StoreRegistrationJpaEntity> page = new PageImpl<>(List.of(reg));
        when(storeRegistrationRepository.searchRegistrations(eq("Boutique"), eq("PENDING_REVIEW"), any(Pageable.class)))
                .thenReturn(page);
        when(userRepository.findAllById(any())).thenReturn(List.of(buyerUser));
        when(storeRegistrationRepository.countByStatus("PENDING_REVIEW")).thenReturn(1L);
        when(storeRegistrationRepository.countByStatus("APPROVED")).thenReturn(5L);
        when(storeRegistrationRepository.countByStatus("REJECTED")).thenReturn(2L);

        AdminStoreRegistrationPageResponse result = storeRegistrationService.listRegistrations("Boutique", "PENDING_REVIEW", 1, 10);

        assertEquals(1, result.items().size());
        assertEquals(1L, result.pendingCount());
        assertEquals(5L, result.approvedCount());
        assertEquals(2L, result.rejectedCount());
    }

    @Test
    @DisplayName("Nộp hồ sơ thất bại khi cccd_front_url là URL tạm blob: hoặc localhost")
    void submitRegistration_rejectsBlobAndLocalhostDocumentUrls() {
        when(userRepository.findByIdAndDeletedAtIsNull(userId)).thenReturn(Optional.of(buyerUser));
        when(storeRegistrationRepository.existsByUserIdAndStatus(userId, "PENDING_REVIEW")).thenReturn(false);
        when(storeRegistrationRepository.existsByStoreNameIgnoreCaseAndStatus(anyString(), eq("APPROVED"))).thenReturn(false);

        StoreRegistrationRequest blobReq = new StoreRegistrationRequest(
                "Simple Store", "0916671227", "simple@nexus.vn", "INDIVIDUAL", "079201009988",
                "123 Nguyễn Huệ", "Thành phố Hồ Chí Minh", "Phường Bến Nghé", "Mô tả",
                "Vietcombank", "1903688999", "NGUYEN VAN A",
                "blob:http://localhost:5173/d0626fc2-06b1-4e57-8e18-ad9fa084412e",
                "https://nexuscommerce.online/nexus-product-images/kyc/back.jpg",
                null
        );

        BusinessException blobEx = assertThrows(BusinessException.class, () ->
                storeRegistrationService.submitRegistration(userId, blobReq));
        assertEquals(UserErrorCode.USR_VALIDATION_FAILED.code(), blobEx.getErrorCode().code());

        StoreRegistrationRequest localhostReq = new StoreRegistrationRequest(
                "Simple Store", "0916671227", "simple@nexus.vn", "INDIVIDUAL", "079201009988",
                "123 Nguyễn Huệ", "Thành phố Hồ Chí Minh", "Phường Bến Nghé", "Mô tả",
                "Vietcombank", "1903688999", "NGUYEN VAN A",
                "https://nexuscommerce.online/nexus-product-images/kyc/front.jpg",
                "http://localhost:5173/back.jpg",
                null
        );

        BusinessException localhostEx = assertThrows(BusinessException.class, () ->
                storeRegistrationService.submitRegistration(userId, localhostReq));
        assertEquals(UserErrorCode.USR_VALIDATION_FAILED.code(), localhostEx.getErrorCode().code());

        verify(storeRegistrationRepository, never()).save(any());
    }

    @Test
    @DisplayName("Admin phê duyệt đơn mở shop không tạo trùng ví SELLER nếu đã có ví và giữ nguyên legacy UNVERIFIED")
    void approveRegistration_doesNotDuplicateExistingWallet_andPreservesLegacyUnverifiedAddress() {
        UUID regId = UUID.randomUUID();
        StoreRegistrationJpaEntity reg = StoreRegistrationJpaEntity.builder()
                .id(regId)
                .userId(userId)
                .storeName("Existing Wallet Boutique")
                .phone("0916671227")
                .email("existing@nexus.io")
                .identificationNumber("079201009988")
                .pickupAddress("45 Lê Lợi")
                .city("Thành phố Hồ Chí Minh")
                .ward("Phường Bến Nghé")
                .addressVerificationStatus("UNVERIFIED")
                .status("PENDING_REVIEW")
                .build();

        WalletJpaEntity existingWallet = WalletJpaEntity.builder()
                .id(UUID.randomUUID())
                .userId(userId)
                .type("SELLER")
                .currency("VND")
                .balance(new BigDecimal("100000"))
                .holdBalance(BigDecimal.ZERO)
                .status("ACTIVE")
                .build();

        when(storeRegistrationRepository.findById(regId)).thenReturn(Optional.of(reg));
        when(userRepository.findByIdAndDeletedAtIsNull(userId)).thenReturn(Optional.of(buyerUser));
        when(walletRepository.findByUserIdAndType(userId, "SELLER")).thenReturn(Optional.of(existingWallet));

        StoreRegistrationResponse response = storeRegistrationService.approveRegistration(adminId, regId);

        assertEquals("APPROVED", response.status());
        verify(walletRepository, never()).save(any(WalletJpaEntity.class));

        ArgumentCaptor<UserAddressJpaEntity> addressCaptor = ArgumentCaptor.forClass(UserAddressJpaEntity.class);
        verify(userAddressRepository).save(addressCaptor.capture());
        UserAddressJpaEntity savedAddr = addressCaptor.getValue();
        assertEquals("PICKUP", savedAddr.getAddressType());
        assertEquals("UNVERIFIED", savedAddr.getVerificationStatus());
        assertNull(savedAddr.getVerifiedAt());
    }

    @Test
    @DisplayName("Admin phê duyệt đơn đã xác minh địa chỉ -> tạo ví SELLER và lưu đầy đủ metadata xác minh kho hàng")
    void approveRegistration_verifiedWarehouse_createsSellerWalletAndPreservesVerificationMetadata() {
        UUID regId = UUID.randomUUID();
        Instant verifiedAt = Instant.parse("2026-11-23T10:00:00Z");
        StoreRegistrationJpaEntity reg = StoreRegistrationJpaEntity.builder()
                .id(regId)
                .userId(userId)
                .storeName("Verified Collector Store")
                .phone("0916671227")
                .email("verified@nexus.io")
                .identificationNumber("079201009988")
                .pickupAddress("123 Đường Lê Lợi")
                .verifiedPickupAddress("123 Đường Lê Lợi")
                .pickupAddressDetail("Lầu 2")
                .pickupFormattedAddress("123 Đường Lê Lợi, Phường Bến Thành, TP.HCM")
                .city("Thành phố Hồ Chí Minh")
                .ward("Phường Bến Thành")
                .pickupProvinceCode("VN-79")
                .pickupWardCode("VN-79-26743")
                .ghnProvinceId(202L)
                .ghnWardId(20102L)
                .ghnMappingStatus("MAPPED")
                .adminCatalogVersion("2025-07-v1")
                .pickupLatitude(new BigDecimal("10.7725100"))
                .pickupLongitude(new BigDecimal("106.6980200"))
                .pickupProviderPlaceId("ChIJ-verified-warehouse")
                .addressVerificationStatus("VERIFIED")
                .addressVerificationProvider("GOOGLE_PLACES")
                .pickupLocationPrecision("ROOFTOP")
                .spatialVerificationStatus("NOT_AVAILABLE")
                .addressVerifiedAt(verifiedAt)
                .status("PENDING_REVIEW")
                .build();

        when(storeRegistrationRepository.findById(regId)).thenReturn(Optional.of(reg));
        when(userRepository.findByIdAndDeletedAtIsNull(userId)).thenReturn(Optional.of(buyerUser));
        when(walletRepository.findByUserIdAndType(userId, "SELLER")).thenReturn(Optional.empty());
        when(storeRepository.findBySellerId(userId)).thenReturn(Optional.empty());

        StoreRegistrationResponse response = storeRegistrationService.approveRegistration(adminId, regId);

        assertEquals("APPROVED", response.status());
        verify(walletRepository).save(any(WalletJpaEntity.class));

        ArgumentCaptor<UserAddressJpaEntity> addressCaptor = ArgumentCaptor.forClass(UserAddressJpaEntity.class);
        verify(userAddressRepository).save(addressCaptor.capture());
        UserAddressJpaEntity savedAddr = addressCaptor.getValue();
        assertEquals("VERIFIED", savedAddr.getVerificationStatus());
        assertEquals("GOOGLE_PLACES", savedAddr.getVerificationProvider());
        assertEquals("ROOFTOP", savedAddr.getLocationPrecision());
        assertEquals("VN-79", savedAddr.getProvinceCode());
        assertEquals("VN-79-26743", savedAddr.getWardCode());
        assertEquals(202L, savedAddr.getGhnProvinceId());
        assertEquals(20102L, savedAddr.getGhnWardId());
        assertEquals("123 Đường Lê Lợi", savedAddr.getVerifiedStreetAddress());
        assertEquals("Lầu 2", savedAddr.getAddressDetail());
        assertEquals("ChIJ-verified-warehouse", savedAddr.getProviderPlaceId());
        assertEquals(verifiedAt, savedAddr.getVerifiedAt());
    }
}

