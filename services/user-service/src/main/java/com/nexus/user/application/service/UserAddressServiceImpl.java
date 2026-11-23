package com.nexus.user.application.service;

import com.nexus.common.exception.BusinessException;
import com.nexus.user.application.dto.UserAddressRequest;
import com.nexus.user.application.dto.UserAddressResponse;
import com.nexus.user.application.port.UserRepository;
import com.nexus.user.domain.model.User;
import com.nexus.user.domain.model.address.*;
import com.nexus.user.domain.port.address.AddressVerificationService;
import com.nexus.user.infrastructure.address.GoogleCoordinateRetentionService;
import com.nexus.user.infrastructure.exception.UserErrorCode;
import com.nexus.user.infrastructure.persistence.UserAddressJpaEntity;
import com.nexus.user.infrastructure.persistence.UserAddressJpaRepository;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.*;

@Slf4j
@Service
public class UserAddressServiceImpl implements UserAddressService {

    private static final int MAX_ADDRESSES_PER_USER = 20;

    private final UserAddressJpaRepository addressRepository;
    private final UserRepository userRepository;
    private final AddressVerificationService addressVerificationService;
    private final GoogleCoordinateRetentionService retentionService;

    public UserAddressServiceImpl(
            UserAddressJpaRepository addressRepository,
            UserRepository userRepository,
            AddressVerificationService addressVerificationService
    ) {
        this(addressRepository, userRepository, addressVerificationService, null);
    }

    @Autowired
    public UserAddressServiceImpl(
            UserAddressJpaRepository addressRepository,
            UserRepository userRepository,
            AddressVerificationService addressVerificationService,
            @Autowired(required = false) GoogleCoordinateRetentionService retentionService
    ) {
        this.addressRepository = addressRepository;
        this.userRepository = userRepository;
        this.addressVerificationService = addressVerificationService;
        this.retentionService = retentionService;
    }

    @Override
    @Transactional(readOnly = true)
    public List<UserAddressResponse> getAddresses(UUID userId) {
        return addressRepository.findByUserIdOrderByIsDefaultDescCreatedAtDesc(userId)
                .stream()
                .map(this::toResponse)
                .toList();
    }

