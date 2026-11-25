package com.nexus.user.address;

import com.nexus.common.exception.BusinessException;
import com.nexus.user.domain.model.address.*;
import com.nexus.user.infrastructure.address.*;
import com.nexus.user.infrastructure.exception.UserErrorCode;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;

class AddressVerificationServiceImplTest {

    private AddressVerificationProperties properties;
    private FakeDeterministicAddressSuggestionProvider fakeProvider;
    private VersionedAdministrativeDivisionCatalog catalog;
    private AddressVerificationServiceImpl service;

    @BeforeEach
    void setUp() {
        properties = new AddressVerificationProperties();
        properties.setMode(AddressVerificationMode.ENFORCE);
        fakeProvider = new FakeDeterministicAddressSuggestionProvider();
        catalog = new VersionedAdministrativeDivisionCatalog();
        service = new AddressVerificationServiceImpl(
                properties,
                fakeProvider,
                catalog,
                new UnavailableSpatialBoundaryChecker(),
                null
        );
    }

    @Test
    @DisplayName("Valid ROOFTOP suggestion inside selected 2-level Province & Ward verifies cleanly with spatial=NOT_AVAILABLE and UNMAPPED GHN until synced")
    void verify_validAddressInCorrectWardAndProvince_returnsVerified() {
        AddressVerificationCommand cmd = new AddressVerificationCommand(
                "USER_ADDRESS", null, UUID.randomUUID(), "CREATE",
                "VN-79", "Thành phố Hồ Chí Minh",
                "VN-79-26743", "Phường Bến Thành",
                "123 Đường Lê Lợi", "Tầng 5",
                "fake-hcm-ben-thanh-123",
                null, null, null, null
        );

        VerificationResult result = service.enforceOrAudit(cmd);

        assertEquals(AddressVerificationStatus.VERIFIED, result.status());
        assertEquals("VN-79", result.provinceCode());
        assertEquals("VN-79-26743", result.wardCode());
        assertNull(result.ghnProvinceId());
        assertNull(result.ghnWardId());
        assertEquals(GhnMappingStatus.UNMAPPED, result.ghnMappingStatus());
        assertEquals(AddressPrecision.ROOFTOP, result.precision());
        assertEquals(SpatialVerificationState.NOT_AVAILABLE, result.spatialVerification());
        assertNotNull(result.verifiedAt());
        assertNull(result.failureReason());
    }

    @Test
    @DisplayName("Place in Phuong Sai Gon rejected with USR_ADDRESS_OUT_OF_WARD_BOUNDARY when user selects Phuong Ben Thanh")
    void verify_wrongWard_rejectsOutOfWard() {
        AddressVerificationCommand cmd = new AddressVerificationCommand(
                "USER_ADDRESS", null, UUID.randomUUID(), "CREATE",
                "VN-79", "Thành phố Hồ Chí Minh",
                "VN-79-26743", "Phường Bến Thành",
                "68 Đường Nguyễn Huệ", null,
                "fake-hcm-ben-nghe-68",
                null, null, null, null
        );

        BusinessException ex = assertThrows(BusinessException.class, () -> service.enforceOrAudit(cmd));
        assertEquals(UserErrorCode.USR_ADDRESS_OUT_OF_WARD_BOUNDARY, ex.getErrorCode());
    }

    @Test
    @DisplayName("Place in Ha Noi rejected with USR_ADDRESS_PROVINCE_MISMATCH when user selects TP.HCM")
    void verify_wrongProvince_rejectsProvinceMismatch() {
        AddressVerificationCommand cmd = new AddressVerificationCommand(
                "USER_ADDRESS", null, UUID.randomUUID(), "CREATE",
                "VN-79", "Thành phố Hồ Chí Minh",
                "VN-79-26743", "Phường Bến Thành",
                "15 Phố Tràng Tiền", null,
                "fake-hn-trang-tien-15",
                null, null, null, null
        );

        BusinessException ex = assertThrows(BusinessException.class, () -> service.enforceOrAudit(cmd));
        assertEquals(UserErrorCode.USR_ADDRESS_PROVINCE_MISMATCH, ex.getErrorCode());
    }

    @Test
    @DisplayName("Legacy 63-province name removed under 2-level catalog is rejected instead of using 63-province fallback")
    void verify_legacyProvinceOutsideCatalog_rejectsProvinceMismatch() {
        AddressVerificationCommand cmd = new AddressVerificationCommand(
                "USER_ADDRESS", null, UUID.randomUUID(), "CREATE",
                null, "Tỉnh Bình Phước",
                null, "Phường Tân Phú",
                "10 Quốc lộ 14", null,
                "fake-hcm-ben-thanh-123",
                null, null, null, null
        );

        BusinessException ex = assertThrows(BusinessException.class, () -> service.enforceOrAudit(cmd));
        assertEquals(UserErrorCode.USR_ADDRESS_PROVINCE_MISMATCH, ex.getErrorCode());
    }

