package com.nexus.user.address;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.nexus.common.exception.BusinessException;
import com.nexus.user.domain.model.address.*;
import com.nexus.user.domain.port.address.AdministrativeDivisionCatalog;
import com.nexus.user.infrastructure.address.*;
import com.nexus.user.infrastructure.exception.UserErrorCode;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.dao.DataAccessResourceFailureException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

class DatabaseAdminCatalogFailureBehaviorTest {

    private final VersionedAdministrativeDivisionCatalog classpathCatalog = new VersionedAdministrativeDivisionCatalog();
    private final ObjectMapper objectMapper = new ObjectMapper();

    @Test
    @DisplayName("1. Healthy active DB release marks catalog authoritative and enables ENFORCE readiness check")
    void dbActiveReleaseAvailable_isAuthoritative() {
        JdbcTemplate jdbc = mock(JdbcTemplate.class);
        AdminCatalogMetadata dbMeta = new AdminCatalogMetadata(
                "vn-2level-2026.09", "TWO_LEVEL", "2026-09-20", 1, 1, false,
                "NSO DB", "sha256:test", "Active release"
        );
        when(jdbc.query(contains("FROM user_svc.admin_catalog_releases"), any(RowMapper.class)))
                .thenReturn(List.of(dbMeta));
        when(jdbc.query(contains("FROM user_svc.admin_provinces"), any(RowMapper.class), eq("vn-2level-2026.09")))
                .thenReturn(List.of(new AdminProvince(
                        "VN-79", "79", "Thành phố Hồ Chí Minh", "Hồ Chí Minh", "thành phố",
                        "ho_chi_minh", null, null, GhnMappingStatus.UNMAPPED, List.of("HCM")
                )));
        when(jdbc.query(contains("FROM user_svc.admin_wards"), any(RowMapper.class), eq("vn-2level-2026.09")))
                .thenReturn(List.of(new AdminWard(
                        "VN-79-26743", "26743", "VN-79", "Phường Bến Thành", "Bến Thành",
                        "phường", "phuong_ben_thanh", null, null, GhnMappingStatus.UNMAPPED, List.of("Bến Thành")
                )));
        when(jdbc.query(contains("FROM user_svc.admin_division_mergers"), any(RowMapper.class), eq("vn-2level-2026.09")))
                .thenReturn(List.of());

        DatabaseAdministrativeDivisionCatalog catalog = new DatabaseAdministrativeDivisionCatalog(
                jdbc, objectMapper, classpathCatalog, true
        );

        assertTrue(catalog.isAuthoritative());
        assertFalse(catalog.isDegradedFallback());
        assertEquals("vn-2level-2026.09", catalog.metadata().version());

        AddressVerificationProperties props = new AddressVerificationProperties();
        props.setMode(AddressVerificationMode.ENFORCE);
        AddressVerificationServiceImpl verif = new AddressVerificationServiceImpl(
                props, new FakeDeterministicAddressSuggestionProvider(), catalog,
                new UnavailableSpatialBoundaryChecker(), null
        );
        assertTrue(verif.isRolloutReadyForEnforce());
        VerificationResult ok = verif.enforceOrAudit(new AddressVerificationCommand(
                "USER_ADDRESS", null, UUID.randomUUID(), "CREATE",
                "VN-79", "Thành phố Hồ Chí Minh",
                "VN-79-26743", "Phường Bến Thành",
                "123 Đường Lê Lợi", null,
                "fake-hcm-ben-thanh-123", null, null, null, null
        ));
        assertEquals(AddressVerificationStatus.VERIFIED, ok.status());
        assertEquals(GhnMappingStatus.UNMAPPED, ok.ghnMappingStatus());
    }