    @Override
    @Transactional
    public UserAddressResponse getAddressById(UUID userId, UUID addressId) {
        UserAddressJpaEntity entity = addressRepository.findByIdAndUserId(addressId, userId)
                .orElseThrow(() -> new BusinessException(UserErrorCode.USR_ADDRESS_NOT_FOUND));
        if (retentionService != null) {
            entity = retentionService.refreshOrExpireUserAddressOnUse(entity);
        }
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

        VerificationResult verification = addressVerificationService.enforceOrAudit(new AddressVerificationCommand(
                "USER_ADDRESS",
                null,
                userId,
                "CREATE",
                cleanOrNull(request.provinceCode()),
                request.province().trim(),
                cleanOrNull(request.wardCode()),
                cleanOrNull(request.ward()),
                request.streetAddress().trim(),
                cleanOrNull(request.addressDetail()),
                cleanOrNull(request.providerPlaceId()),
                scaleCoordinate(request.latitude()),
                scaleCoordinate(request.longitude()),
                cleanOrNull(request.verificationStatus()),
                request.verified(),
                cleanOrNull(request.verificationToken()),
                cleanOrDefault(request.country(), "Vietnam"),
                cleanOrNull(request.pinConfirmationToken())
        ));

        boolean makeDefault = (existingCount == 0) || Boolean.TRUE.equals(request.isDefault());
        if (makeDefault && existingCount > 0) {
            addressRepository.clearDefaultForUser(userId);
        }

        String label = cleanOrDefault(request.label(), "Home");
        String recipientName = request.recipientName().trim();
        String phoneNumber = cleanPhone(request.phoneNumber());
        String country = normalizeCountryDisplay(cleanOrDefault(request.country(), "Vietnam"));
        String addressType = cleanAddressType(request.addressType(), label);
        String addressDetail = cleanOrNull(request.addressDetail());

        ResolvedAddressEvidence resolved = resolveEffectiveEvidence(verification, request, addressDetail, country);

        UserAddressJpaEntity entity = UserAddressJpaEntity.builder()
                .userId(userId)
                .addressType(addressType)
                .label(label)
                .recipientName(recipientName)
                .phoneNumber(phoneNumber)
                .province(resolved.province())
                .ward(resolved.ward())
                .provinceCode(verification.provinceCode())
                .wardCode(verification.wardCode())
                .ghnProvinceId(verification.ghnProvinceId())
                .ghnWardId(verification.ghnWardId())
                .ghnMappingStatus(verification.ghnMappingStatus() != null ? verification.ghnMappingStatus().name() : GhnMappingStatus.UNMAPPED.name())
                .adminCatalogVersion(verification.catalogVersion())
                .streetAddress(resolved.streetAddress())
                .verifiedStreetAddress(verification.isVerified() ? verification.verifiedStreetAddress() : null)
                .addressDetail(addressDetail)
                .formattedAddress(verification.formattedAddress())
                .fullAddress(resolved.fullAddress())
                .country(country)
                .deliveryNotes(cleanOrNull(request.deliveryNotes()))
                .latitude(resolved.latitude())
                .longitude(resolved.longitude())
                .providerPlaceId(resolved.providerPlaceId())
                .mapProvider(resolvePersistedMapProvider(verification, resolved, request.mapProvider()))
                .verificationStatus(verification.status().name())
                .verificationProvider(verification.provider())
                .locationPrecision(verification.precision() != null ? verification.precision().name() : AddressPrecision.UNKNOWN.name())
                .spatialVerificationStatus(verification.spatialVerification() != null ? verification.spatialVerification().name() : SpatialVerificationState.NOT_AVAILABLE.name())
                .verifiedAt(verification.verifiedAt())
                .verificationFailureReason(verification.failureReason() != null ? verification.failureReason().name() : null)
                .verificationMetadata(verification.providerReference())
                .isDefault(makeDefault)
                .build();

        UserAddressJpaEntity saved = addressRepository.save(entity);

        if (makeDefault) {
            syncPrimaryUserAddress(user, saved.getFullAddress());
        }

        log.info("Created address {} for user {} (status={}, default={})",
                saved.getId(), userId, saved.getVerificationStatus(), saved.getIsDefault());
        return toResponse(saved);
    }

