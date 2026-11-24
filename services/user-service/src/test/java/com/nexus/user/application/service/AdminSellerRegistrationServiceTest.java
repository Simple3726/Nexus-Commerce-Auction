package com.nexus.user.application.service;

import com.nexus.common.exception.BusinessException;
import com.nexus.user.application.dto.AdminReviewSellerRegistrationRequest;
import com.nexus.user.application.dto.SellerRegistrationResponse;
import com.nexus.user.application.port.DomainEventPublisher;
import com.nexus.user.application.port.TaxLookupPort;
import com.nexus.user.application.port.UserRepository;
import com.nexus.user.domain.model.User;
import com.nexus.user.domain.model.address.AddressVerificationMode;
import com.nexus.user.infrastructure.address.*;
import com.nexus.user.infrastructure.exception.UserErrorCode;
import com.nexus.user.infrastructure.persistence.*;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.time.Instant;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class AdminSellerRegistrationServiceTest {

    @Mock
    private SellerRegistrationJpaRepository registrationRepository;

    @Mock
    private StoreJpaRepository storeRepository;

    @Mock
    private UserRepository userRepository;

    @Mock
    private WalletJpaRepository walletRepository;

    @Mock
    private TaxLookupPort taxLookupPort;

    @Mock
    private DomainEventPublisher eventPublisher;

    private AdminSellerRegistrationServiceImpl adminSellerRegistrationService;

    private UUID adminId;
    private UUID userId;
    private UUID regId;
    private User buyerUser;
    private SellerRegistrationJpaEntity pendingReg;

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
        adminSellerRegistrationService = new AdminSellerRegistrationServiceImpl(
                registrationRepository,
                storeRepository,
                userRepository,
                walletRepository,
                taxLookupPort,
                eventPublisher,
                verificationService
        );

        adminId = UUID.randomUUID();
        userId = UUID.randomUUID();
        regId = UUID.randomUUID();

        buyerUser = User.builder()
                .id(userId)
                .email("buyer@nexus.com")
                .fullName("Nguyen Van A")
                .role("BUYER")
                .active(true)
                .build();

        pendingReg = SellerRegistrationJpaEntity.builder()
                .id(regId)
                .userId(userId)
                .storeName("Nexus Gadgets")
                .storeSlug("nexus-gadgets")
                .pickupAddress("456 Le Loi")
                .pickupCity("TP Ho Chi Minh")
                .identityFullName("Nguyen Van A")
                .identityNumber("079200000001")
                .taxCode("0312345678")
                .bankCode("MB")
                .bankAccountNumber("9876543210")
                .bankAccountHolder("NGUYEN VAN A")
                .status("PENDING_APPROVAL")
                .createdAt(Instant.now())
                .updatedAt(Instant.now())
                .build();
    }

    @Test
    @DisplayName("Admin approve registration: atomically updates role to SELLER, creates Store and SELLER wallet")
    void reviewRegistration_approved() {
        when(registrationRepository.findById(regId)).thenReturn(Optional.of(pendingReg));
        when(storeRepository.existsBySlug("nexus-gadgets")).thenReturn(false);
        when(userRepository.findById(userId)).thenReturn(Optional.of(buyerUser));

        StoreJpaEntity createdStore = StoreJpaEntity.builder()
                .id(UUID.randomUUID())
                .sellerId(userId)
                .name("Nexus Gadgets")
                .slug("nexus-gadgets")
                .status("ACTIVE")
                .build();
        when(storeRepository.save(any(StoreJpaEntity.class))).thenReturn(createdStore);
        when(walletRepository.findByUserIdAndType(userId, "SELLER")).thenReturn(Optional.empty());

        AdminReviewSellerRegistrationRequest request = new AdminReviewSellerRegistrationRequest(
                "APPROVED",
                null,
                "Giấy tờ CCCD và MST hợp lệ"
        );

        SellerRegistrationResponse response = adminSellerRegistrationService.reviewRegistration(adminId, regId, request);

        assertThat(response.status()).isEqualTo("APPROVED");
        assertThat(buyerUser.getRole()).isEqualTo("SELLER");

        verify(userRepository).save(buyerUser);
        verify(storeRepository).save(any(StoreJpaEntity.class));
        verify(walletRepository).save(any(WalletJpaEntity.class));
        verify(eventPublisher).publish(eq("SELLER_REGISTRATION"), eq(regId.toString()), eq("user.seller_registration_reviewed.v1"), any());
    }

    @Test
    @DisplayName("Admin reject registration: updates status to REJECTED and saves rejection reason")
    void reviewRegistration_rejected() {
        when(registrationRepository.findById(regId)).thenReturn(Optional.of(pendingReg));

        AdminReviewSellerRegistrationRequest request = new AdminReviewSellerRegistrationRequest(
                "REJECTED",
                "Ảnh chụp CCCD bị mờ, không nhìn rõ số",
                "Vui lòng chụp lại ảnh rõ nét"
        );

        SellerRegistrationResponse response = adminSellerRegistrationService.reviewRegistration(adminId, regId, request);

        assertThat(response.status()).isEqualTo("REJECTED");
        assertThat(response.rejectionReason()).isEqualTo("Ảnh chụp CCCD bị mờ, không nhìn rõ số");
        assertThat(buyerUser.getRole()).isEqualTo("BUYER"); // Role remains BUYER

        verify(storeRepository, never()).save(any());
        verify(walletRepository, never()).save(any());
        verify(eventPublisher).publish(eq("SELLER_REGISTRATION"), eq(regId.toString()), eq("user.seller_registration_reviewed.v1"), any());
    }

    @Test
    @DisplayName("Admin reject registration without reason: throws validation exception")
    void reviewRegistration_rejectedWithoutReason_throwsException() {
        when(registrationRepository.findById(regId)).thenReturn(Optional.of(pendingReg));

        AdminReviewSellerRegistrationRequest request = new AdminReviewSellerRegistrationRequest(
                "REJECTED",
                null,
                "Note without reason"
        );

        assertThatThrownBy(() -> adminSellerRegistrationService.reviewRegistration(adminId, regId, request))
                .isInstanceOf(BusinessException.class)
                .matches(e -> ((BusinessException) e).getErrorCode() == UserErrorCode.USR_VALIDATION_FAILED);
    }
}

