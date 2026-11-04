package com.nexus.user.application.service;

import com.nexus.common.exception.BusinessException;
import com.nexus.user.application.dto.UserAddressRequest;
import com.nexus.user.application.dto.UserAddressResponse;
import com.nexus.user.application.port.UserRepository;
import com.nexus.user.domain.model.User;
import com.nexus.user.infrastructure.exception.UserErrorCode;
import com.nexus.user.infrastructure.persistence.UserAddressJpaEntity;
import com.nexus.user.infrastructure.persistence.UserAddressJpaRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Slf4j
@Service
@RequiredArgsConstructor
public class UserAddressServiceImpl implements UserAddressService {

    private static final int MAX_ADDRESSES_PER_USER = 20;

    private final UserAddressJpaRepository addressRepository;
    private final UserRepository userRepository;

    @Override
    @Transactional(readOnly = true)
    public List<UserAddressResponse> getAddresses(UUID userId) {
        return addressRepository.findByUserIdOrderByIsDefaultDescCreatedAtDesc(userId)
                .stream()
                .map(this::toResponse)
                .toList();
    }

    @Override
    @Transactional(readOnly = true)
    public UserAddressResponse getAddressById(UUID userId, UUID addressId) {
        UserAddressJpaEntity entity = addressRepository.findByIdAndUserId(addressId, userId)
                .orElseThrow(() -> new BusinessException(UserErrorCode.USR_ADDRESS_NOT_FOUND));
        return toResponse(entity);
    }

    @Override
    @Transactional
    public UserAddressResponse createAddress(UUID userId, UserAddressRequest request) {
        User user = userRepository.findByIdNotDeleted(userId)
                .orElseThrow(() -> new BusinessException(UserErrorCode.USR_USER_NOT_FOUND));

        long existingCount = addressRepository.countByUserId(userId);
        if (existingCount >= MAX_ADDRESSES_PER_USER) {
            throw new BusinessException(UserErrorCode.USR_ADDRESS_LIMIT_EXCEEDED);
        }

        validateCoordinates(request.latitude(), request.longitude());

        boolean makeDefault = (existingCount == 0) || Boolean.TRUE.equals(request.isDefault());
        if (makeDefault && existingCount > 0) {
            addressRepository.clearDefaultForUser(userId);
        }

        String label = cleanOrDefault(request.label(), "Home");
        String recipientName = request.recipientName().trim();
        String phoneNumber = cleanPhone(request.phoneNumber());
        String province = request.province().trim();
        String ward = cleanOrNull(request.ward());
        String streetAddress = request.streetAddress().trim();
        String country = cleanOrDefault(request.country(), "Vietnam");
        String fullAddress = buildFullAddress(request.fullAddress(), streetAddress, ward, province, country);

        UserAddressJpaEntity entity = UserAddressJpaEntity.builder()
                .userId(userId)
                .label(label)
                .recipientName(recipientName)
                .phoneNumber(phoneNumber)
                .province(province)
                .ward(ward)
                .streetAddress(streetAddress)
                .fullAddress(fullAddress)
                .country(country)
                .deliveryNotes(cleanOrNull(request.deliveryNotes()))
                .latitude(scaleCoordinate(request.latitude()))
                .longitude(scaleCoordinate(request.longitude()))
                .providerPlaceId(cleanOrNull(request.providerPlaceId()))
                .mapProvider(cleanOrDefault(request.mapProvider(), "GOONG").toUpperCase())
                .isDefault(makeDefault)
                .build();

        UserAddressJpaEntity saved = addressRepository.save(entity);

        if (makeDefault) {
            syncPrimaryUserAddress(user, saved.getFullAddress());
        }

        log.info("Created shipping address {} for user {} (default={})", saved.getId(), userId, saved.getIsDefault());
        return toResponse(saved);
    }