    @Override
    @Transactional
    public UserAddressResponse updateAddress(UUID userId, UUID addressId, UserAddressRequest request) {
        User user = userRepository.findByIdNotDeleted(userId)
                .orElseThrow(() -> new BusinessException(UserErrorCode.USR_USER_NOT_FOUND));

        UserAddressJpaEntity entity = addressRepository.findByIdAndUserId(addressId, userId)
                .orElseThrow(() -> new BusinessException(UserErrorCode.USR_ADDRESS_NOT_FOUND));

        if ("VERIFIED".equalsIgnoreCase(cleanOrNull(request.verificationStatus()))
                || ("PIN_CONFIRMED".equalsIgnoreCase(cleanOrNull(request.verificationStatus()))
                        && cleanOrNull(request.pinConfirmationToken()) == null)
                || Boolean.TRUE.equals(request.verified())) {
            throw new BusinessException(
                    UserErrorCode.USR_ADDRESS_VERIFICATION_TAMPERED,
                    "Client cannot set verificationStatus directly"
            );
        }

        validateCoordinates(request.latitude(), request.longitude());

        boolean locationChanged = isLocationChanged(entity, request);
        VerificationResult verification = null;

        if (locationChanged || cleanOrNull(request.pinConfirmationToken()) != null) {
            verification = addressVerificationService.enforceOrAudit(new AddressVerificationCommand(
                    "USER_ADDRESS",
                    addressId,
                    userId,
                    "UPDATE",
                    cleanOrNull(request.provinceCode()),
                    request.province().trim(),
                    cleanOrNull(request.wardCode()),
                    cleanOrNull(request.ward()),
                    request.streetAddress().trim(),
                    cleanOrNull(request.addressDetail()),
                    cleanOrNull(request.providerPlaceId()),
                    scaleCoordinate(request.latitude()),
                    scaleCoordinate(request.longitude()),
                    cleanOrNull(request.verificationStatus()),
                    request.verified(),
                    cleanOrNull(request.verificationToken()),
                    cleanOrDefault(request.country(), entity.getCountry()),
                    cleanOrNull(request.pinConfirmationToken())
            ));
        }

        boolean wasDefault = Boolean.TRUE.equals(entity.getIsDefault());
        boolean wantDefault = request.isDefault() != null ? request.isDefault() : wasDefault;

        if (wantDefault && !wasDefault) {
            addressRepository.clearDefaultForUser(userId);
            entity = addressRepository.findByIdAndUserId(addressId, userId)
                    .orElseThrow(() -> new BusinessException(UserErrorCode.USR_ADDRESS_NOT_FOUND));
        }

        String label = cleanOrDefault(request.label(), entity.getLabel());
        String recipientName = request.recipientName().trim();
        String phoneNumber = cleanPhone(request.phoneNumber());
        String country = normalizeCountryDisplay(cleanOrDefault(request.country(), entity.getCountry()));
        String addressDetail = cleanOrNull(request.addressDetail());

        entity.setLabel(label);
        entity.setAddressType(cleanAddressType(request.addressType(), label));
        entity.setRecipientName(recipientName);
        entity.setPhoneNumber(phoneNumber);
        entity.setCountry(country);
        entity.setDeliveryNotes(cleanOrNull(request.deliveryNotes()));
        entity.setAddressDetail(addressDetail);
        entity.setIsDefault(wantDefault || wasDefault);

        if ((locationChanged || cleanOrNull(request.pinConfirmationToken()) != null) && verification != null) {
            ResolvedAddressEvidence resolved = resolveEffectiveEvidence(verification, request, addressDetail, country);

            entity.setProvince(resolved.province());
            entity.setWard(resolved.ward());
            entity.setProvinceCode(verification.provinceCode());
            entity.setWardCode(verification.wardCode());
            entity.setGhnProvinceId(verification.ghnProvinceId());
            entity.setGhnWardId(verification.ghnWardId());
            entity.setGhnMappingStatus(verification.ghnMappingStatus() != null ? verification.ghnMappingStatus().name() : GhnMappingStatus.UNMAPPED.name());
            entity.setAdminCatalogVersion(verification.catalogVersion());
            entity.setStreetAddress(resolved.streetAddress());
            entity.setVerifiedStreetAddress(verification.isVerified() ? verification.verifiedStreetAddress() : null);
            entity.setFormattedAddress(verification.formattedAddress());
            entity.setFullAddress(resolved.fullAddress());
            entity.setLatitude(resolved.latitude());
            entity.setLongitude(resolved.longitude());
            entity.setProviderPlaceId(resolved.providerPlaceId());
            entity.setMapProvider(resolvePersistedMapProvider(verification, resolved, request.mapProvider()));
            // Note: even in SHADOW, changing location on an address without full verification resets to UNVERIFIED
            entity.setVerificationStatus(verification.status().name());
            entity.setVerificationProvider(verification.provider());
            entity.setLocationPrecision(verification.precision() != null ? verification.precision().name() : AddressPrecision.UNKNOWN.name());
            entity.setSpatialVerificationStatus(verification.spatialVerification() != null ? verification.spatialVerification().name() : SpatialVerificationState.NOT_AVAILABLE.name());
            entity.setVerifiedAt(verification.verifiedAt());
            entity.setVerificationFailureReason(verification.failureReason() != null ? verification.failureReason().name() : null);
            entity.setVerificationMetadata(verification.providerReference());
        } else {
            // Non-spatial metadata update (label, recipientName, phone, deliveryNotes, addressDetail, isDefault):
            // Preserve verification status/coordinates while deterministically recomputing fullAddress server-side.
            entity.setFullAddress(buildCanonicalFullAddress(
                    entity.getStreetAddress(), addressDetail, entity.getWard(), entity.getProvince(), country));
        }

        UserAddressJpaEntity saved = addressRepository.save(entity);

        if (Boolean.TRUE.equals(saved.getIsDefault())) {
            syncPrimaryUserAddress(user, saved.getFullAddress());
        }

        log.info("Updated address {} for user {} (locationChanged={}, status={})",
                saved.getId(), userId, locationChanged, saved.getVerificationStatus());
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

    private boolean isLocationChanged(UserAddressJpaEntity existing, UserAddressRequest request) {
        if (!Objects.equals(normalizeCompare(existing.getProvince()), normalizeCompare(request.province()))) {
            return true;
        }
        if (!Objects.equals(normalizeCompare(existing.getWard()), normalizeCompare(request.ward()))) {
            return true;
        }
        if (!Objects.equals(normalizeCompare(existing.getStreetAddress()), normalizeCompare(request.streetAddress()))) {
            return true;
        }
        if (request.provinceCode() != null && !request.provinceCode().isBlank()
                && !Objects.equals(cleanOrNull(existing.getProvinceCode()), cleanOrNull(request.provinceCode()))) {
            return true;
        }
        if (request.wardCode() != null && !request.wardCode().isBlank()
                && !Objects.equals(cleanOrNull(existing.getWardCode()), cleanOrNull(request.wardCode()))) {
            return true;
        }
        if (!Objects.equals(cleanOrNull(existing.getProviderPlaceId()), cleanOrNull(request.providerPlaceId()))) {
            return true;
        }
        BigDecimal reqLat = scaleCoordinate(request.latitude());
        BigDecimal reqLng = scaleCoordinate(request.longitude());
        if (reqLat != null && !coordsEqual(existing.getLatitude(), reqLat)) {
            return true;
        }
        if (reqLng != null && !coordsEqual(existing.getLongitude(), reqLng)) {
            return true;
        }
        if (cleanOrNull(request.verificationToken()) != null) {
            return true;
        }
        if (!Objects.equals(
                AddressNormalizationUtils.normalizeCountry(existing.getCountry()),
                AddressNormalizationUtils.normalizeCountry(cleanOrDefault(request.country(), existing.getCountry())))) {
            return true;
        }
        String reqDetail = cleanOrNull(request.addressDetail());
        if (reqDetail != null && !AddressDetailPolicy.isSafeOrEmpty(reqDetail)) {
            return true;
        }
        if (AddressVerificationStatus.VERIFIED.name().equalsIgnoreCase(existing.getVerificationStatus())
                && AddressDetailPolicy.classifyDetailChange(existing.getAddressDetail(), reqDetail)
                        == AddressDetailPolicy.SemanticCategory.LOCATION_CRITICAL) {
            return true;
        }
        // Google Maps Terms Section 3.2.3(b): refresh provider-derived coordinates older than 30 days on edit
        if (AddressVerificationStatus.VERIFIED.name().equalsIgnoreCase(existing.getVerificationStatus())
                && cleanOrNull(existing.getProviderPlaceId()) != null
                && existing.getVerifiedAt() != null
                && existing.getVerifiedAt().isBefore(java.time.Instant.now().minus(30, java.time.temporal.ChronoUnit.DAYS))) {
            return true;
        }
        return false;
    }

    private static boolean coordsEqual(BigDecimal a, BigDecimal b) {
        if (a == null && b == null) return true;
        if (a == null || b == null) return false;
        return a.compareTo(b) == 0;
    }

    private static String normalizeCompare(String val) {
        return val == null ? "" : val.trim().toLowerCase(Locale.ROOT);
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

    private String combineStreetAndDetail(String street, String detail) {
        if (detail == null || detail.isBlank()) return street;
        if (street == null || street.isBlank()) return detail;
        return detail.trim() + ", " + street.trim();
    }

    private record ResolvedAddressEvidence(
            String province,
            String ward,
            String streetAddress,
            String fullAddress,
            BigDecimal latitude,
            BigDecimal longitude,
            String providerPlaceId
    ) {}

    /**
     * Resolves canonical destination fields from server verification results and prevents client
     * fullAddress spoofing or persistence of unverified coordinates/placeIds on validation failure.
     */
    private ResolvedAddressEvidence resolveEffectiveEvidence(
            VerificationResult verification,
            UserAddressRequest request,
            String addressDetail,
            String normalizedCountry
    ) {
        String province = verification.provinceName() != null ? verification.provinceName() : request.province().trim();
        String ward = verification.wardName() != null ? verification.wardName() : cleanOrNull(request.ward());
        String streetAddress = verification.isVerified() && verification.verifiedStreetAddress() != null
                ? verification.verifiedStreetAddress()
                : request.streetAddress().trim();
        String fullAddress = buildCanonicalFullAddress(streetAddress, addressDetail, ward, province, normalizedCountry);

        boolean retainShadowCoordsOnOutage = !verification.isAcceptedForWrite()
                && verification.failureReason() == AddressFailureReason.PROVIDER_UNAVAILABLE
                && cleanOrNull(request.providerPlaceId()) != null;
        BigDecimal effectiveLat = verification.isAcceptedForWrite()
                ? verification.latitude()
                : (retainShadowCoordsOnOutage ? scaleCoordinate(request.latitude()) : null);
        BigDecimal effectiveLng = verification.isAcceptedForWrite()
                ? verification.longitude()
                : (retainShadowCoordsOnOutage ? scaleCoordinate(request.longitude()) : null);
        String effectivePlaceId = verification.isAcceptedForWrite()
                ? verification.providerPlaceId()
                : (retainShadowCoordsOnOutage ? cleanOrNull(request.providerPlaceId()) : null);

        return new ResolvedAddressEvidence(
                province,
                ward,
                streetAddress,
                fullAddress,
                effectiveLat,
                effectiveLng,
                effectivePlaceId
        );
    }

    private String buildCanonicalFullAddress(
            String streetAddress,
            String addressDetail,
            String ward,
            String province,
            String country
    ) {
        String combinedStreet = combineStreetAndDetail(streetAddress, addressDetail);
        List<String> parts = new ArrayList<>();
        if (combinedStreet != null && !combinedStreet.isBlank()) parts.add(combinedStreet.trim());
        if (ward != null && !ward.isBlank()) parts.add(ward.trim());
        if (province != null && !province.isBlank()) parts.add(province.trim());
        if (country != null && !country.isBlank()
                && !"vietnam".equals(AddressNormalizationUtils.normalizeCountry(country))) {
            parts.add(country.trim());
        }
        String joined = String.join(", ", parts);
        return joined.length() > 500 ? joined.substring(0, 500) : joined;
    }

    private String normalizeCountryDisplay(String rawCountry) {
        if (rawCountry == null || rawCountry.isBlank()) {
            return "Vietnam";
        }
        if ("vietnam".equals(AddressNormalizationUtils.normalizeCountry(rawCountry))) {
            return "Vietnam";
        }
        return rawCountry.trim();
    }

    private String cleanAddressType(String explicitType, String label) {
        if ("PICKUP".equalsIgnoreCase(cleanOrNull(explicitType))) {
            return "PICKUP";
        }
        if ("SHIPPING".equalsIgnoreCase(cleanOrNull(explicitType))) {
            return "SHIPPING";
        }
        if (label != null && (label.toLowerCase(Locale.ROOT).contains("kho") || label.toLowerCase(Locale.ROOT).contains("pickup"))) {
            return "PICKUP";
        }
        return "SHIPPING";
    }

    private String cleanPhone(String phone) {
        if (phone == null) return "";
        String cleaned = phone.trim().replaceAll("[\\s\\-()./]", "");
        return cleaned.length() > 20 ? cleaned.substring(0, 20) : cleaned;
    }

    private String resolvePersistedMapProvider(
            VerificationResult verification,
            ResolvedAddressEvidence resolved,
            String rawRequestMapProvider
    ) {
        if (verification.isVerified() && verification.provider() != null && !verification.provider().isBlank()) {
            return verification.provider().trim().toUpperCase(Locale.ROOT);
        }
        if (verification.isPinConfirmed()) {
            String ref = verification.providerReference();
            // Small nudges (< 25m) around a Google-suggested anchor never prove independent user provenance
            int movedMeters = GoogleCoordinateRetentionService.parseAnchorDistanceMeters(ref);
            if (movedMeters < 25) {
                return GoogleCoordinateRetentionService.MAP_PROVIDER_GOOGLE_ANCHOR;
            }
            return GoogleCoordinateRetentionService.MAP_PROVIDER_USER_PIN;
        }
        if (resolved.providerPlaceId() != null) {
            return cleanOrDefault(rawRequestMapProvider, "GOOGLE_PLACES").toUpperCase(Locale.ROOT);
        }
        return cleanOrDefault(rawRequestMapProvider, "MANUAL").toUpperCase(Locale.ROOT);
    }

    private String cleanOrDefault(String value, String fallback) {
        return (value != null && !value.isBlank()) ? value.trim() : fallback;
    }

    private String cleanOrNull(String value) {
        return (value != null && !value.isBlank()) ? value.trim() : null;
    }

    private UserAddressResponse toResponse(UserAddressJpaEntity entity) {
        boolean redacted = retentionService != null && retentionService.isExpiredGoogleEntity(entity);
        return UserAddressResponse.builder()
                .id(entity.getId())
                .userId(entity.getUserId())
                .addressType(entity.getAddressType())
                .label(entity.getLabel())
                .recipientName(entity.getRecipientName())
                .phoneNumber(entity.getPhoneNumber())
                .province(entity.getProvince())
                .ward(entity.getWard())
                .provinceCode(entity.getProvinceCode())
                .wardCode(entity.getWardCode())
                .ghnProvinceId(entity.getGhnProvinceId())
                .ghnWardId(entity.getGhnWardId())
                .ghnMappingStatus(entity.getGhnMappingStatus())
                .adminCatalogVersion(entity.getAdminCatalogVersion())
                .streetAddress(entity.getStreetAddress())
                .verifiedStreetAddress(redacted ? null : entity.getVerifiedStreetAddress())
                .addressDetail(entity.getAddressDetail())
                .formattedAddress(redacted ? null : entity.getFormattedAddress())
                .fullAddress(entity.getFullAddress())
                .country(entity.getCountry())
                .deliveryNotes(entity.getDeliveryNotes())
                .latitude(redacted ? null : entity.getLatitude())
                .longitude(redacted ? null : entity.getLongitude())
                .providerPlaceId(entity.getProviderPlaceId())
                .mapProvider(entity.getMapProvider())
                .verificationStatus(redacted ? AddressVerificationStatus.UNVERIFIED.name() : entity.getVerificationStatus())
                .verificationProvider(entity.getVerificationProvider())
                .locationPrecision(redacted ? AddressPrecision.UNKNOWN.name() : entity.getLocationPrecision())
                .spatialVerificationStatus(entity.getSpatialVerificationStatus())
                .verifiedAt(redacted ? null : entity.getVerifiedAt())
                .verificationFailureReason(redacted ? GoogleCoordinateRetentionService.FAILURE_RETENTION_EXPIRED : entity.getVerificationFailureReason())
                .isDefault(entity.getIsDefault())
                .createdAt(entity.getCreatedAt())
                .updatedAt(entity.getUpdatedAt())
                .build();
    }
}