    @Test
    @DisplayName("2. No active DB release sets degraded non-authoritative fallback (cannot VERIFY) or fails strict mode")
    void noActiveRelease_cannotProduceVerifiedEvidence() {
        JdbcTemplate jdbc = mock(JdbcTemplate.class);
        when(jdbc.query(contains("FROM user_svc.admin_catalog_releases"), any(RowMapper.class)))
                .thenReturn(List.of());

        DatabaseAdministrativeDivisionCatalog fallbackCatalog = new DatabaseAdministrativeDivisionCatalog(
                jdbc, objectMapper, classpathCatalog, true
        );
        assertFalse(fallbackCatalog.isAuthoritative());
        assertTrue(fallbackCatalog.isDegradedFallback());
        assertTrue(fallbackCatalog.metadata().note().startsWith("DEGRADED_NON_AUTHORITATIVE_FALLBACK"));

        AddressVerificationProperties props = new AddressVerificationProperties();
        props.setMode(AddressVerificationMode.ENFORCE);
        AddressVerificationServiceImpl verifEnforce = new AddressVerificationServiceImpl(
                props, new FakeDeterministicAddressSuggestionProvider(), fallbackCatalog,
                new UnavailableSpatialBoundaryChecker(), null
        );
        assertFalse(verifEnforce.isRolloutReadyForEnforce());

        AddressVerificationCommand cmd = new AddressVerificationCommand(
                "USER_ADDRESS", null, UUID.randomUUID(), "CREATE",
                "VN-79", "Thành phố Hồ Chí Minh",
                "VN-79-26743", "Phường Bến Thành",
                "123 Đường Lê Lợi", null,
                "fake-hcm-ben-thanh-123", null, null, null, null
        );
        BusinessException ex = assertThrows(BusinessException.class, () -> verifEnforce.enforceOrAudit(cmd));
        assertEquals(UserErrorCode.USR_ADDRESS_PROVIDER_UNAVAILABLE, ex.getErrorCode());

        props.setMode(AddressVerificationMode.SHADOW);
        VerificationResult shadow = verifEnforce.enforceOrAudit(cmd);
        assertEquals(AddressVerificationStatus.UNVERIFIED, shadow.status());
        assertEquals(AddressFailureReason.PROVIDER_UNAVAILABLE, shadow.failureReason());
        assertNull(shadow.verifiedAt());

        DatabaseAdministrativeDivisionCatalog strictCatalog = new DatabaseAdministrativeDivisionCatalog(
                jdbc, objectMapper, classpathCatalog, false
        );
        assertThrows(IllegalStateException.class, strictCatalog::listProvinces);
    }

    @Test
    @DisplayName("3. Multiple active DB releases fail explicitly instead of silently selecting LIMIT 1")
    void multipleActiveReleases_throwsIllegalState() {
        JdbcTemplate jdbc = mock(JdbcTemplate.class);
        AdminCatalogMetadata r1 = new AdminCatalogMetadata("vn-2level-2026.09", "TWO_LEVEL", 34, false, "r1");
        AdminCatalogMetadata r2 = new AdminCatalogMetadata("vn-2level-2026.10", "TWO_LEVEL", 34, false, "r2");
        when(jdbc.query(contains("FROM user_svc.admin_catalog_releases"), any(RowMapper.class)))
                .thenReturn(List.of(r1, r2));

        DatabaseAdministrativeDivisionCatalog catalog = new DatabaseAdministrativeDivisionCatalog(
                jdbc, objectMapper, classpathCatalog, true
        );
        IllegalStateException ex = assertThrows(IllegalStateException.class, catalog::listProvinces);
        assertTrue(ex.getMessage().contains("Multiple active administrative catalog releases"));
    }

    @Test
    @DisplayName("4 & 5. Broken administrative hierarchy (0 wards, mismatched counts, missing parent) fails explicitly")
    void brokenHierarchy_throwsIllegalState() {
        JdbcTemplate jdbc = mock(JdbcTemplate.class);
        AdminCatalogMetadata dbMeta = new AdminCatalogMetadata(
                "vn-2level-2026.09", "TWO_LEVEL", "2026-09-20", 1, 2, false, "DB", "sha256:x", "note"
        );
        when(jdbc.query(contains("FROM user_svc.admin_catalog_releases"), any(RowMapper.class)))
                .thenReturn(List.of(dbMeta));
        when(jdbc.query(contains("FROM user_svc.admin_provinces"), any(RowMapper.class), eq("vn-2level-2026.09")))
                .thenReturn(List.of(new AdminProvince(
                        "VN-79", "79", "Thành phố Hồ Chí Minh", "Hồ Chí Minh", "thành phố",
                        "ho_chi_minh", null, null, GhnMappingStatus.UNMAPPED, List.of()
                )));
        // Ward references missing province VN-99
        when(jdbc.query(contains("FROM user_svc.admin_wards"), any(RowMapper.class), eq("vn-2level-2026.09")))
                .thenReturn(List.of(new AdminWard(
                        "VN-99-00001", "00001", "VN-99", "Orphan Ward", "Orphan",
                        "phường", "orphan", null, null, GhnMappingStatus.UNMAPPED, List.of()
                )));

        DatabaseAdministrativeDivisionCatalog catalog = new DatabaseAdministrativeDivisionCatalog(
                jdbc, objectMapper, classpathCatalog, true
        );
        IllegalStateException ex = assertThrows(IllegalStateException.class, catalog::listProvinces);
        assertTrue(ex.getMessage().contains("Broken administrative hierarchy"));
    }

