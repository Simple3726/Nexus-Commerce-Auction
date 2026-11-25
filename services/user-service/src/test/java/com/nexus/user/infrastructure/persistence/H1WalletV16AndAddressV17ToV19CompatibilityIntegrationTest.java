package com.nexus.user.infrastructure.persistence;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.nexus.common.exception.BusinessException;
import com.nexus.user.address.FakeDeterministicAddressSuggestionProvider;
import com.nexus.user.domain.model.address.AddressVerificationCommand;
import com.nexus.user.domain.model.address.AddressVerificationMode;
import com.nexus.user.domain.model.address.AddressVerificationStatus;
import com.nexus.user.domain.model.address.VerificationResult;
import com.nexus.user.infrastructure.address.AddressTokenReplayGuard;
import com.nexus.user.infrastructure.address.AddressVerificationProperties;
import com.nexus.user.infrastructure.address.AddressVerificationServiceImpl;
import com.nexus.user.infrastructure.address.DatabaseAdministrativeDivisionCatalog;
import com.nexus.user.infrastructure.address.UnavailableSpatialBoundaryChecker;
import com.nexus.user.infrastructure.address.VersionedAdministrativeDivisionCatalog;
import com.nexus.user.infrastructure.exception.UserErrorCode;
import org.flywaydb.core.Flyway;
import org.flywaydb.core.api.MigrationInfo;
import org.flywaydb.core.api.output.ValidateResult;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.transaction.support.TransactionTemplate;
import org.testcontainers.containers.PostgreSQLContainer;

import java.math.BigDecimal;
import java.nio.file.Files;
import java.nio.file.Path;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.Statement;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.stream.Stream;

import static org.junit.jupiter.api.Assertions.*;

/**
 * Verifies provisional Path H1 Flyway sequence on a disposable PostgreSQL 16 container
 * without PostGIS: existing V1..V15 -> Wallet Ledger V16 -> Address Validation V17..V19.
 */
@ExtendWith(PostgresContainerAvailableCondition.class)
class H1WalletV16AndAddressV17ToV19CompatibilityIntegrationTest {

    private static final Pattern VERSION_PREFIX = Pattern.compile("^V(\\d+)__.*\\.sql$");

    /**
     * Exact SQL from origin/Fix-Auction_Service-Wallet_Ledger
     * (services/user-service/src/main/resources/db/migration/V16__add_hold_and_available_balance_to_wallet_transactions.sql),
     * materialized only inside a temporary test directory so Address Validation never duplicates Wallet V16.
     */
    private static final String WALLET_LEDGER_V16_SQL = """
            -- =====================================================================
            -- V16: Add hold_balance_before, hold_balance_after, available_balance_after
            -- snapshots to wallet_transactions so hold/release operations (e.g.
            -- AUCTION_DEPOSIT_HOLD / AUCTION_DEPOSIT_RELEASE) expose clear available
            -- balance changes on wallet statements without breaking ledger balance_after.
            -- =====================================================================

            ALTER TABLE wallet_transactions
                ADD COLUMN IF NOT EXISTS hold_balance_before NUMERIC(19, 2),
                ADD COLUMN IF NOT EXISTS hold_balance_after NUMERIC(19, 2),
                ADD COLUMN IF NOT EXISTS available_balance_after NUMERIC(19, 2);
            """;

    @TempDir
    Path migrationDir;

