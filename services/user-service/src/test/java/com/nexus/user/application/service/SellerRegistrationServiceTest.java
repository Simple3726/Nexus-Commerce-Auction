package com.nexus.user.application.service;

import com.nexus.common.exception.BusinessException;
import com.nexus.user.application.dto.CheckSlugResponse;
import com.nexus.user.application.dto.SellerRegistrationResponse;
import com.nexus.user.application.dto.SubmitSellerRegistrationRequest;
import com.nexus.user.application.dto.TaxVerificationResult;
import com.nexus.user.application.port.DomainEventPublisher;
import com.nexus.user.application.port.TaxLookupPort;
import com.nexus.user.application.port.UserRepository;
import com.nexus.user.domain.model.User;
import com.nexus.user.domain.model.address.AddressVerificationMode;
import com.nexus.user.infrastructure.address.*;
import com.nexus.user.infrastructure.exception.UserErrorCode;
import com.nexus.user.infrastructure.persistence.SellerRegistrationJpaEntity;
import com.nexus.user.infrastructure.persistence.SellerRegistrationJpaRepository;
import com.nexus.user.infrastructure.persistence.StoreJpaRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.time.Instant;
import java.time.LocalDate;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class SellerRegistrationServiceTest {

    @Mock
    private SellerRegistrationJpaRepository registrationRepository;

    @Mock
    private StoreJpaRepository storeRepository;

    @Mock
    private UserRepository userRepository;

    @Mock
    private TaxLookupPort taxLookupPort;

    @Mock
    private DomainEventPublisher eventPublisher;

    private SellerRegistrationServiceImpl sellerRegistrationService;

    private UUID userId;
    private User testUser;
    private SubmitSellerRegistrationRequest validRequest;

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
        sellerRegistrationService = new SellerRegistrationServiceImpl(
                registrationRepository,
                storeRepository,
                userRepository,
                taxLookupPort,
                eventPublisher,
                verificationService
        );

        userId = UUID.randomUUID();
        testUser = User.builder()
                .id(userId)
                .email("buyer@nexus.com")
                .fullName("Nguyen Van A")
                .phone("0901234567")
                .role("BUYER")
                .active(true)
                .build();

        validRequest = new SubmitSellerRegistrationRequest(
                "Nexus Tech Store",
                "nexus-tech-store",
                "Chuyên đồ công nghệ chính hãng",
                "https://cdn.nexus.com/logo.png",
                "https://cdn.nexus.com/banner.png",
                "contact@nexustech.vn",
                "0909999999",
                "123 Nguyen Trai",
                "Ha Noi",
                "Thanh Xuan",
                "Khuong Trung",
                "Nguyen Van A",
                "001200000001",
                LocalDate.of(2020, 1, 1),
                "Cuc Canh sat QLHC ve TTXH",
                "https://cdn.nexus.com/cccd-front.jpg",
                "https://cdn.nexus.com/cccd-back.jpg",
                "https://cdn.nexus.com/selfie.jpg",
                "INDIVIDUAL",
                "0101248141",
                "CONG TY CO PHAN CONG NGHE NEXUS",
                "Ha Noi",
                null,
                "VCB",
                "1234567890",
                "NGUYEN VAN A",
                true
        );
    }

    @Test
    @DisplayName("Submit registration: Success flow creates entity, queries VietQR, publishes event")
    void submitRegistration_success() {
        when(userRepository.findById(userId)).thenReturn(Optional.of(testUser));
        when(storeRepository.existsBySellerId(userId)).thenReturn(false);
        when(registrationRepository.existsByUserIdAndStatusIn(eq(userId), any())).thenReturn(false);
        when(storeRepository.existsBySlug("nexus-tech-store")).thenReturn(false);
        when(taxLookupPort.verifyTaxCode("0101248141")).thenReturn(
                new TaxVerificationResult("0101248141", "CONG TY NEXUS", null, "Ha Noi", true, "OK")
        );

        SellerRegistrationJpaEntity savedEntity = SellerRegistrationJpaEntity.builder()
                .id(UUID.randomUUID())
                .userId(userId)
                .storeName(validRequest.storeName())
                .storeSlug(validRequest.storeSlug())
                .taxCode(validRequest.taxCode())
                .status("PENDING_APPROVAL")
                .vietqrTaxMatched(true)
                .vietqrLookupStatus("MATCHED")
                .termsAccepted(true)
                .createdAt(Instant.now())
                .updatedAt(Instant.now())
                .build();
        when(registrationRepository.save(any(SellerRegistrationJpaEntity.class))).thenReturn(savedEntity);

        SellerRegistrationResponse response = sellerRegistrationService.submitRegistration(userId, validRequest);

        assertThat(response).isNotNull();
        assertThat(response.storeName()).isEqualTo("Nexus Tech Store");
        assertThat(response.status()).isEqualTo("PENDING_APPROVAL");
        assertThat(response.vietqrTaxMatched()).isTrue();

        verify(eventPublisher).publish(eq("SELLER_REGISTRATION"), eq(savedEntity.getId().toString()), eq("user.seller_registration_submitted.v1"), any());
    }

    @Test
    @DisplayName("Submit registration: Throws conflict if user already owns active store")
    void submitRegistration_userAlreadyHasStore_throwsConflict() {
        when(userRepository.findById(userId)).thenReturn(Optional.of(testUser));
        when(storeRepository.existsBySellerId(userId)).thenReturn(true);

        assertThatThrownBy(() -> sellerRegistrationService.submitRegistration(userId, validRequest))
                .isInstanceOf(BusinessException.class)
                .matches(e -> ((BusinessException) e).getErrorCode() == UserErrorCode.USR_STORE_ALREADY_EXISTS);

        verify(registrationRepository, never()).save(any());
    }

    @Test
    @DisplayName("Submit registration: Throws conflict if store slug is already taken")
    void submitRegistration_slugAlreadyExists_throwsConflict() {
        when(userRepository.findById(userId)).thenReturn(Optional.of(testUser));
        when(storeRepository.existsBySellerId(userId)).thenReturn(false);
        when(registrationRepository.existsByUserIdAndStatusIn(eq(userId), any())).thenReturn(false);
        when(storeRepository.existsBySlug("nexus-tech-store")).thenReturn(true);

        assertThatThrownBy(() -> sellerRegistrationService.submitRegistration(userId, validRequest))
                .isInstanceOf(BusinessException.class)
                .matches(e -> ((BusinessException) e).getErrorCode() == UserErrorCode.USR_STORE_SLUG_ALREADY_EXISTS);

        verify(registrationRepository, never()).save(any());
    }

    @Test
    @DisplayName("Check slug availability: returns true if slug is free, false if taken")
    void checkSlugAvailability() {
        when(storeRepository.existsBySlug("available-slug")).thenReturn(false);
        when(storeRepository.existsBySlug("taken-slug")).thenReturn(true);

        CheckSlugResponse freeRes = sellerRegistrationService.checkSlugAvailability("available-slug");
        assertThat(freeRes.available()).isTrue();

        CheckSlugResponse takenRes = sellerRegistrationService.checkSlugAvailability("taken-slug");
        assertThat(takenRes.available()).isFalse();
    }
}