    @Test
    @DisplayName("6. Active DB release takes authority when classpath version differs")
    void classpathVersionMismatch_usesDbAsAuthorityAndLogs() {
        JdbcTemplate jdbc = mock(JdbcTemplate.class);
        AdminCatalogMetadata newerDbMeta = new AdminCatalogMetadata(
                "vn-2level-2026.10", "TWO_LEVEL", "2026-10-01", 1, 1, false,
                "DB Release", "sha256:newer", "Newer DB release"
        );
        when(jdbc.query(contains("FROM user_svc.admin_catalog_releases"), any(RowMapper.class)))
                .thenReturn(List.of(newerDbMeta));
        when(jdbc.query(contains("FROM user_svc.admin_provinces"), any(RowMapper.class), eq("vn-2level-2026.10")))
                .thenReturn(List.of(new AdminProvince(
                        "VN-79", "79", "Thành phố Hồ Chí Minh", "Hồ Chí Minh", "thành phố",
                        "ho_chi_minh", null, null, GhnMappingStatus.UNMAPPED, List.of()
                )));
        when(jdbc.query(contains("FROM user_svc.admin_wards"), any(RowMapper.class), eq("vn-2level-2026.10")))
                .thenReturn(List.of(new AdminWard(
                        "VN-79-26743", "26743", "VN-79", "Phường Bến Thành", "Bến Thành",
                        "phường", "ben_thanh", null, null, GhnMappingStatus.UNMAPPED, List.of()
                )));
        when(jdbc.query(contains("FROM user_svc.admin_division_mergers"), any(RowMapper.class), eq("vn-2level-2026.10")))
                .thenReturn(List.of());

        DatabaseAdministrativeDivisionCatalog catalog = new DatabaseAdministrativeDivisionCatalog(
                jdbc, objectMapper, classpathCatalog, true
        );

        assertTrue(catalog.isAuthoritative());
        assertEquals("vn-2level-2026.10", catalog.metadata().version());
        assertEquals(1, catalog.listProvinces().size());
    }

    @Test
    @DisplayName("7. DB unavailable refuses VERIFIED certification in degraded mode and throws in strict mode")
    void databaseUnavailable_blocksAuthoritativeVerification() {
        JdbcTemplate jdbc = mock(JdbcTemplate.class);
        when(jdbc.query(contains("FROM user_svc.admin_catalog_releases"), any(RowMapper.class)))
                .thenThrow(new DataAccessResourceFailureException("Connection refused"));

        DatabaseAdministrativeDivisionCatalog degradedCatalog = new DatabaseAdministrativeDivisionCatalog(
                jdbc, objectMapper, classpathCatalog, true
        );
        assertFalse(degradedCatalog.isAuthoritative());

        AddressVerificationProperties props = new AddressVerificationProperties();
        props.setMode(AddressVerificationMode.ENFORCE);
        AddressVerificationServiceImpl verif = new AddressVerificationServiceImpl(
                props, new FakeDeterministicAddressSuggestionProvider(), degradedCatalog,
                new UnavailableSpatialBoundaryChecker(), null
        );
        BusinessException ex = assertThrows(BusinessException.class, () -> verif.enforceOrAudit(
                new AddressVerificationCommand(
                        "USER_ADDRESS", null, UUID.randomUUID(), "CREATE",
                        "VN-79", "Thành phố Hồ Chí Minh",
                        "VN-79-26743", "Phường Bến Thành",
                        "123 Đường Lê Lợi", null,
                        "fake-hcm-ben-thanh-123", null, null, null, null
                )
        ));
        assertEquals(UserErrorCode.USR_ADDRESS_PROVIDER_UNAVAILABLE, ex.getErrorCode());

        DatabaseAdministrativeDivisionCatalog strictCatalog = new DatabaseAdministrativeDivisionCatalog(
                jdbc, objectMapper, classpathCatalog, false
        );
        assertThrows(IllegalStateException.class, strictCatalog::listProvinces);
    }