    @Test
    @DisplayName("Provisional H1 sequence V1..V15 -> Wallet V16 -> Address V17..V19 passes Flyway & DB invariants without PostGIS")
    void fullProvisionalH1Sequence_passesCleanlyOnVanillaPostgres16() throws Exception {
        Path sourceMigrations = resolveMigrationSourceDir();
        copyVersionRange(sourceMigrations, migrationDir, 1, 15);

        try (PostgreSQLContainer<?> pg = new PostgreSQLContainer<>("postgres:16-alpine")) {
            pg.start();
            try (Connection conn = DriverManager.getConnection(pg.getJdbcUrl(), pg.getUsername(), pg.getPassword());
                 Statement stmt = conn.createStatement()) {
                stmt.execute("CREATE SCHEMA IF NOT EXISTS user_svc;");
            }

            String jdbcUrl = pg.getJdbcUrl().contains("?")
                    ? pg.getJdbcUrl() + "&currentSchema=user_svc"
                    : pg.getJdbcUrl() + "?currentSchema=user_svc";
            DriverManagerDataSource ds = new DriverManagerDataSource(jdbcUrl, pg.getUsername(), pg.getPassword());
            JdbcTemplate jdbc = new JdbcTemplate(ds);

            // Stage 1: Migrate V1..V15 cleanly with strict Flyway validation
            Flyway stage1 = configureFlyway(ds);
            stage1.migrate();
            ValidateResult stage1Validation = stage1.validateWithResult();
            assertTrue(stage1Validation.validationSuccessful, () -> stage1Validation.getAllErrorMessages());
            assertEquals(15, stage1.info().applied().length);

            // Seed representative pre-V16 user, wallet, wallet_transaction, user_address, store_registration, seller_registration, store
            UUID userId = UUID.randomUUID();
            jdbc.update(
                    "INSERT INTO user_svc.users (id, email, password_hash, full_name, role, status, active, address) VALUES (?, ?, ?, ?, 'SELLER', 'ACTIVE', TRUE, ?)",
                    userId, "h1-legacy@nexus.vn", "hash", "H1 Legacy User", "123 Lê Lợi, Phường Bến Thành, Thành phố Hồ Chí Minh"
            );

            UUID walletId = UUID.randomUUID();
            jdbc.update(
                    """
                    INSERT INTO user_svc.wallets (id, user_id, type, currency, balance, hold_balance, status)
                    VALUES (?, ?, 'BUYER', 'VND', 500000.00, 100000.00, 'ACTIVE')
                    ON CONFLICT (user_id, type) DO NOTHING
                    """,
                    walletId, userId
            );
            UUID actualWalletId = jdbc.queryForObject(
                    "SELECT id FROM user_svc.wallets WHERE user_id = ? AND type = 'BUYER'",
                    UUID.class,
                    userId
            );
            assertNotNull(actualWalletId);

            UUID legacyWalletTxId = UUID.randomUUID();
            jdbc.update(
                    """
                    INSERT INTO user_svc.wallet_transactions
                    (id, wallet_id, reference_id, reference_type, amount, balance_before, balance_after, direction, status, description)
                    VALUES (?, ?, 'TOPUP-LEGACY-001', 'TOP_UP', 500000.00, 0.00, 500000.00, 'CREDIT', 'COMPLETED', 'Legacy top-up')
                    """,
                    legacyWalletTxId, actualWalletId
            );

            UUID legacyAddressId = UUID.randomUUID();
            jdbc.update(
                    """
                    INSERT INTO user_svc.user_addresses
                    (id, user_id, label, recipient_name, phone_number, province, ward, street_address, full_address, country, is_default)
                    VALUES (?, ?, 'Legacy Home', 'Legacy User', '0901234567',
                            'Thành phố Hồ Chí Minh', 'Phường Bến Thành', '123 Lê Lợi',
                            '123 Lê Lợi, Phường Bến Thành, Thành phố Hồ Chí Minh', 'Vietnam', TRUE)
                    """,
                    legacyAddressId, userId
            );

            UUID storeRegId = UUID.randomUUID();
            jdbc.update(
                    """
                    INSERT INTO user_svc.store_registrations
                    (id, user_id, store_name, phone, email, identification_number, pickup_address, city, ward, status)
                    VALUES (?, ?, 'Legacy Store Reg', '0905556667', 'store-reg@nexus.vn', '079199000111',
                            '12 Trần Phú', 'Tỉnh Quảng Nam', 'Phường Minh An', 'PENDING_REVIEW')
                    """,
                    storeRegId, userId
            );

            UUID sellerRegId = UUID.randomUUID();
            jdbc.update(
                    """
                    INSERT INTO user_svc.seller_registrations
                    (id, user_id, store_name, store_slug, contact_phone, contact_email, pickup_address, pickup_city, pickup_ward,
                     identity_full_name, identity_number, cccd_front_url, cccd_back_url, portrait_url, tax_code,
                     bank_code, bank_account_number, bank_account_holder, status)
                    VALUES (?, ?, 'Legacy Seller Reg', 'legacy-seller-reg', '0906667778', 'seller-reg@nexus.vn',
                            '68 Nguyễn Huệ', 'Thành phố Hồ Chí Minh', 'Phường Bến Nghé',
                            'Legacy Owner', '079199000222', 'https://cdn.nexus.vn/f.jpg', 'https://cdn.nexus.vn/b.jpg', 'https://cdn.nexus.vn/p.jpg',
                            '0312345678', 'VCB', '001100112233', 'LEGACY OWNER', 'APPROVED')
                    """,
                    sellerRegId, userId
            );

            UUID storeId = UUID.randomUUID();
            jdbc.update(
                    """
                    INSERT INTO user_svc.stores
                    (id, seller_id, name, slug, pickup_address, pickup_city, pickup_ward, status)
                    VALUES (?, ?, 'Legacy Active Store', 'legacy-active-h1', '68 Nguyễn Huệ', 'Thành phố Hồ Chí Minh', 'Phường Bến Nghé', 'ACTIVE')
                    """,
                    storeId, userId
            );

            // Stage 2: Apply Wallet Ledger V16 SQL from origin/Fix-Auction_Service-Wallet_Ledger
            Files.writeString(
                    migrationDir.resolve("V16__add_hold_and_available_balance_to_wallet_transactions.sql"),
                    WALLET_LEDGER_V16_SQL
            );
            Flyway stage2 = configureFlyway(ds);
            stage2.migrate();
            ValidateResult stage2Validation = stage2.validateWithResult();
            assertTrue(stage2Validation.validationSuccessful, () -> stage2Validation.getAllErrorMessages());
            assertEquals(16, stage2.info().applied().length);

            Map<String, Object> legacyTxRow = jdbc.queryForMap(
                    "SELECT hold_balance_before, hold_balance_after, available_balance_after FROM user_svc.wallet_transactions WHERE id = ?",
                    legacyWalletTxId
            );
            assertNull(legacyTxRow.get("hold_balance_before"));
            assertNull(legacyTxRow.get("hold_balance_after"));
            assertNull(legacyTxRow.get("available_balance_after"));

            UUID postV16TxId = UUID.randomUUID();
            jdbc.update(
                    """
                    INSERT INTO user_svc.wallet_transactions
                    (id, wallet_id, reference_id, reference_type, amount, balance_before, balance_after,
                     hold_balance_before, hold_balance_after, available_balance_after, direction, status, description)
                    VALUES (?, ?, 'AUCTION-HOLD-001', 'AUCTION_DEPOSIT_HOLD', 100000.00, 500000.00, 500000.00,
                            0.00, 100000.00, 400000.00, 'DEBIT', 'COMPLETED', 'Auction hold')
                    """,
                    postV16TxId, actualWalletId
            );

            // Stage 3: Apply Address Validation V17..V19 on top of Wallet V16
            copyVersionRange(sourceMigrations, migrationDir, 17, 19);
            Flyway stage3 = configureFlyway(ds);
            stage3.migrate();

            ValidateResult stage3Validation = stage3.validateWithResult();
            assertTrue(stage3Validation.validationSuccessful, () -> stage3Validation.getAllErrorMessages());
            assertEquals(0, stage3.info().pending().length);

            MigrationInfo[] applied = stage3.info().applied();
            assertEquals(19, applied.length);
            for (int i = 0; i < 19; i++) {
                assertEquals(String.valueOf(i + 1), applied[i].getVersion().getVersion());
                assertTrue(applied[i].getState().isApplied());
            }

            // Verify zero PostGIS dependency in PostgreSQL 16
            Integer postgisCount = jdbc.queryForObject(
                    "SELECT COUNT(*) FROM pg_extension WHERE extname = 'postgis'",
                    Integer.class
            );
            assertEquals(0, postgisCount);
            Integer spatialColumnCount = jdbc.queryForObject(
                    """
                    SELECT COUNT(*) FROM information_schema.columns
                    WHERE table_schema = 'user_svc' AND udt_name IN ('geometry', 'geography')
                    """,
                    Integer.class
            );
            assertEquals(0, spatialColumnCount);

            // Verify legacy rows preserved without silent auto-promotion
            Map<String, Object> addrRow = jdbc.queryForMap(
                    "SELECT verification_status, spatial_verification_status, verified_at FROM user_svc.user_addresses WHERE id = ?",
                    legacyAddressId
            );
            assertEquals("UNVERIFIED", addrRow.get("verification_status"));
            assertEquals("NOT_AVAILABLE", addrRow.get("spatial_verification_status"));
            assertNull(addrRow.get("verified_at"));

            assertEquals("UNVERIFIED", jdbc.queryForObject(
                    "SELECT address_verification_status FROM user_svc.store_registrations WHERE id = ?",
                    String.class, storeRegId
            ));
            assertEquals("UNVERIFIED", jdbc.queryForObject(
                    "SELECT address_verification_status FROM user_svc.seller_registrations WHERE id = ?",
                    String.class, sellerRegId
            ));
            assertEquals("UNVERIFIED", jdbc.queryForObject(
                    "SELECT address_verification_status FROM user_svc.stores WHERE id = ?",
                    String.class, storeId
            ));
            assertEquals(new BigDecimal("400000.00"), jdbc.queryForObject(
                    "SELECT available_balance_after FROM user_svc.wallet_transactions WHERE id = ?",
                    BigDecimal.class, postV16TxId
            ));

            // Verify V17 CHECK constraints on VERIFIED and PIN_CONFIRMED
            assertThrows(DataIntegrityViolationException.class, () ->
                    jdbc.update("UPDATE user_svc.user_addresses SET verification_status = 'VERIFIED' WHERE id = ?", legacyAddressId)
            );
            assertThrows(DataIntegrityViolationException.class, () ->
                    jdbc.update("UPDATE user_svc.user_addresses SET verification_status = 'PIN_CONFIRMED' WHERE id = ?", legacyAddressId)
            );

            UUID pinConfirmedAddrId = UUID.randomUUID();
            jdbc.update(
                    """
                    INSERT INTO user_svc.user_addresses
                    (id, user_id, label, recipient_name, phone_number, province, ward, street_address, full_address, country,
                     verification_status, verified_at, latitude, longitude, provider_place_id, is_default)
                    VALUES (?, ?, 'Pin Address', 'Pin User', '0909998887',
                            'Thành phố Hồ Chí Minh', 'Phường Bến Thành', '125 Lê Lợi',
                            '125 Lê Lợi, Phường Bến Thành, Thành phố Hồ Chí Minh', 'Vietnam',
                            'PIN_CONFIRMED', NOW(), 10.7768890, 106.7008060, NULL, FALSE)
                    """,
                    pinConfirmedAddrId, userId
            );

            UUID verifiedAddrId = UUID.randomUUID();
            jdbc.update(
                    """
                    INSERT INTO user_svc.user_addresses
                    (id, user_id, label, recipient_name, phone_number, province, ward, street_address, full_address, country,
                     verification_status, verified_at, latitude, longitude, provider_place_id, is_default)
                    VALUES (?, ?, 'Verified Address', 'Verified User', '0909998886',
                            'Thành phố Hồ Chí Minh', 'Phường Bến Thành', '127 Lê Lợi',
                            '127 Lê Lợi, Phường Bến Thành, Thành phố Hồ Chí Minh', 'Vietnam',
                            'VERIFIED', NOW(), 10.7768890, 106.7008060, 'ChIJTestPlaceId', FALSE)
                    """,
                    verifiedAddrId, userId
            );

            // Verify G2 domain invariant: PIN_CONFIRMED exists distinctly from VERIFIED and isVerified() strictly requires VERIFIED
            assertEquals(AddressVerificationStatus.PIN_CONFIRMED, AddressVerificationStatus.valueOf("PIN_CONFIRMED"));
            VerificationResult pinOnlyResult = new VerificationResult(
                    AddressVerificationStatus.PIN_CONFIRMED, "vn-2level-2026.09",
                    "VN-79", "Thành phố Hồ Chí Minh", "VN-79-26743", "Phường Bến Thành",
                    null, null, com.nexus.user.domain.model.address.GhnMappingStatus.UNMAPPED,
                    com.nexus.user.domain.model.address.AddressPrecision.STREET,
                    com.nexus.user.domain.model.address.SpatialVerificationState.NOT_AVAILABLE,
                    "GOOGLE_PLACES", null, "pin_confirmed:anchor_dist=10m",
                    null, null, new BigDecimal("10.7720000"), new BigDecimal("106.6970000"),
                    Instant.now(), null, null
            );
            assertFalse(pinOnlyResult.isVerified());
            assertTrue(pinOnlyResult.isPinConfirmed());
            assertTrue(pinOnlyResult.isAcceptedForWrite());
            DatabaseAdministrativeDivisionCatalog dbCatalog = new DatabaseAdministrativeDivisionCatalog(
                    jdbc, new ObjectMapper(), new VersionedAdministrativeDivisionCatalog(), false
            );
            assertTrue(dbCatalog.isAuthoritative());
            assertEquals("vn-2level-2026.09", dbCatalog.metadata().version());

            assertEquals(34, jdbc.queryForObject("SELECT COUNT(*) FROM user_svc.admin_provinces", Integer.class));
            assertEquals(3321, jdbc.queryForObject("SELECT COUNT(*) FROM user_svc.admin_wards", Integer.class));
            assertEquals(3355, jdbc.queryForObject("SELECT COUNT(*) FROM user_svc.admin_carrier_mappings", Integer.class));
            assertEquals(3355, jdbc.queryForObject(
                    "SELECT COUNT(*) FROM user_svc.admin_carrier_mappings WHERE carrier_code = 'GHN' AND mapping_status = 'UNMAPPED'",
                    Integer.class
            ));
            assertEquals(36, jdbc.queryForObject("SELECT COUNT(*) FROM user_svc.admin_division_mergers", Integer.class));

            AddressVerificationProperties props = new AddressVerificationProperties();
            props.setMode(AddressVerificationMode.SHADOW);
            AddressTokenReplayGuard replayGuard = new AddressTokenReplayGuard(props, jdbc);
            assertTrue(replayGuard.isDurableLedgerReady());

            // Verify client spoofing PIN_CONFIRMED without valid server PCT fails TAMPERED in SHADOW & ENFORCE,
            // and unverified manual addresses remain UNVERIFIED in SHADOW mode.
            AddressVerificationServiceImpl verifShadow = new AddressVerificationServiceImpl(
                    props,
                    new FakeDeterministicAddressSuggestionProvider(),
                    dbCatalog,
                    new UnavailableSpatialBoundaryChecker(),
                    null,
                    null,
                    replayGuard
            );
            assertThrows(BusinessException.class, () ->
                    verifShadow.enforceOrAudit(new AddressVerificationCommand(
                            "USER_ADDRESS", null, userId, "CREATE",
                            "VN-79", "Thành phố Hồ Chí Minh", "VN-79-26743", "Phường Bến Thành",
                            "123 Lê Lợi", null, null, null, null,
                            "PIN_CONFIRMED", false, null, "Vietnam"
                    ))
            );
            VerificationResult shadowUnverified = verifShadow.enforceOrAudit(new AddressVerificationCommand(
                    "USER_ADDRESS", null, userId, "CREATE",
                    "VN-79", "Thành phố Hồ Chí Minh", "VN-79-26743", "Phường Bến Thành",
                    "123 Đường Chưa Rõ", null, null, null, null,
                    null, false, null, "Vietnam"
            ));
            assertFalse(shadowUnverified.isVerified());
            assertEquals(AddressVerificationStatus.UNVERIFIED, shadowUnverified.status());

            AddressVerificationProperties enforceProps = new AddressVerificationProperties();
            enforceProps.setMode(AddressVerificationMode.ENFORCE);
            AddressVerificationServiceImpl verifEnforce = new AddressVerificationServiceImpl(
                    enforceProps,
                    new FakeDeterministicAddressSuggestionProvider(),
                    dbCatalog,
                    new UnavailableSpatialBoundaryChecker(),
                    null,
                    null,
                    replayGuard
            );
            assertThrows(BusinessException.class, () ->
                    verifEnforce.enforceOrAudit(new AddressVerificationCommand(
                            "USER_ADDRESS", null, userId, "CREATE",
                            "VN-79", "Thành phố Hồ Chí Minh", "VN-79-26743", "Phường Bến Thành",
                            "123 Lê Lợi", null, null, null, null,
                            "PIN_CONFIRMED", false, null, "Vietnam"
                    ))
            );

            // Verify V19 replay ledger single-use & rollback behavior inside transactions
            TransactionTemplate txTemplate = new TransactionTemplate(new DataSourceTransactionManager(ds));
            String jti = UUID.randomUUID().toString();
            Instant expiresAt = Instant.now().plusSeconds(300);

            assertThrows(RuntimeException.class, () ->
                    txTemplate.executeWithoutResult(status -> {
                        replayGuard.consumeToken(jti, userId, "USER_ADDRESS", expiresAt);
                        throw new IllegalStateException("Force rollback before commit");
                    })
            );
            // Rollback must release the jti so retry succeeds
            txTemplate.executeWithoutResult(status ->
                    replayGuard.consumeToken(jti, userId, "USER_ADDRESS", expiresAt)
            );
            // Reusing committed jti fails with tampering error
            BusinessException replayEx = assertThrows(BusinessException.class, () ->
                    txTemplate.executeWithoutResult(status ->
                            replayGuard.consumeToken(jti, userId, "USER_ADDRESS", expiresAt)
                    )
            );
            assertEquals(UserErrorCode.USR_ADDRESS_VERIFICATION_TAMPERED, replayEx.getErrorCode());

            // Query flyway_schema_history ordered cleanly
            List<Integer> installedRanks = jdbc.queryForList(
                    "SELECT installed_rank FROM user_svc.flyway_schema_history WHERE success = TRUE ORDER BY installed_rank",
                    Integer.class
            );
            assertEquals(19, installedRanks.size());
        }
    }

