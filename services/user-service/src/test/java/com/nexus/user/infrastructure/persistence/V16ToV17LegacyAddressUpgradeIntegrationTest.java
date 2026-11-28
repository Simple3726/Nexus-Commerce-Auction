package com.nexus.user.infrastructure.persistence;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.nexus.common.exception.BusinessException;
import com.nexus.user.address.FakeDeterministicAddressSuggestionProvider;
import com.nexus.user.application.dto.UserAddressRequest;
import com.nexus.user.application.dto.UserAddressResponse;
import com.nexus.user.application.port.UserRepository;
import com.nexus.user.application.service.UserAddressServiceImpl;
import com.nexus.user.domain.model.User;
import com.nexus.user.domain.model.address.AddressVerificationMode;
import com.nexus.user.domain.model.address.AddressVerificationStatus;
import com.nexus.user.domain.model.address.AdminDivisionMerger;
import com.nexus.user.infrastructure.address.*;
import com.nexus.user.infrastructure.exception.UserErrorCode;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mockito;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.testcontainers.containers.PostgreSQLContainer;

import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.Statement;
import java.time.Instant;
import java.util.*;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

@ExtendWith(PostgresContainerAvailableCondition.class)
class V16ToV17LegacyAddressUpgradeIntegrationTest {

    @Test
    @DisplayName("Upgrading populated V16 PostgreSQL database to V17 preserves legacy rows without silent mutation or auto-VERIFY")
    void populatedV16ToV17Upgrade_preservesLegacyDataAndAllowsSafeMetadataEdits() throws Exception {
        try (PostgreSQLContainer<?> pg = new PostgreSQLContainer<>("postgres:16-alpine")) {
            pg.start();
            try (java.sql.Connection c = java.sql.DriverManager.getConnection(pg.getJdbcUrl(), pg.getUsername(), pg.getPassword());
                 java.sql.Statement s = c.createStatement()) {
                s.execute("CREATE SCHEMA IF NOT EXISTS user_svc;");
            }

            String jdbcUrl = pg.getJdbcUrl().contains("?")
                    ? pg.getJdbcUrl() + "&currentSchema=user_svc"
                    : pg.getJdbcUrl() + "?currentSchema=user_svc";
            DriverManagerDataSource ds = new DriverManagerDataSource(jdbcUrl, pg.getUsername(), pg.getPassword());
            JdbcTemplate jdbc = new JdbcTemplate(ds);

            // 1. Migrate clean DB only up to V17 (provisional H1 metadata baseline before V18 admin catalog)
            Flyway.configure()
                    .dataSource(ds)
                    .schemas("user_svc")
                    .defaultSchema("user_svc")
                    .locations("classpath:db/migration")
                    .target("17")
                    .load()
                    .migrate();

            // 2. Seed representative pre-B1 legacy records into populated V16 schema
            UUID legacyUserId = UUID.randomUUID();
            jdbc.update(
                    "INSERT INTO user_svc.users (id, email, password_hash, full_name, role, status, active, address) VALUES (?, ?, ?, ?, 'BUYER', 'ACTIVE', TRUE, ?)",
                    legacyUserId, "legacy-b1@nexus.vn", "hash", "Legacy Buyer",
                    "45 Đại lộ Bình Dương, Phường Phú Cường, Tỉnh Bình Dương"
            );

            UUID wrongPhaseACodeAddrId = UUID.randomUUID();
            UUID abolishedProvinceAddrId = UUID.randomUUID();
            UUID ambiguousCodeAddrId = UUID.randomUUID();
            UUID preV16FreeTextAddrId = UUID.randomUUID();

            // Case A: Pre-B1 vn-2level-2025.1 corrupted sample code (VN-79-26737 labeled Ben Thanh, synthetic GHN 20103)
            jdbc.update(
                    """
                    INSERT INTO user_svc.user_addresses
                    (id, user_id, label, recipient_name, phone_number, province, ward, street_address, full_address, country,
                     address_type, province_code, ward_code, ghn_province_id, ghn_ward_id, ghn_mapping_status,
                     admin_catalog_version, verification_status, spatial_verification_status, is_default)
                    VALUES (?, ?, 'Office Legacy', 'Legacy User', '0901234567',
                            'Thành phố Hồ Chí Minh', 'Phường Bến Thành', '123 Lê Lợi',
                            '123 Lê Lợi, Phường Bến Thành, Thành phố Hồ Chí Minh', 'Vietnam',
                            'SHIPPING', 'VN-79', 'VN-79-26737', 201, 20103, 'MATCHED',
                            'vn-2level-2025.1', 'UNVERIFIED', 'NOT_AVAILABLE', TRUE)
                    """,
                    wrongPhaseACodeAddrId, legacyUserId
            );

            // Case B: Abolished pre-July-2025 province (Tỉnh Bình Dương, VN-74)
            jdbc.update(
                    """
                    INSERT INTO user_svc.user_addresses
                    (id, user_id, label, recipient_name, phone_number, province, ward, street_address, full_address, country,
                     address_type, province_code, ward_code, ghn_mapping_status,
                     admin_catalog_version, verification_status, spatial_verification_status, is_default)
                    VALUES (?, ?, 'Warehouse Binh Duong', 'Legacy Seller', '0902223334',
                            'Tỉnh Bình Dương', 'Phường Phú Cường', '45 Đại lộ Bình Dương',
                            '45 Đại lộ Bình Dương, Phường Phú Cường, Tỉnh Bình Dương', 'Vietnam',
                            'PICKUP', 'VN-74', 'VN-74-25942', 'UNMAPPED',
                            'vn-2level-2025.1', 'UNVERIFIED', 'NOT_AVAILABLE', FALSE)
                    """,
                    abolishedProvinceAddrId, legacyUserId
            );

            // Case C: Ambiguous reassigned province code VN-52 paired with old Bình Định name
            jdbc.update(
                    """
                    INSERT INTO user_svc.user_addresses
                    (id, user_id, label, recipient_name, phone_number, province, ward, street_address, full_address, country,
                     address_type, province_code, ward_code, ghn_mapping_status,
                     admin_catalog_version, verification_status, spatial_verification_status, is_default)
                    VALUES (?, ?, 'Quy Nhon Legacy', 'Legacy Buyer', '0903334445',
                            'Tỉnh Bình Định', 'Phường Lý Thường Kiệt', '88 An Dương Vương',
                            '88 An Dương Vương, Phường Lý Thường Kiệt, Tỉnh Bình Định', 'Vietnam',
                            'SHIPPING', 'VN-52', 'VN-52-21550', 'UNMAPPED',
                            'vn-2level-2025.1', 'UNVERIFIED', 'NOT_AVAILABLE', FALSE)
                    """,
                    ambiguousCodeAddrId, legacyUserId
            );

            // Case D: Minimal pre-V16 free-text row (no codes, no ward)
            jdbc.update(
                    """
                    INSERT INTO user_svc.user_addresses
                    (id, user_id, label, recipient_name, phone_number, province, ward, street_address, full_address, country, is_default)
                    VALUES (?, ?, 'Old Home', 'Legacy User', '0904445556',
                            'Tỉnh Quảng Nam', NULL, 'Số 10 Phan Châu Trinh',
                            'Số 10 Phan Châu Trinh, Tỉnh Quảng Nam', 'Vietnam', FALSE)
                    """,
                    preV16FreeTextAddrId, legacyUserId
            );

            // Legacy store_registration + seller_registration + store referencing merged province
            UUID storeRegId = UUID.randomUUID();
            jdbc.update(
                    """
                    INSERT INTO user_svc.store_registrations
                    (id, user_id, store_name, phone, email, identification_number, pickup_address, city, ward,
                     pickup_province_code, pickup_ward_code, address_verification_status, status)
                    VALUES (?, ?, 'Legacy Hoi An Store', '0905556667', 'hoian@nexus.vn', '049199000111',
                            '12 Trần Phú', 'Tỉnh Quảng Nam', 'Phường Minh An', 'VN-49', 'VN-49-20335', 'UNVERIFIED', 'PENDING_REVIEW')
                    """,
                    storeRegId, legacyUserId
            );
            UUID sellerRegId = UUID.randomUUID();
            jdbc.update(
                    """
                    INSERT INTO user_svc.seller_registrations
                    (id, user_id, store_name, store_slug, contact_phone, contact_email, pickup_address, pickup_city, pickup_ward,
                     identity_full_name, identity_number, cccd_front_url, cccd_back_url, portrait_url, tax_code,
                     bank_code, bank_account_number, bank_account_holder,
                     pickup_province_code, pickup_ward_code, address_verification_status, status)
                    VALUES (?, ?, 'Legacy Ben Nghe Seller', 'legacy-ben-nghe', '0906667778', 'bn@nexus.vn',
                            '68 Nguyễn Huệ', 'Thành phố Hồ Chí Minh', 'Phường Bến Nghé',
                            'Legacy Owner', '079199000222', 'https://cdn.nexus.vn/f.jpg', 'https://cdn.nexus.vn/b.jpg', 'https://cdn.nexus.vn/p.jpg',
                            '0312345678', 'VCB', '001100112233', 'LEGACY OWNER',
                            'VN-79', 'VN-79-26735', 'UNVERIFIED', 'APPROVED')
                    """,
                    sellerRegId, legacyUserId
            );
            UUID storeId = UUID.randomUUID();
            jdbc.update(
                    """
                    INSERT INTO user_svc.stores
                    (id, seller_id, name, slug, pickup_address, pickup_city, pickup_ward,
                     pickup_province_code, pickup_ward_code, address_verification_status, status)
                    VALUES (?, ?, 'Legacy Active Store', 'legacy-active', '68 Nguyễn Huệ', 'Thành phố Hồ Chí Minh', 'Phường Bến Nghé',
                            'VN-79', 'VN-79-26735', 'UNVERIFIED', 'ACTIVE')
                    """,
                    storeId, legacyUserId
            );

            // 3. Upgrade populated V17 DB to V18 (admin catalog under provisional Path H1)
            Flyway.configure()
                    .dataSource(ds)
                    .schemas("user_svc")
                    .defaultSchema("user_svc")
                    .locations("classpath:db/migration")
                    .target("18")
                    .load()
                    .migrate();

            // 4. Assert zero silent mutation & zero auto-promotion of legacy rows
            Map<String, Object> rowA = jdbc.queryForMap("SELECT * FROM user_svc.user_addresses WHERE id = ?", wrongPhaseACodeAddrId);
            assertEquals("VN-79-26737", rowA.get("ward_code"));
            assertEquals("Phường Bến Thành", rowA.get("ward"));
            assertEquals("UNVERIFIED", rowA.get("verification_status"));
            assertEquals("NOT_AVAILABLE", rowA.get("spatial_verification_status"));
            assertEquals("vn-2level-2025.1", rowA.get("admin_catalog_version"));
            assertNull(rowA.get("verified_at"));

            Map<String, Object> rowB = jdbc.queryForMap("SELECT * FROM user_svc.user_addresses WHERE id = ?", abolishedProvinceAddrId);
            assertEquals("Tỉnh Bình Dương", rowB.get("province"));
            assertEquals("VN-74", rowB.get("province_code"));
            assertEquals("UNVERIFIED", rowB.get("verification_status"));

            Map<String, Object> rowC = jdbc.queryForMap("SELECT * FROM user_svc.user_addresses WHERE id = ?", ambiguousCodeAddrId);
            assertEquals("Tỉnh Bình Định", rowC.get("province"));
            assertEquals("VN-52", rowC.get("province_code"));
            assertEquals("UNVERIFIED", rowC.get("verification_status"));

            Map<String, Object> rowD = jdbc.queryForMap("SELECT * FROM user_svc.user_addresses WHERE id = ?", preV16FreeTextAddrId);
            assertEquals("Tỉnh Quảng Nam", rowD.get("province"));
            assertNull(rowD.get("province_code"));
            assertEquals("UNVERIFIED", rowD.get("verification_status"));

            Map<String, Object> storeRegRow = jdbc.queryForMap("SELECT * FROM user_svc.store_registrations WHERE id = ?", storeRegId);
            assertEquals("Tỉnh Quảng Nam", storeRegRow.get("city"));
            assertEquals("VN-49", storeRegRow.get("pickup_province_code"));
            assertEquals("UNVERIFIED", storeRegRow.get("address_verification_status"));

            Map<String, Object> sellerRegRow = jdbc.queryForMap("SELECT * FROM user_svc.seller_registrations WHERE id = ?", sellerRegId);
            assertEquals("VN-79-26735", sellerRegRow.get("pickup_ward_code"));
            assertEquals("Phường Bến Nghé", sellerRegRow.get("pickup_ward"));
            assertEquals("UNVERIFIED", sellerRegRow.get("address_verification_status"));

            Map<String, Object> storeRow = jdbc.queryForMap("SELECT * FROM user_svc.stores WHERE id = ?", storeId);
            assertEquals("VN-79-26735", storeRow.get("pickup_ward_code"));
            assertEquals("UNVERIFIED", storeRow.get("address_verification_status"));

            // Ensure single active release unique index holds on V17 DB
            assertThrows(DuplicateKeyException.class, () ->
                    jdbc.update(
                            """
                            INSERT INTO user_svc.admin_catalog_releases
                            (version, effective_from, is_active, source_name, checksum, province_count, ward_count)
                            VALUES ('vn-2level-conflict', '2026-10-01', TRUE, 'test', 'sha256:bad', 34, 3321)
                            """
                    )
            );

            // 5. Wire DatabaseAdministrativeDivisionCatalog against upgraded DB
            DatabaseAdministrativeDivisionCatalog dbCatalog = new DatabaseAdministrativeDivisionCatalog(
                    jdbc, new ObjectMapper(), new VersionedAdministrativeDivisionCatalog(), false
            );
            assertTrue(dbCatalog.isAuthoritative());
            assertEquals("vn-2level-2026.09", dbCatalog.metadata().version());

            // Ambiguous / deprecated province is NOT silently returned by active findProvince
            assertTrue(dbCatalog.findProvince("Tỉnh Bình Dương").isEmpty());
            assertTrue(dbCatalog.findProvince("Tỉnh Quảng Nam").isEmpty());
            AdminDivisionMerger binhDuongMerger = dbCatalog.findMerger("PROVINCE", "VN-74").orElseThrow();
            assertEquals("VN-79", binhDuongMerger.newNexusCode());
            AdminDivisionMerger binhDinhMerger = dbCatalog.findMerger("PROVINCE", "Tỉnh Bình Định").orElseThrow();
            assertEquals("VN-52", binhDinhMerger.newNexusCode());
            assertEquals("Tỉnh Gia Lai", binhDinhMerger.newName());

            // 6. Verify UserAddressServiceImpl display + allowed metadata edit + blocked ambiguous location change in ENFORCE
            AddressVerificationProperties props = new AddressVerificationProperties();
            props.setMode(AddressVerificationMode.ENFORCE);
            AddressVerificationServiceImpl verifService = new AddressVerificationServiceImpl(
                    props, new FakeDeterministicAddressSuggestionProvider(), dbCatalog,
                    new UnavailableSpatialBoundaryChecker(), null
            );

            UserAddressJpaRepository addrRepo = mock(UserAddressJpaRepository.class);
            UserRepository userRepo = mock(UserRepository.class);
            User domainUser = User.builder().id(legacyUserId).fullName("Legacy Buyer").email("legacy-b1@nexus.vn")
                    .role("BUYER").status("ACTIVE").active(true).build();

            UserAddressJpaEntity entityB = UserAddressJpaEntity.builder()
                    .id(abolishedProvinceAddrId)
                    .userId(legacyUserId)
                    .label("Warehouse Binh Duong")
                    .recipientName("Legacy Seller")
                    .phoneNumber("0902223334")
                    .province("Tỉnh Bình Dương")
                    .ward("Phường Phú Cường")
                    .provinceCode("VN-74")
                    .wardCode("VN-74-25942")
                    .streetAddress("45 Đại lộ Bình Dương")
                    .fullAddress("45 Đại lộ Bình Dương, Phường Phú Cường, Tỉnh Bình Dương")
                    .country("Vietnam")
                    .addressType("PICKUP")
                    .ghnMappingStatus("UNMAPPED")
                    .adminCatalogVersion("vn-2level-2025.1")
                    .verificationStatus("UNVERIFIED")
                    .spatialVerificationStatus("NOT_AVAILABLE")
                    .isDefault(false)
                    .createdAt(Instant.now())
                    .updatedAt(Instant.now())
                    .build();

            when(userRepo.findByIdNotDeleted(legacyUserId)).thenReturn(Optional.of(domainUser));
            when(addrRepo.findByUserIdOrderByIsDefaultDescCreatedAtDesc(legacyUserId)).thenReturn(List.of(entityB));
            when(addrRepo.findByIdAndUserId(abolishedProvinceAddrId, legacyUserId)).thenReturn(Optional.of(entityB));
            when(addrRepo.save(any(UserAddressJpaEntity.class))).thenAnswer(inv -> inv.getArgument(0));

            UserAddressServiceImpl addrService = new UserAddressServiceImpl(addrRepo, userRepo, verifService);

            // Display after V17 preserves deprecated province & UNVERIFIED state
            List<UserAddressResponse> displayed = addrService.getAddresses(legacyUserId);
            assertEquals(1, displayed.size());
            assertEquals("Tỉnh Bình Dương", displayed.get(0).province());
            assertEquals("UNVERIFIED", displayed.get(0).verificationStatus());

            // Allowed non-spatial metadata-only update succeeds even in ENFORCE without re-verifying or auto-upgrading
            UserAddressResponse metaEdited = addrService.updateAddress(legacyUserId, abolishedProvinceAddrId, new UserAddressRequest(
                    "Kho Bình Dương (Cũ)", "Anh Tuấn", "0902223334",
                    "Tỉnh Bình Dương", "Phường Phú Cường", "45 Đại lộ Bình Dương",
                    null, "Vietnam", "Gọi bảo vệ cổng B", null, null, null, null, false,
                    "PICKUP", null, null, "Cổng B", null, null
            ));
            assertEquals("UNVERIFIED", metaEdited.verificationStatus());
            assertEquals("Tỉnh Bình Dương", metaEdited.province());
            assertEquals("Kho Bình Dương (Cũ)", metaEdited.label());
            assertEquals("Cổng B", metaEdited.addressDetail());
            assertNull(metaEdited.verifiedAt());

            // Changing location using old ambiguous code VN-52 + 'Tỉnh Bình Định' is rejected (no silent mutation to Gia Lai)
            BusinessException ambiguousEx = assertThrows(BusinessException.class, () ->
                    addrService.updateAddress(legacyUserId, abolishedProvinceAddrId, new UserAddressRequest(
                            "Kho Mới", "Anh Tuấn", "0902223334",
                            "Tỉnh Bình Định", "Phường Lý Thường Kiệt", "88 An Dương Vương",
                            null, "Vietnam", null, null, null, "fake-hcm-ben-thanh-123", null, false,
                            "PICKUP", "VN-52", "VN-52-21550", null, null, null
                    ))
            );
            assertEquals(UserErrorCode.USR_ADDRESS_PROVINCE_MISMATCH, ambiguousEx.getErrorCode());
        }
    }
}