    @Test
    @DisplayName("Unknown placeId fails with USR_ADDRESS_PLACE_NOT_FOUND")
    void verify_placeNotFound_rejects() {
        AddressVerificationCommand cmd = new AddressVerificationCommand(
                "USER_ADDRESS", null, UUID.randomUUID(), "CREATE",
                "VN-79", "Thành phố Hồ Chí Minh",
                "VN-79-26743", "Phường Bến Thành",
                "999 Nowhere Street", null,
                "non-existent-place-id",
                null, null, null, null
        );

        BusinessException ex = assertThrows(BusinessException.class, () -> service.enforceOrAudit(cmd));
        assertEquals(UserErrorCode.USR_ADDRESS_PLACE_NOT_FOUND, ex.getErrorCode());
    }

    @Test
    @DisplayName("Low precision (STREET / non-authoritative curated) is rejected with USR_ADDRESS_PRECISION_TOO_LOW")
    void verify_lowPrecisionAndNonAuthoritative_rejects() {
        AddressVerificationCommand lowPrec = new AddressVerificationCommand(
                "USER_ADDRESS", null, UUID.randomUUID(), "CREATE",
                "VN-79", "Thành phố Hồ Chí Minh",
                "VN-79-26743", "Phường Bến Thành",
                "Đường Lê Lợi", null,
                "fake-low-precision-street",
                null, null, null, null
        );
        BusinessException ex1 = assertThrows(BusinessException.class, () -> service.enforceOrAudit(lowPrec));
        assertEquals(UserErrorCode.USR_ADDRESS_PRECISION_TOO_LOW, ex1.getErrorCode());

        AddressVerificationCommand nonAuth = new AddressVerificationCommand(
                "USER_ADDRESS", null, UUID.randomUUID(), "CREATE",
                "VN-79", "Thành phố Hồ Chí Minh",
                "VN-79-26743", "Phường Bến Thành",
                "123 Đường Lê Lợi", null,
                "fake-non-authoritative",
                null, null, null, null
        );
        BusinessException ex2 = assertThrows(BusinessException.class, () -> service.enforceOrAudit(nonAuth));
        assertEquals(UserErrorCode.USR_ADDRESS_PRECISION_TOO_LOW, ex2.getErrorCode());
    }

    @Test
    @DisplayName("Editing streetAddress after selecting suggestion invalidates verification and requires re-selection")
    void verify_editedStreetAfterSuggestion_requiresReSelection() {
        AddressVerificationCommand cmd = new AddressVerificationCommand(
                "USER_ADDRESS", null, UUID.randomUUID(), "CREATE",
                "VN-79", "Thành phố Hồ Chí Minh",
                "VN-79-26743", "Phường Bến Thành",
                "999 Đường Tự Nhập Tay", null,
                "fake-hcm-ben-thanh-123",
                null, null, null, null
        );

        BusinessException ex = assertThrows(BusinessException.class, () -> service.enforceOrAudit(cmd));
        assertEquals(UserErrorCode.USR_ADDRESS_SUGGESTION_REQUIRED, ex.getErrorCode());
    }

    @Test
    @DisplayName("Client spoofing verificationStatus=VERIFIED or mismatched coordinates throws USR_ADDRESS_VERIFICATION_TAMPERED")
    void verify_clientTampering_throwsTampered() {
        AddressVerificationCommand spoofStatus = new AddressVerificationCommand(
                "USER_ADDRESS", null, UUID.randomUUID(), "CREATE",
                "VN-79", "Thành phố Hồ Chí Minh",
                "VN-79-26743", "Phường Bến Thành",
                "123 Đường Lê Lợi", null,
                "fake-hcm-ben-thanh-123",
                null, null, "VERIFIED", true
        );
        BusinessException ex1 = assertThrows(BusinessException.class, () -> service.enforceOrAudit(spoofStatus));
        assertEquals(UserErrorCode.USR_ADDRESS_VERIFICATION_TAMPERED, ex1.getErrorCode());

        // Even in SHADOW mode, client spoofing VERIFIED is rejected
        properties.setMode(AddressVerificationMode.SHADOW);
        assertThrows(BusinessException.class, () -> service.enforceOrAudit(spoofStatus));

        properties.setMode(AddressVerificationMode.ENFORCE);
        AddressVerificationCommand spoofCoords = new AddressVerificationCommand(
                "USER_ADDRESS", null, UUID.randomUUID(), "CREATE",
                "VN-79", "Thành phố Hồ Chí Minh",
                "VN-79-26743", "Phường Bến Thành",
                "123 Đường Lê Lợi", null,
                "fake-hcm-ben-thanh-123",
                new BigDecimal("21.0285000"), new BigDecimal("105.8544000"), null, null
        );
        BusinessException ex2 = assertThrows(BusinessException.class, () -> service.enforceOrAudit(spoofCoords));
        assertEquals(UserErrorCode.USR_ADDRESS_VERIFICATION_TAMPERED, ex2.getErrorCode());
    }