    private Flyway configureFlyway(DriverManagerDataSource ds) {
        return Flyway.configure()
                .dataSource(ds)
                .schemas("user_svc")
                .defaultSchema("user_svc")
                .locations("filesystem:" + migrationDir.toAbsolutePath())
                .outOfOrder(false)
                .validateOnMigrate(true)
                .load();
    }

    private static Path resolveMigrationSourceDir() {
        Path direct = Path.of("src/main/resources/db/migration");
        if (Files.isDirectory(direct)) {
            return direct;
        }
        Path fromServices = Path.of("services/user-service/src/main/resources/db/migration");
        if (Files.isDirectory(fromServices)) {
            return fromServices;
        }
        throw new IllegalStateException("Could not locate user-service db/migration directory");
    }

    private static void copyVersionRange(Path sourceDir, Path targetDir, int minVersion, int maxVersion) throws Exception {
        try (Stream<Path> files = Files.list(sourceDir)) {
            List<Path> matched = files
                    .filter(Files::isRegularFile)
                    .filter(p -> {
                        Matcher m = VERSION_PREFIX.matcher(p.getFileName().toString());
                        if (!m.matches()) {
                            return false;
                        }
                        int v = Integer.parseInt(m.group(1));
                        return v >= minVersion && v <= maxVersion;
                    })
                    .toList();
            for (Path file : matched) {
                Files.copy(file, targetDir.resolve(file.getFileName()));
            }
        }
    }
}
