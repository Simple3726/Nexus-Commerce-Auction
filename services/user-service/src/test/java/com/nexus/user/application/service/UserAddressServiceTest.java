package com.nexus.user.application.service;

import com.nexus.common.exception.BusinessException;
import com.nexus.user.application.dto.UserAddressRequest;
import com.nexus.user.application.dto.UserAddressResponse;
import com.nexus.user.application.port.UserRepository;
import com.nexus.user.domain.model.User;
import com.nexus.user.domain.model.address.AddressVerificationMode;
import com.nexus.user.domain.port.address.AddressSuggestionProvider;
import com.nexus.user.domain.port.address.AddressVerificationService;
import com.nexus.user.infrastructure.address.*;
import com.nexus.user.infrastructure.exception.UserErrorCode;
import com.nexus.user.infrastructure.persistence.UserAddressJpaEntity;
import com.nexus.user.infrastructure.persistence.UserAddressJpaRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class UserAddressServiceTest {

    @Mock
    private UserAddressJpaRepository addressRepository;

    @Mock
    private UserRepository userRepository;

    private UserAddressServiceImpl userAddressService;

    private UUID userId;
    private User sampleUser;

    @BeforeEach
    void setUp() {
        AddressVerificationProperties props = new AddressVerificationProperties();
        props.setMode(AddressVerificationMode.SHADOW);
        AddressSuggestionProvider unavailableProvider = new GooglePlacesAddressProvider(props, new VersionedAdministrativeDivisionCatalog());
        AddressVerificationService verificationService = new AddressVerificationServiceImpl(
                props,
                unavailableProvider,
                new VersionedAdministrativeDivisionCatalog(),
                new UnavailableSpatialBoundaryChecker(),
                null
        );
        userAddressService = new UserAddressServiceImpl(addressRepository, userRepository, verificationService);

        userId = UUID.randomUUID();
        sampleUser = User.builder()
                .id(userId)
                .fullName("Nguyen Van A")
                .email("a@nexus.com")
                .phone("0987654321")
                .role("BUYER")
                .status("ACTIVE")
                .active(true)
                .build();
    }

    @Test
    @DisplayName("First address created for a user is automatically marked as default and syncs users.address")
    void createFirstAddress_AutomaticallyDefault() {
        when(userRepository.findByIdNotDeleted(userId)).thenReturn(Optional.of(sampleUser));
        when(addressRepository.countByUserId(userId)).thenReturn(0L);
        when(addressRepository.save(any(UserAddressJpaEntity.class))).thenAnswer(inv -> {
            UserAddressJpaEntity e = inv.getArgument(0);
            e.setId(UUID.randomUUID());
            e.setCreatedAt(Instant.now());
            e.setUpdatedAt(Instant.now());
            return e;
        });

        UserAddressRequest req = new UserAddressRequest(
                "Home",
                "Nguyen Van A",
                "0987 654 321",
                "Thành phố Hồ Chí Minh",
                "Phường Bến Thành",
                "123 Đường Lê Lợi",
                null,
                "Vietnam",
                "Giao giờ hành chính",
                BigDecimal.valueOf(10.7769),
                BigDecimal.valueOf(106.7009),
                "goong-place-123",
                "GOONG",
                false
        );

        UserAddressResponse res = userAddressService.createAddress(userId, req);

        assertNotNull(res.id());
        assertTrue(res.isDefault());
        assertEquals("123 Đường Lê Lợi, Phường Bến Thành, Thành phố Hồ Chí Minh", res.fullAddress());
        assertEquals(new BigDecimal("10.7769000"), res.latitude());
        assertEquals(new BigDecimal("106.7009000"), res.longitude());
        verify(userRepository, times(1)).save(sampleUser);
        assertEquals("123 Đường Lê Lợi, Phường Bến Thành, Thành phố Hồ Chí Minh", sampleUser.getAddress());
    }

    @Test
    @DisplayName("Creating address with only latitude and missing longitude throws USR_INVALID_COORDINATES")
    void createAddress_MissingLongitude_ThrowsException() {
        when(userRepository.findByIdNotDeleted(userId)).thenReturn(Optional.of(sampleUser));
        when(addressRepository.countByUserId(userId)).thenReturn(1L);

        UserAddressRequest req = new UserAddressRequest(
                "Office",
                "Nguyen Van A",
                "0987654321",
                "Thành phố Hồ Chí Minh",
                "Phường Bến Nghé",
                "68 Nguyễn Huệ",
                null,
                "Vietnam",
                null,
                BigDecimal.valueOf(10.7743),
                null,
                null,
                "GOONG",
                false
        );

        BusinessException ex = assertThrows(BusinessException.class,
                () -> userAddressService.createAddress(userId, req));
        assertEquals(UserErrorCode.USR_INVALID_COORDINATES.code(), ex.getErrorCode().code());
    }

    @Test
    @DisplayName("Deleting default address promotes the most recent remaining address to default")
    void deleteDefaultAddress_PromotesRemainingAddress() {
        UUID defaultAddrId = UUID.randomUUID();
        UUID remainingAddrId = UUID.randomUUID();

        UserAddressJpaEntity defaultEntity = UserAddressJpaEntity.builder()
                .id(defaultAddrId)
                .userId(userId)
                .isDefault(true)
                .fullAddress("Old Default Address")
                .build();

        UserAddressJpaEntity remainingEntity = UserAddressJpaEntity.builder()
                .id(remainingAddrId)
                .userId(userId)
                .isDefault(false)
                .fullAddress("New Promoted Default Address")
                .build();

        when(userRepository.findByIdNotDeleted(userId)).thenReturn(Optional.of(sampleUser));
        when(addressRepository.findByIdAndUserId(defaultAddrId, userId)).thenReturn(Optional.of(defaultEntity));
        when(addressRepository.findFirstByUserIdOrderByCreatedAtDesc(userId)).thenReturn(Optional.of(remainingEntity));

        userAddressService.deleteAddress(userId, defaultAddrId);

        assertTrue(remainingEntity.getIsDefault());
        verify(addressRepository).save(remainingEntity);
        assertEquals("New Promoted Default Address", sampleUser.getAddress());
    }

    @Test
    @DisplayName("Setting default address clears old default and updates user profile address")
    void setDefaultAddress_Success() {
        UUID addrId = UUID.randomUUID();
        UserAddressJpaEntity entity = UserAddressJpaEntity.builder()
                .id(addrId)
                .userId(userId)
                .label("Warehouse")
                .recipientName("Nguyen Van A")
                .phoneNumber("0987654321")
                .province("Thành phố Hà Nội")
                .ward("Phường Hàng Trống")
                .streetAddress("Số 1 Đinh Tiên Hoàng")
                .fullAddress("Số 1 Đinh Tiên Hoàng, Phường Hàng Trống, Thành phố Hà Nội")
                .country("Vietnam")
                .isDefault(false)
                .build();

        when(userRepository.findByIdNotDeleted(userId)).thenReturn(Optional.of(sampleUser));
        when(addressRepository.findByIdAndUserId(addrId, userId)).thenReturn(Optional.of(entity));
        when(addressRepository.save(any(UserAddressJpaEntity.class))).thenAnswer(inv -> inv.getArgument(0));

        UserAddressResponse res = userAddressService.setDefaultAddress(userId, addrId);

        verify(addressRepository, times(1)).clearDefaultForUser(userId);
        assertTrue(res.isDefault());
        assertEquals("Số 1 Đinh Tiên Hoàng, Phường Hàng Trống, Thành phố Hà Nội", sampleUser.getAddress());
    }
}