    @Test
    @DisplayName("Provider unavailable fails closed in ENFORCE and records UNVERIFIED in SHADOW")
    void verify_providerUnavailable_failsClosedInEnforceAndLogsUnverifiedInShadow() {
        fakeProvider.setAvailable(false);
        AddressVerificationCommand cmd = new AddressVerificationCommand(
                "USER_ADDRESS", null, UUID.randomUUID(), "CREATE",
                "VN-79", "Thành phố Hồ Chí Minh",
                "VN-79-26743", "Phường Bến Thành",
                "123 Đường Lê Lợi", null,
                "fake-hcm-ben-thanh-123",
                null, null, null, null
        );

        BusinessException ex = assertThrows(BusinessException.class, () -> service.enforceOrAudit(cmd));
        assertEquals(UserErrorCode.USR_ADDRESS_PROVIDER_UNAVAILABLE, ex.getErrorCode());

        properties.setMode(AddressVerificationMode.SHADOW);
        VerificationResult shadowResult = service.enforceOrAudit(cmd);
        assertEquals(AddressVerificationStatus.UNVERIFIED, shadowResult.status());
        assertEquals(AddressFailureReason.PROVIDER_UNAVAILABLE, shadowResult.failureReason());
        assertNull(shadowResult.verifiedAt());
    }

    @Test
    @DisplayName("GHN administrative mapping mismatch preserves canonical catalog name without silent overwrite")
    void verify_ghnMappingMismatch_preservesCanonicalName() {
        com.nexus.user.domain.port.address.AdministrativeDivisionCatalog ghnMismatchCatalog =
                new com.nexus.user.domain.port.address.AdministrativeDivisionCatalog() {
                    @Override public AdminCatalogMetadata metadata() { return catalog.metadata(); }
                    @Override public java.util.List<AdminProvince> listProvinces() { return catalog.listProvinces(); }
                    @Override public java.util.List<AdminWard> listWardsByProvince(String p) { return catalog.listWardsByProvince(p); }
                    @Override public java.util.Optional<AdminProvince> findProvince(String codeOrName) {
                        return catalog.findProvince(codeOrName).map(p -> "VN-46".equals(p.code())
                                ? new AdminProvince(p.code(), p.officialCode(), p.name(), p.shortName(), p.divisionType(),
                                        p.codename(), 212L, "Thừa Thiên Huế", GhnMappingStatus.MISMATCH, p.aliases())
                                : p);
                    }
                    @Override public java.util.Optional<AdminWard> findWard(String pCode, String wCodeOrName) {
                        return catalog.findWard(pCode, wCodeOrName);
                    }
                };
        AddressVerificationServiceImpl customService = new AddressVerificationServiceImpl(
                properties, fakeProvider, ghnMismatchCatalog, new UnavailableSpatialBoundaryChecker(), null
        );

        AddressVerificationCommand cmd = new AddressVerificationCommand(
                "USER_ADDRESS", null, UUID.randomUUID(), "CREATE",
                "VN-46", "Thành phố Huế",
                "VN-46-19753", "Phường Phú Xuân",
                "10 Đường Lê Lợi", null,
                "fake-hue-vinh-ninh-10",
                null, null, null, null
        );

        VerificationResult result = customService.enforceOrAudit(cmd);

        assertEquals(AddressVerificationStatus.VERIFIED, result.status());
        assertEquals("Thành phố Huế", result.provinceName());
        assertEquals("VN-46", result.provinceCode());
        assertEquals(212L, result.ghnProvinceId());
        assertEquals(GhnMappingStatus.MISMATCH, result.ghnMappingStatus());
    }

    @Test
    @DisplayName("Suggestion rate limiter rejects requests exceeding per-minute threshold")
    void rateLimiter_exceedingLimitThrowsRateLimited() {
        AddressVerificationProperties rlProps = new AddressVerificationProperties();
        rlProps.setSuggestionRateLimitPerMinute(2);
        AddressSuggestionRateLimiter limiter = new AddressSuggestionRateLimiter(rlProps, null);

        limiter.checkAndConsume("user:123");
        limiter.checkAndConsume("user:123");
        BusinessException ex = assertThrows(BusinessException.class, () -> limiter.checkAndConsume("user:123"));
        assertEquals(UserErrorCode.USR_ADDRESS_RATE_LIMITED, ex.getErrorCode());
    }
}