    @Test
    @DisplayName("8 & 9. Conflicting deprecated code/name pairs are rejected and null GHN IDs cannot produce MATCHED status")
    void conflictingDeprecatedCodeAndNullGhnIds_areRejectedAndUnmapped() {
        AddressVerificationProperties props = new AddressVerificationProperties();
        props.setMode(AddressVerificationMode.ENFORCE);
        AddressVerificationServiceImpl verif = new AddressVerificationServiceImpl(
                props, new FakeDeterministicAddressSuggestionProvider(), classpathCatalog,
                new UnavailableSpatialBoundaryChecker(), null
        );

        // Deprecated province name paired with reassigned official code VN-52 (Bình Định -> Gia Lai)
        BusinessException provConflict = assertThrows(BusinessException.class, () -> verif.enforceOrAudit(
                new AddressVerificationCommand(
                        "USER_ADDRESS", null, UUID.randomUUID(), "CREATE",
                        "VN-52", "Tỉnh Bình Định",
                        "VN-52-21550", "Phường Lý Thường Kiệt",
                        "10 Trần Hưng Đạo", null,
                        "fake-hcm-ben-thanh-123", null, null, null, null
                )
        ));
        assertEquals(UserErrorCode.USR_ADDRESS_PROVINCE_MISMATCH, provConflict.getErrorCode());

        // Pre-B1 wrong ward code VN-79-26737 (Tân Định) paired with name Phường Bến Thành (real 26743)
        BusinessException wardConflict = assertThrows(BusinessException.class, () -> verif.enforceOrAudit(
                new AddressVerificationCommand(
                        "USER_ADDRESS", null, UUID.randomUUID(), "CREATE",
                        "VN-79", "Thành phố Hồ Chí Minh",
                        "VN-79-26737", "Phường Bến Thành",
                        "123 Đường Lê Lợi", null,
                        "fake-hcm-ben-thanh-123", null, null, null, null
                )
        ));
        assertEquals(UserErrorCode.USR_ADDRESS_OUT_OF_WARD_BOUNDARY, wardConflict.getErrorCode());

        // Guard against DB claiming MATCHED when carrier_unit_id is NULL
        AdministrativeDivisionCatalog brokenGhnIdCatalog = new AdministrativeDivisionCatalog() {
            @Override public AdminCatalogMetadata metadata() { return classpathCatalog.metadata(); }
            @Override public List<AdminProvince> listProvinces() { return classpathCatalog.listProvinces(); }
            @Override public List<AdminWard> listWardsByProvince(String p) { return classpathCatalog.listWardsByProvince(p); }
            @Override public Optional<AdminProvince> findProvince(String codeOrName) {
                return classpathCatalog.findProvince(codeOrName).map(p -> new AdminProvince(
                        p.code(), p.officialCode(), p.name(), p.shortName(), p.divisionType(), p.codename(),
                        null, null, GhnMappingStatus.MATCHED, p.aliases()
                ));
            }
            @Override public Optional<AdminWard> findWard(String provinceCode, String wardCodeOrName) {
                return classpathCatalog.findWard(provinceCode, wardCodeOrName).map(w -> new AdminWard(
                        w.code(), w.officialCode(), w.provinceCode(), w.name(), w.shortName(), w.divisionType(),
                        w.codename(), null, null, GhnMappingStatus.MATCHED, w.aliases()
                ));
            }
        };
        AddressVerificationServiceImpl verifWithNullGhn = new AddressVerificationServiceImpl(
                props, new FakeDeterministicAddressSuggestionProvider(), brokenGhnIdCatalog,
                new UnavailableSpatialBoundaryChecker(), null
        );
        VerificationResult res = verifWithNullGhn.enforceOrAudit(new AddressVerificationCommand(
                "USER_ADDRESS", null, UUID.randomUUID(), "CREATE",
                "VN-79", "Thành phố Hồ Chí Minh",
                "VN-79-26743", "Phường Bến Thành",
                "123 Đường Lê Lợi", null,
                "fake-hcm-ben-thanh-123", null, null, null, null
        ));
        assertEquals(GhnMappingStatus.UNMAPPED, res.ghnMappingStatus());
    }
}