    @Override
    @Transactional
    public UserAddressResponse updateAddress(UUID userId, UUID addressId, UserAddressRequest request) {
        User user = userRepository.findByIdNotDeleted(userId)
                .orElseThrow(() -> new BusinessException(UserErrorCode.USR_USER_NOT_FOUND));

        UserAddressJpaEntity entity = addressRepository.findByIdAndUserId(addressId, userId)
                .orElseThrow(() -> new BusinessException(UserErrorCode.USR_ADDRESS_NOT_FOUND));

        validateCoordinates(request.latitude(), request.longitude());

        boolean wasDefault = Boolean.TRUE.equals(entity.getIsDefault());
        boolean wantDefault = request.isDefault() != null ? request.isDefault() : wasDefault;

        if (wantDefault && !wasDefault) {
            addressRepository.clearDefaultForUser(userId);
            // Reload entity in case clearDefaultForUser cleared persistence context
            entity = addressRepository.findByIdAndUserId(addressId, userId)
                    .orElseThrow(() -> new BusinessException(UserErrorCode.USR_ADDRESS_NOT_FOUND));
        }

        String label = cleanOrDefault(request.label(), entity.getLabel());
        String recipientName = request.recipientName().trim();
        String phoneNumber = cleanPhone(request.phoneNumber());
        String province = request.province().trim();
        String ward = cleanOrNull(request.ward());
        String streetAddress = request.streetAddress().trim();
        String country = cleanOrDefault(request.country(), entity.getCountry());
        String fullAddress = buildFullAddress(request.fullAddress(), streetAddress, ward, province, country);

        entity.setLabel(label);
        entity.setRecipientName(recipientName);
        entity.setPhoneNumber(phoneNumber);
        entity.setProvince(province);
        entity.setWard(ward);
        entity.setStreetAddress(streetAddress);
        entity.setFullAddress(fullAddress);
        entity.setCountry(country);
        entity.setDeliveryNotes(cleanOrNull(request.deliveryNotes()));
        entity.setLatitude(scaleCoordinate(request.latitude()));
        entity.setLongitude(scaleCoordinate(request.longitude()));
        entity.setProviderPlaceId(cleanOrNull(request.providerPlaceId()));
        if (request.mapProvider() != null && !request.mapProvider().isBlank()) {
            entity.setMapProvider(request.mapProvider().trim().toUpperCase());
        }
        entity.setIsDefault(wantDefault || wasDefault);

        UserAddressJpaEntity saved = addressRepository.save(entity);

        if (Boolean.TRUE.equals(saved.getIsDefault())) {
            syncPrimaryUserAddress(user, saved.getFullAddress());
        }

        log.info("Updated shipping address {} for user {}", saved.getId(), userId);
        return toResponse(saved);
    }

    @Override
    @Transactional
    public UserAddressResponse setDefaultAddress(UUID userId, UUID addressId) {
        User user = userRepository.findByIdNotDeleted(userId)
                .orElseThrow(() -> new BusinessException(UserErrorCode.USR_USER_NOT_FOUND));

        UserAddressJpaEntity target = addressRepository.findByIdAndUserId(addressId, userId)
                .orElseThrow(() -> new BusinessException(UserErrorCode.USR_ADDRESS_NOT_FOUND));

        if (!Boolean.TRUE.equals(target.getIsDefault())) {
            addressRepository.clearDefaultForUser(userId);
            target = addressRepository.findByIdAndUserId(addressId, userId)
                    .orElseThrow(() -> new BusinessException(UserErrorCode.USR_ADDRESS_NOT_FOUND));
            target.setIsDefault(true);
            target = addressRepository.save(target);
        }

        syncPrimaryUserAddress(user, target.getFullAddress());
        log.info("Set shipping address {} as default for user {}", addressId, userId);
        return toResponse(target);
    }

    @Override
    @Transactional
    public void deleteAddress(UUID userId, UUID addressId) {
        User user = userRepository.findByIdNotDeleted(userId)
                .orElseThrow(() -> new BusinessException(UserErrorCode.USR_USER_NOT_FOUND));

        UserAddressJpaEntity target = addressRepository.findByIdAndUserId(addressId, userId)
                .orElseThrow(() -> new BusinessException(UserErrorCode.USR_ADDRESS_NOT_FOUND));

        boolean wasDefault = Boolean.TRUE.equals(target.getIsDefault());
        addressRepository.delete(target);
        addressRepository.flush();

        if (wasDefault) {
            Optional<UserAddressJpaEntity> nextCandidate = addressRepository.findFirstByUserIdOrderByCreatedAtDesc(userId);
            if (nextCandidate.isPresent()) {
                UserAddressJpaEntity promoted = nextCandidate.get();
                promoted.setIsDefault(true);
                addressRepository.save(promoted);
                syncPrimaryUserAddress(user, promoted.getFullAddress());
            }
        }

        log.info("Deleted shipping address {} for user {}", addressId, userId);
    }

    private void syncPrimaryUserAddress(User user, String fullAddress) {
        if (fullAddress == null || fullAddress.isBlank()) {
            return;
        }
        String truncated = fullAddress.length() > 255 ? fullAddress.substring(0, 255) : fullAddress;
        user.setAddress(truncated);
        userRepository.save(user);
    }

    private void validateCoordinates(BigDecimal latitude, BigDecimal longitude) {
        if ((latitude == null) != (longitude == null)) {
            throw new BusinessException(UserErrorCode.USR_INVALID_COORDINATES,
                    "Both latitude and longitude must be provided together");
        }
        if (latitude != null) {
            if (latitude.compareTo(BigDecimal.valueOf(-90.0)) < 0 || latitude.compareTo(BigDecimal.valueOf(90.0)) > 0) {
                throw new BusinessException(UserErrorCode.USR_INVALID_COORDINATES);
            }
        }
        if (longitude != null) {
            if (longitude.compareTo(BigDecimal.valueOf(-180.0)) < 0 || longitude.compareTo(BigDecimal.valueOf(180.0)) > 0) {
                throw new BusinessException(UserErrorCode.USR_INVALID_COORDINATES);
            }
        }
    }

    private BigDecimal scaleCoordinate(BigDecimal coord) {
        return coord != null ? coord.setScale(7, RoundingMode.HALF_UP) : null;
    }

    private String buildFullAddress(String explicitFullAddress, String streetAddress, String ward, String province, String country) {
        if (explicitFullAddress != null && !explicitFullAddress.isBlank()) {
            String trimmed = explicitFullAddress.trim();
            return trimmed.length() > 500 ? trimmed.substring(0, 500) : trimmed;
        }
        List<String> parts = new ArrayList<>();
        if (streetAddress != null && !streetAddress.isBlank()) parts.add(streetAddress.trim());
        if (ward != null && !ward.isBlank()) parts.add(ward.trim());
        if (province != null && !province.isBlank()) parts.add(province.trim());
        if (country != null && !country.isBlank() && !"Vietnam".equalsIgnoreCase(country.trim())) {
            parts.add(country.trim());
        }
        String joined = String.join(", ", parts);
        return joined.length() > 500 ? joined.substring(0, 500) : joined;
    }

    private String cleanPhone(String phone) {
        if (phone == null) return "";
        String cleaned = phone.trim().replaceAll("[\\s\\-()./]", "");
        return cleaned.length() > 20 ? cleaned.substring(0, 20) : cleaned;
    }

    private String cleanOrDefault(String value, String fallback) {
        return (value != null && !value.isBlank()) ? value.trim() : fallback;
    }

    private String cleanOrNull(String value) {
        return (value != null && !value.isBlank()) ? value.trim() : null;
    }

    private UserAddressResponse toResponse(UserAddressJpaEntity entity) {
        return UserAddressResponse.builder()
                .id(entity.getId())
                .userId(entity.getUserId())
                .label(entity.getLabel())
                .recipientName(entity.getRecipientName())
                .phoneNumber(entity.getPhoneNumber())
                .province(entity.getProvince())
                .ward(entity.getWard())
                .streetAddress(entity.getStreetAddress())
                .fullAddress(entity.getFullAddress())
                .country(entity.getCountry())
                .deliveryNotes(entity.getDeliveryNotes())
                .latitude(entity.getLatitude())
                .longitude(entity.getLongitude())
                .providerPlaceId(entity.getProviderPlaceId())
                .mapProvider(entity.getMapProvider())
                .isDefault(entity.getIsDefault())
                .createdAt(entity.getCreatedAt())
                .updatedAt(entity.getUpdatedAt())
                .build();
    }
}

