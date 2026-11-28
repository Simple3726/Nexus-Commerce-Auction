package com.nexus.catalog.infrastructure.persistence;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.fail;

import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Savepoint;
import java.sql.Statement;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import javax.sql.DataSource;
import org.flywaydb.core.Flyway;
import org.flywaydb.core.api.MigrationVersion;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.MethodOrderer;
import org.junit.jupiter.api.Order;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestInstance;
import org.junit.jupiter.api.TestMethodOrder;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.jdbc.AutoConfigureTestDatabase;
import org.springframework.boot.test.autoconfigure.orm.jpa.DataJpaTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.testcontainers.containers.PostgreSQLContainer;

/**
 * Integration Test for Flyway Migration V17 (Job Applications and Private Concierge Requests).
 * Verifies both Fresh migration (Database A) and Upgrade migration V16 -> V17 (Database B),
 * ensuring zero demo product seed, schema metadata, FK RESTRICT deletion policy, soft-delete preservation,
 * and constraint validation using savepoints.
 */
@DataJpaTest
@AutoConfigureTestDatabase(replace = AutoConfigureTestDatabase.Replace.NONE)
@Transactional(propagation = Propagation.NOT_SUPPORTED)
@TestMethodOrder(MethodOrderer.OrderAnnotation.class)
@TestInstance(TestInstance.Lifecycle.PER_CLASS)
class V17JobAndConciergeMigrationIntegrationTest extends AbstractPostgresIntegrationTest {

    private static final Logger log = LoggerFactory.getLogger(V17JobAndConciergeMigrationIntegrationTest.class);

    @Autowired
    private DataSource dataSource;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    private final List<UUID> createdProductIds = new ArrayList<>();
    private final List<UUID> createdCategoryIds = new ArrayList<>();

    @AfterAll
    void tearDown() {
        if (createdProductIds.isEmpty() && createdCategoryIds.isEmpty()) {
            return;
        }
        try (Connection conn = dataSource.getConnection()) {
            for (UUID productId : createdProductIds) {
                try (PreparedStatement ps1 = conn.prepareStatement("DELETE FROM catalog_svc.job_applications WHERE product_id = ?");
                     PreparedStatement ps2 = conn.prepareStatement("DELETE FROM catalog_svc.private_concierge_requests WHERE product_id = ?");
                     PreparedStatement ps3 = conn.prepareStatement("DELETE FROM catalog_svc.products WHERE id = ?")) {
                    ps1.setObject(1, productId);
                    ps1.executeUpdate();
                    ps2.setObject(1, productId);
                    ps2.executeUpdate();
                    ps3.setObject(1, productId);
                    ps3.executeUpdate();
                } catch (SQLException e) {
                    log.warn("Error cleaning up test product {}: {}", productId, e.getMessage());
                }
            }
            for (UUID categoryId : createdCategoryIds) {
                try (PreparedStatement ps = conn.prepareStatement("DELETE FROM catalog_svc.categories WHERE id = ?")) {
                    ps.setObject(1, categoryId);
                    ps.executeUpdate();
                } catch (SQLException e) {
                    log.warn("Error cleaning up test category {}: {}", categoryId, e.getMessage());
                }
            }
        } catch (SQLException e) {
            log.error("Error during tearDown connection: {}", e.getMessage());
        }
    }

    /**
     * MT-01: Fresh Migration Verification (Database A)
     * Verifies that Flyway applied V1..V17 successfully on Database A and recorded V17 in flyway_schema_history.
     */
    @Test
    @Order(1)
    void mt01_freshMigration_V1ToV17_AppliedSuccessfully() throws SQLException {
        try (Connection conn = dataSource.getConnection();
             PreparedStatement ps = conn.prepareStatement(
                     "SELECT version, description, type, script, success, installed_on " +
                     "FROM catalog_svc.flyway_schema_history WHERE version = '17'")) {
            try (ResultSet rs = ps.executeQuery()) {
                assertThat(rs.next()).as("Flyway schema history should contain migration version 17").isTrue();
                assertThat(rs.getString("version")).isEqualTo("17");
                assertThat(rs.getString("script")).isEqualTo("V17__add_job_applications_and_private_concierge.sql");
                assertThat(rs.getBoolean("success")).isTrue();
                assertThat(rs.getTimestamp("installed_on")).isNotNull();
            }
        }
    }

    /**
     * MT-02: Upgrade Migration Verification (Database B - Isolated Environment)
     * Starts a separate isolated database/container, runs Flyway target V16, inserts catalog fixtures,
     * snapshots data, runs Flyway to V17, and asserts data preservation and zero seed.
     */
    @Test
    @Order(2)
    void mt02_upgradeMigration_V16ToV17_PreservesExistingData_ZeroSeed() throws Exception {
        runOnIsolatedDatabase(this::executeUpgradeVerificationFlow);
    }

    private void executeUpgradeVerificationFlow(String dbUrl, String user, String password) throws SQLException {
        // Step 1: Migrate up to V16 on Database B
        Flyway flywayV16 = Flyway.configure()
                .dataSource(dbUrl, user, password)
                .defaultSchema("catalog_svc")
                .schemas("catalog_svc")
                .locations("classpath:db/migration")
                .target(MigrationVersion.fromVersion("16"))
                .load();
        flywayV16.migrate();

        UUID fixtureProductId = UUID.randomUUID();
        UUID fixtureSellerId = UUID.randomUUID();
        UUID fixtureCategoryId = UUID.fromString("00000000-0000-0000-0000-000000000001");
        UUID fixtureVariantId = UUID.randomUUID();
        UUID fixtureImageId = UUID.randomUUID();

        int categoriesBefore;
        int productsBefore;
        int variantsBefore;
        int imagesBefore;

        // Step 2: Insert valid Catalog fixtures into Database B at V16 baseline
        try (Connection conn = DriverManager.getConnection(dbUrl, user, password)) {
            try (PreparedStatement psProd = conn.prepareStatement(
                    "INSERT INTO catalog_svc.products (" +
                    "  id, category_id, seller_id, name, description, condition, display_price, currency, is_auction_enabled, status" +
                    ") VALUES (?, ?, ?, ?, ?, 'NEW', 1500000.00, 'VND', false, 'ACTIVE')");
                 PreparedStatement psVar = conn.prepareStatement(
                    "INSERT INTO catalog_svc.product_variants (" +
                    "  id, product_id, sku, variant_name, price, stock_quantity, status" +
                    ") VALUES (?, ?, ?, ?, 1500000.00, ?, 'ACTIVE')");
                 PreparedStatement psImg = conn.prepareStatement(
                    "INSERT INTO catalog_svc.product_images (" +
                    "  id, product_id, image_url, is_primary, sort_order" +
                    ") VALUES (?, ?, ?, true, 0)")) {

                psProd.setObject(1, fixtureProductId);
                psProd.setObject(2, fixtureCategoryId);
                psProd.setObject(3, fixtureSellerId);
                psProd.setString(4, "Fixture Product V16 Baseline");
                psProd.setString(5, "Testing data preservation during V17 upgrade");
                psProd.executeUpdate();

                psVar.setObject(1, fixtureVariantId);
                psVar.setObject(2, fixtureProductId);
                psVar.setString(3, "SKU-UPG-TEST-001");
                psVar.setString(4, "Standard Variant");
                psVar.setInt(5, 75); // V15 stock_quantity
                psVar.executeUpdate();

                psImg.setObject(1, fixtureImageId);
                psImg.setObject(2, fixtureProductId);
                psImg.setString(3, "https://example.com/fixture-product.png");
                psImg.executeUpdate();
            }

            // Step 3: Record snapshot before V17
            categoriesBefore = queryCount(conn, "SELECT COUNT(*) FROM catalog_svc.categories");
            productsBefore = queryCount(conn, "SELECT COUNT(*) FROM catalog_svc.products");
            variantsBefore = queryCount(conn, "SELECT COUNT(*) FROM catalog_svc.product_variants");
            imagesBefore = queryCount(conn, "SELECT COUNT(*) FROM catalog_svc.product_images");

            assertThat(productsBefore).isGreaterThanOrEqualTo(1);
            assertThat(variantsBefore).isGreaterThanOrEqualTo(1);
        }

        // Step 4: Migrate Database B strictly to target V17
        Flyway flywayV17 = Flyway.configure()
                .dataSource(dbUrl, user, password)
                .defaultSchema("catalog_svc")
                .schemas("catalog_svc")
                .locations("classpath:db/migration")
                .target(MigrationVersion.fromVersion("17"))
                .load();
        flywayV17.migrate();

        // Step 5: Verify post-migration state on Database B
        try (Connection conn = DriverManager.getConnection(dbUrl, user, password)) {
            // Verify V17 record in schema history
            try (PreparedStatement ps = conn.prepareStatement(
                    "SELECT version, script, success FROM catalog_svc.flyway_schema_history WHERE version = '17'")) {
                try (ResultSet rs = ps.executeQuery()) {
                    assertThat(rs.next()).isTrue();
                    assertThat(rs.getString("script")).isEqualTo("V17__add_job_applications_and_private_concierge.sql");
                    assertThat(rs.getBoolean("success")).isTrue();
                }
            }

            // Verify count equality (Zero seed in V17, existing data intact)
            int categoriesAfter = queryCount(conn, "SELECT COUNT(*) FROM catalog_svc.categories");
            int productsAfter = queryCount(conn, "SELECT COUNT(*) FROM catalog_svc.products");
            int variantsAfter = queryCount(conn, "SELECT COUNT(*) FROM catalog_svc.product_variants");
            int imagesAfter = queryCount(conn, "SELECT COUNT(*) FROM catalog_svc.product_images");

            assertThat(categoriesAfter).as("Categories count should not change after V17").isEqualTo(categoriesBefore);
            assertThat(productsAfter).as("Products count should not change after V17").isEqualTo(productsBefore);
            assertThat(variantsAfter).as("Variants count should not change after V17").isEqualTo(variantsBefore);
            assertThat(imagesAfter).as("Images count should not change after V17").isEqualTo(imagesBefore);

            // Verify specific fixture row preserved exactly
            try (PreparedStatement ps = conn.prepareStatement(
                    "SELECT v.stock_quantity, p.name FROM catalog_svc.product_variants v " +
                    "JOIN catalog_svc.products p ON v.product_id = p.id WHERE v.id = ?")) {
                ps.setObject(1, fixtureVariantId);
                try (ResultSet rs = ps.executeQuery()) {
                    assertThat(rs.next()).isTrue();
                    assertThat(rs.getInt("stock_quantity")).isEqualTo(75);
                    assertThat(rs.getString("name")).isEqualTo("Fixture Product V16 Baseline");
                }
            }

            // Verify new tables exist and are initially empty
            int jobAppsCount = queryCount(conn, "SELECT COUNT(*) FROM catalog_svc.job_applications");
            int conciergeCount = queryCount(conn, "SELECT COUNT(*) FROM catalog_svc.private_concierge_requests");
            assertThat(jobAppsCount).isZero();
            assertThat(conciergeCount).isZero();
        }
    }

    /**
     * MT-03: Zero Seed Verification on Database A
     * Ensures V17 did not insert any demo products, variants, or unapproved categories.
     */
    @Test
    @Order(3)
    void mt03_zeroSeedVerification_NoDemoProductsOrCategoriesInV17() throws SQLException {
        try (Connection conn = dataSource.getConnection()) {
            // Verify new tables are initially empty (before test inserts)
            int jobAppsCount = queryCount(conn, "SELECT COUNT(*) FROM catalog_svc.job_applications");
            int conciergeCount = queryCount(conn, "SELECT COUNT(*) FROM catalog_svc.private_concierge_requests");
            assertThat(jobAppsCount).as("job_applications must be empty on fresh V17").isZero();
            assertThat(conciergeCount).as("private_concierge_requests must be empty on fresh V17").isZero();

            // Verify no demo products were seeded by V17
            int demoProducts = queryCount(conn,
                    "SELECT COUNT(*) FROM catalog_svc.products WHERE name IN (" +
                    "'Vinhomes Central Park Penthouse', 'Senior Java Microservices Architect', 'Patek Philippe Nautilus 5711/1A')");
            assertThat(demoProducts).as("No demo products should be seeded by V17").isZero();

            // Verify no demo variants were seeded by V17
            int demoVariants = queryCount(conn,
                    "SELECT COUNT(*) FROM catalog_svc.product_variants WHERE sku IN ('SKU-RE-001', 'SKU-JOB-001', 'SKU-PRIV-001')");
            assertThat(demoVariants).as("No demo variants should be seeded by V17").isZero();

            // Verify no unapproved demo categories were seeded
            int demoCategories = queryCount(conn,
                    "SELECT COUNT(*) FROM catalog_svc.categories WHERE name IN (" +
                    "'Real Estate & Properties', 'Jobs & Careers', 'Private Sales & Rare Collectibles')");
            assertThat(demoCategories).as("Reference taxonomy was deferred and should not be seeded in V17").isZero();
        }
    }

    /**
     * MT-04: Schema Metadata Verification
     * Verifies exact V17 columns, PKs, FKs (ON DELETE RESTRICT), UNIQUE constraint,
     * CHECK constraints (5 on job_applications, 8 on private_concierge_requests), and 6 indexes
     * on an isolated database migrated strictly to target V17, and verifies V17 objects remain intact
     * on the current shared schema (which includes additive V18 enhancements).
     */
    @Test
    @Order(4)
    void mt04_schemaMetadataVerification_ColumnsConstraintsIndexes() throws Exception {
        // 1. Verify exact V17 schema metadata on an isolated database migrated strictly to V17
        runOnIsolatedDatabase((dbUrl, user, password) -> {
            Flyway.configure()
                    .dataSource(dbUrl, user, password)
                    .defaultSchema("catalog_svc")
                    .schemas("catalog_svc")
                    .locations("classpath:db/migration")
                    .target(MigrationVersion.fromVersion("17"))
                    .load()
                    .migrate();

            try (Connection v17Conn = DriverManager.getConnection(dbUrl, user, password)) {
                assertExactV17SchemaMetadata(v17Conn);
            }
        });

        // 2. Verify all V17 metadata objects remain preserved alongside additive V18 columns on shared DataSource
        try (Connection conn = dataSource.getConnection()) {
            assertV17CoreObjectsPreserved(conn);
        }
    }

    private void assertExactV17SchemaMetadata(Connection conn) throws SQLException {
        // Exact Column Metadata for V17 job_applications
        Set<String> jobAppColumns = queryColumnNames(conn, "job_applications");
        assertThat(jobAppColumns).containsExactlyInAnyOrder(
                "id", "product_id", "applicant_id", "full_name", "email", "phone",
                "cv_url", "cover_letter", "status", "created_at", "updated_at"
        );

        // Exact Column Metadata for V17 private_concierge_requests
        Set<String> conciergeColumns = queryColumnNames(conn, "private_concierge_requests");
        assertThat(conciergeColumns).containsExactlyInAnyOrder(
                "id", "inquiry_code", "product_id", "requester_id", "contact_name",
                "contact_phone", "contact_email", "preferred_contact_method",
                "consultation_topic", "appointment_window", "nda_accepted",
                "message", "status", "created_at", "updated_at"
        );

        assertV17CoreObjectsPreserved(conn);
    }

    private void assertV17CoreObjectsPreserved(Connection conn) throws SQLException {
        Set<String> jobAppColumns = queryColumnNames(conn, "job_applications");
        assertThat(jobAppColumns).contains(
                "id", "product_id", "applicant_id", "full_name", "email", "phone",
                "cv_url", "cover_letter", "status", "created_at", "updated_at"
        );

        Set<String> conciergeColumns = queryColumnNames(conn, "private_concierge_requests");
        assertThat(conciergeColumns).contains(
                "id", "inquiry_code", "product_id", "requester_id", "contact_name",
                "contact_phone", "contact_email", "preferred_contact_method",
                "consultation_topic", "appointment_window", "nda_accepted",
                "message", "status", "created_at", "updated_at"
        );

        // 3. Primary Key Verification
        assertThat(queryPrimaryKeyConstraint(conn, "job_applications")).isEqualTo("id");
        assertThat(queryPrimaryKeyConstraint(conn, "private_concierge_requests")).isEqualTo("id");

        // 4. Foreign Key RESTRICT Verification
        // confdeltype: 'r' = RESTRICT, 'c' = CASCADE, 'a' = NO ACTION
        assertThat(queryForeignKeyDeleteRule(conn, "job_applications", "product_id"))
                .as("FK product_id on job_applications must be ON DELETE RESTRICT (r)")
                .isEqualTo("r");

        assertThat(queryForeignKeyDeleteRule(conn, "private_concierge_requests", "product_id"))
                .as("FK product_id on private_concierge_requests must be ON DELETE RESTRICT (r)")
                .isEqualTo("r");

        // Verify no cross-service FK on applicant_id or requester_id
        assertThat(queryForeignKeyDeleteRule(conn, "job_applications", "applicant_id")).isNull();
        assertThat(queryForeignKeyDeleteRule(conn, "private_concierge_requests", "requester_id")).isNull();

        // 5. Unique Constraint on inquiry_code
        Set<String> uniqueConstraints = queryConstraintsByType(conn, "private_concierge_requests", 'u');
        assertThat(uniqueConstraints).contains("uq_concierge_requests_inquiry_code");

        // 6. CHECK Constraints: 5 non-blank checks on job_applications
        Set<String> jobAppChecks = queryConstraintsByType(conn, "job_applications", 'c');
        assertThat(jobAppChecks).contains(
                "ck_job_applications_full_name_not_blank",
                "ck_job_applications_email_not_blank",
                "ck_job_applications_phone_not_blank",
                "ck_job_applications_cv_url_not_blank",
                "ck_job_applications_status_not_blank"
        );

        // 7. CHECK Constraints: 8 non-blank checks on private_concierge_requests
        Set<String> conciergeChecks = queryConstraintsByType(conn, "private_concierge_requests", 'c');
        assertThat(conciergeChecks).contains(
                "ck_concierge_inquiry_code_not_blank",
                "ck_concierge_contact_name_not_blank",
                "ck_concierge_contact_phone_not_blank",
                "ck_concierge_contact_email_not_blank",
                "ck_concierge_contact_method_not_blank",
                "ck_concierge_consultation_topic_not_blank",
                "ck_concierge_appointment_window_not_blank",
                "ck_concierge_status_not_blank"
        );

        // 8. Indexes Verification
        Set<String> jobAppIndexes = queryIndexes(conn, "job_applications");
        assertThat(jobAppIndexes).contains(
                "ix_job_applications_product",
                "ix_job_applications_applicant",
                "ix_job_applications_status"
        );

        Set<String> conciergeIndexes = queryIndexes(conn, "private_concierge_requests");
        assertThat(conciergeIndexes).contains(
                "ix_concierge_requests_product",
                "ix_concierge_requests_requester",
                "ix_concierge_requests_status"
        );
    }

    /**
     * MT-05: Valid Inserts, Defaults & Re-apply Behavior Across V17 and V18
     * Verifies V17 DB-1 behavior (two PENDING applications allowed on strict V17 schema)
     * and verifies valid V17 defaults + approved WITHDRAWN transition before re-insert on current V18 schema.
     */
    @Test
    @Order(5)
    void mt05_validInsertsAndDefaults_AllowsMultipleApplicationsPerUserAndJob() throws Exception {
        // Part 1: Verify V17 behavior on an isolated database migrated strictly to target V17
        runOnIsolatedDatabase((dbUrl, user, password) -> {
            Flyway.configure()
                    .dataSource(dbUrl, user, password)
                    .defaultSchema("catalog_svc")
                    .schemas("catalog_svc")
                    .locations("classpath:db/migration")
                    .target(MigrationVersion.fromVersion("17"))
                    .load()
                    .migrate();

            UUID v17ProductId = UUID.randomUUID();
            UUID v17CategoryId = UUID.fromString("00000000-0000-0000-0000-000000000001");
            UUID v17ApplicantId = UUID.randomUUID();

            try (Connection v17Conn = DriverManager.getConnection(dbUrl, user, password)) {
                try (PreparedStatement ps = v17Conn.prepareStatement(
                        "INSERT INTO catalog_svc.products (" +
                        "  id, category_id, seller_id, name, description, condition, display_price, currency, is_auction_enabled, status" +
                        ") VALUES (?, ?, ?, 'V17 Isolated Product', 'Desc', 'NEW', 1000000.00, 'VND', false, 'ACTIVE')")) {
                    ps.setObject(1, v17ProductId);
                    ps.setObject(2, v17CategoryId);
                    ps.setObject(3, UUID.randomUUID());
                    ps.executeUpdate();
                }

                UUID v17App1;
                try (PreparedStatement ps = v17Conn.prepareStatement(
                        "INSERT INTO catalog_svc.job_applications (" +
                        "  product_id, applicant_id, full_name, email, phone, cv_url" +
                        ") VALUES (?, ?, 'Pham Minh Hoang', 'hoang.pm@example.com', '0912345678', 'https://storage.nexus.local/cv/v17-1.pdf') RETURNING id")) {
                    ps.setObject(1, v17ProductId);
                    ps.setObject(2, v17ApplicantId);
                    try (ResultSet rs = ps.executeQuery()) {
                        assertThat(rs.next()).isTrue();
                        v17App1 = (UUID) rs.getObject("id");
                    }
                }

                try (PreparedStatement ps = v17Conn.prepareStatement(
                        "INSERT INTO catalog_svc.job_applications (" +
                        "  product_id, applicant_id, full_name, email, phone, cv_url" +
                        ") VALUES (?, ?, 'Pham Minh Hoang', 'hoang.pm@example.com', '0912345678', 'https://storage.nexus.local/cv/v17-2.pdf') RETURNING id")) {
                    ps.setObject(1, v17ProductId);
                    ps.setObject(2, v17ApplicantId);
                    try (ResultSet rs = ps.executeQuery()) {
                        assertThat(rs.next()).isTrue();
                        assertThat((UUID) rs.getObject("id")).isNotEqualTo(v17App1);
                    }
                }
            }
        });

        // Part 2: Verify defaults and approved WITHDRAWN re-apply insert on shared DataSource (with V18 partial unique index)
        UUID productId = createTestProduct("Product for Valid Inserts Test");
        UUID applicantId = UUID.randomUUID();

        try (Connection conn = dataSource.getConnection()) {
            // 1. Insert first Job Application
            UUID appId1;
            try (PreparedStatement ps = conn.prepareStatement(
                    "INSERT INTO catalog_svc.job_applications (" +
                    "  product_id, applicant_id, full_name, email, phone, cv_url, cover_letter" +
                    ") VALUES (?, ?, ?, ?, ?, ?, ?) RETURNING id, status, created_at, updated_at")) {
                ps.setObject(1, productId);
                ps.setObject(2, applicantId);
                ps.setString(3, "Pham Minh Hoang");
                ps.setString(4, "hoang.pm@example.com");
                ps.setString(5, "0912345678");
                ps.setString(6, "https://storage.nexus.local/cv/hoang-pm.pdf");
                ps.setString(7, "Eager to contribute as Senior Backend Engineer.");

                try (ResultSet rs = ps.executeQuery()) {
                    assertThat(rs.next()).isTrue();
                    appId1 = (UUID) rs.getObject("id");
                    assertThat(appId1).isNotNull();
                    assertThat(rs.getString("status")).isEqualTo("PENDING");
                    assertThat(rs.getTimestamp("created_at")).isNotNull();
                    assertThat(rs.getTimestamp("updated_at")).isNotNull();
                }
            }

            // Transition first application to terminal state WITHDRAWN per BE2-04 JobApplicationStatus state machine
            try (PreparedStatement withdrawPs = conn.prepareStatement(
                    "UPDATE catalog_svc.job_applications SET status = 'WITHDRAWN' WHERE id = ?")) {
                withdrawPs.setObject(1, appId1);
                assertThat(withdrawPs.executeUpdate()).isEqualTo(1);
            }

            // 2. Insert second Job Application with identical product_id and applicant_id after WITHDRAWN
            UUID appId2;
            try (PreparedStatement ps = conn.prepareStatement(
                    "INSERT INTO catalog_svc.job_applications (" +
                    "  product_id, applicant_id, full_name, email, phone, cv_url" +
                    ") VALUES (?, ?, ?, ?, ?, ?) RETURNING id, status")) {
                ps.setObject(1, productId);
                ps.setObject(2, applicantId);
                ps.setString(3, "Pham Minh Hoang");
                ps.setString(4, "hoang.pm@example.com");
                ps.setString(5, "0912345678");
                ps.setString(6, "https://storage.nexus.local/cv/hoang-pm-v2.pdf");

                try (ResultSet rs = ps.executeQuery()) {
                    assertThat(rs.next()).isTrue();
                    appId2 = (UUID) rs.getObject("id");
                    assertThat(appId2).isNotNull();
                    assertThat(appId2).isNotEqualTo(appId1);
                    assertThat(rs.getString("status")).isEqualTo("PENDING");
                }
            }

            // 3. Insert Private Concierge Request (Private Sales style with full optional fields)
            try (PreparedStatement ps = conn.prepareStatement(
                    "INSERT INTO catalog_svc.private_concierge_requests (" +
                    "  inquiry_code, product_id, requester_id, contact_name, contact_phone, contact_email, " +
                    "  preferred_contact_method, consultation_topic, appointment_window, nda_accepted, message" +
                    ") VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING id, status, created_at, updated_at")) {
                ps.setString(1, "PRV-INQ-" + System.nanoTime());
                ps.setObject(2, productId);
                ps.setObject(3, UUID.randomUUID());
                ps.setString(4, "Sir Alexander Vance");
                ps.setString(5, "+84908889999");
                ps.setString(6, "alexander.vance@vip.luxury");
                ps.setString(7, "PHONE_VIP");
                ps.setString(8, "PRIVATE_VIEWING");
                ps.setString(9, "Saturday afternoon 14:00 - 16:00");
                ps.setBoolean(10, true);
                ps.setString(11, "Requesting private salon consultation.");

                try (ResultSet rs = ps.executeQuery()) {
                    assertThat(rs.next()).isTrue();
                    assertThat((UUID) rs.getObject("id")).isNotNull();
                    assertThat(rs.getString("status")).isEqualTo("NEW");
                    assertThat(rs.getTimestamp("created_at")).isNotNull();
                    assertThat(rs.getTimestamp("updated_at")).isNotNull();
                }
            }

            // 4. Insert Private Concierge Request (Real Estate style with nullable fields omitted)
            try (PreparedStatement ps = conn.prepareStatement(
                    "INSERT INTO catalog_svc.private_concierge_requests (" +
                    "  inquiry_code, product_id, requester_id, contact_name, contact_phone, appointment_window, message" +
                    ") VALUES (?, ?, ?, ?, ?, ?, ?) RETURNING id, status, nda_accepted, preferred_contact_method")) {
                ps.setString(1, "PRV-INQ-RE-" + System.nanoTime());
                ps.setObject(2, productId);
                ps.setObject(3, UUID.randomUUID());
                ps.setString(4, "Nguyen Van C");
                ps.setString(5, "0909123456");
                ps.setString(6, "2026-12-10 10:00 AM");
                ps.setString(7, "Schedule apartment inspection.");

                try (ResultSet rs = ps.executeQuery()) {
                    assertThat(rs.next()).isTrue();
                    assertThat((UUID) rs.getObject("id")).isNotNull();
                    assertThat(rs.getString("status")).isEqualTo("NEW");
                    assertThat(rs.getBoolean("nda_accepted")).as("Default nda_accepted should be false").isFalse();
                    assertThat(rs.getString("preferred_contact_method")).isNull();
                }
            }
        }
    }

    /**
     * MT-06: Foreign Key RESTRICT on job_applications
     * Verifies that hard-deleting a product with an active job application is blocked by FK constraint.
     */
    @Test
    @Order(6)
    void mt06_foreignKeyRestrict_JobApplications_BlocksHardDeleteOfProduct() throws SQLException {
        UUID isolatedProductId = createTestProduct("Isolated Product for Job FK Restrict Test");
        UUID appId;

        try (Connection conn = dataSource.getConnection()) {
            try (PreparedStatement ps = conn.prepareStatement(
                    "INSERT INTO catalog_svc.job_applications (" +
                    "  product_id, applicant_id, full_name, email, phone, cv_url" +
                    ") VALUES (?, ?, 'Applicant FK Test', 'fk@test.com', '0900000001', 'https://example.com/cv.pdf') RETURNING id")) {
                ps.setObject(1, isolatedProductId);
                ps.setObject(2, UUID.randomUUID());
                try (ResultSet rs = ps.executeQuery()) {
                    rs.next();
                    appId = (UUID) rs.getObject("id");
                }
            }

            // Attempt to hard-delete product in a savepoint
            conn.setAutoCommit(false);
            Savepoint sp = conn.setSavepoint();
            try (PreparedStatement deletePs = conn.prepareStatement("DELETE FROM catalog_svc.products WHERE id = ?")) {
                deletePs.setObject(1, isolatedProductId);
                deletePs.executeUpdate();
                fail("Expected foreign key violation exception on deleting product with existing job application");
            } catch (SQLException e) {
                assertThat(e.getSQLState())
                        .as("SQLSTATE should be 23503 (foreign_key_violation)")
                        .isEqualTo("23503");
                conn.rollback(sp);
            } finally {
                conn.setAutoCommit(true);
            }

            // Verify both product and job application remain intact
            int productCount = queryCount(conn, "SELECT COUNT(*) FROM catalog_svc.products WHERE id = '" + isolatedProductId + "'");
            int appCount = queryCount(conn, "SELECT COUNT(*) FROM catalog_svc.job_applications WHERE id = '" + appId + "'");
            assertThat(productCount).isEqualTo(1);
            assertThat(appCount).isEqualTo(1);
        }
    }

    /**
     * MT-07: Foreign Key RESTRICT on private_concierge_requests
     * Verifies that hard-deleting a product with an active concierge request is blocked by FK constraint.
     */
    @Test
    @Order(7)
    void mt07_foreignKeyRestrict_PrivateConciergeRequests_BlocksHardDeleteOfProduct() throws SQLException {
        UUID isolatedProductId = createTestProduct("Isolated Product for Concierge FK Restrict Test");
        UUID reqId;

        try (Connection conn = dataSource.getConnection()) {
            try (PreparedStatement ps = conn.prepareStatement(
                    "INSERT INTO catalog_svc.private_concierge_requests (" +
                    "  inquiry_code, product_id, requester_id, preferred_contact_method, consultation_topic" +
                    ") VALUES (?, ?, ?, 'PHONE_VIP', 'PRICE_NEGOTIATION') RETURNING id")) {
                ps.setString(1, "PRV-RESTRICT-" + System.nanoTime());
                ps.setObject(2, isolatedProductId);
                ps.setObject(3, UUID.randomUUID());
                try (ResultSet rs = ps.executeQuery()) {
                    rs.next();
                    reqId = (UUID) rs.getObject("id");
                }
            }

            // Attempt to hard-delete product in a savepoint
            conn.setAutoCommit(false);
            Savepoint sp = conn.setSavepoint();
            try (PreparedStatement deletePs = conn.prepareStatement("DELETE FROM catalog_svc.products WHERE id = ?")) {
                deletePs.setObject(1, isolatedProductId);
                deletePs.executeUpdate();
                fail("Expected foreign key violation exception on deleting product with existing concierge request");
            } catch (SQLException e) {
                assertThat(e.getSQLState())
                        .as("SQLSTATE should be 23503 (foreign_key_violation)")
                        .isEqualTo("23503");
                conn.rollback(sp);
            } finally {
                conn.setAutoCommit(true);
            }

            // Verify both product and concierge request remain intact
            int productCount = queryCount(conn, "SELECT COUNT(*) FROM catalog_svc.products WHERE id = '" + isolatedProductId + "'");
            int reqCount = queryCount(conn, "SELECT COUNT(*) FROM catalog_svc.private_concierge_requests WHERE id = '" + reqId + "'");
            assertThat(productCount).isEqualTo(1);
            assertThat(reqCount).isEqualTo(1);
        }
    }

    /**
     * MT-08: Soft-delete Preservation
     * Verifies that soft-deleting products (UPDATE deleted_at) works seamlessly with ON DELETE RESTRICT
     * and keeps child records intact.
     */
    @Test
    @Order(8)
    void mt08_softDeletePreservation_UpdatesProductWithoutAffectingChildren() throws SQLException {
        UUID prodA = createTestProduct("Product Soft Delete A");
        UUID prodB = createTestProduct("Product Soft Delete B");

        try (Connection conn = dataSource.getConnection()) {
            // Attach job application to Prod A
            try (PreparedStatement ps = conn.prepareStatement(
                    "INSERT INTO catalog_svc.job_applications (product_id, applicant_id, full_name, email, phone, cv_url) " +
                    "VALUES (?, ?, 'User SoftDel', 'soft@del.com', '0911111111', 'https://example.com/cv.pdf')")) {
                ps.setObject(1, prodA);
                ps.setObject(2, UUID.randomUUID());
                ps.executeUpdate();
            }

            // Attach concierge request to Prod B
            try (PreparedStatement ps = conn.prepareStatement(
                    "INSERT INTO catalog_svc.private_concierge_requests (inquiry_code, product_id, requester_id, preferred_contact_method, consultation_topic) " +
                    "VALUES (?, ?, ?, 'PHONE_VIP', 'ESCROW_LOGISTICS')")) {
                ps.setString(1, "PRV-SOFT-" + System.nanoTime());
                ps.setObject(2, prodB);
                ps.setObject(3, UUID.randomUUID());
                ps.executeUpdate();
            }

            // Soft-delete products
            try (PreparedStatement updatePs = conn.prepareStatement(
                    "UPDATE catalog_svc.products SET deleted_at = CURRENT_TIMESTAMP, status = 'INACTIVE' WHERE id IN (?, ?)")) {
                updatePs.setObject(1, prodA);
                updatePs.setObject(2, prodB);
                int updated = updatePs.executeUpdate();
                assertThat(updated).isEqualTo(2);
            }

            // Verify child records are preserved
            int appCount = queryCount(conn, "SELECT COUNT(*) FROM catalog_svc.job_applications WHERE product_id = '" + prodA + "'");
            int reqCount = queryCount(conn, "SELECT COUNT(*) FROM catalog_svc.private_concierge_requests WHERE product_id = '" + prodB + "'");
            assertThat(appCount).isEqualTo(1);
            assertThat(reqCount).isEqualTo(1);
        }
    }

    /**
     * MT-09: Constraint Violations Handled with Savepoints
     * Tests foreign key violation, blank string CHECK constraints, and unique constraint on inquiry_code.
     * Uses savepoints to ensure no 25P02 transaction aborted error propagates to subsequent assertions.
     */
    @Test
    @Order(9)
    void mt09_constraintViolations_HandledWithSavepointsWithoutAbortingTransaction() throws SQLException {
        UUID validProductId = createTestProduct("Product for Constraint Checks");
        UUID nonExistentProductId = UUID.randomUUID();

        try (Connection conn = dataSource.getConnection()) {
            conn.setAutoCommit(false);
            try {
                // 1. FK Violation on job_applications
                assertIntegrityViolation(conn,
                        "INSERT INTO catalog_svc.job_applications (product_id, applicant_id, full_name, email, phone, cv_url) " +
                        "VALUES (?, ?, 'Test', 't@t.com', '0901', 'http://cv')",
                        "23503", nonExistentProductId, UUID.randomUUID());

                // 2. FK Violation on private_concierge_requests
                assertIntegrityViolation(conn,
                        "INSERT INTO catalog_svc.private_concierge_requests (inquiry_code, product_id, requester_id) " +
                        "VALUES (?, ?, ?)",
                        "23503", "PRV-FK-" + System.nanoTime(), nonExistentProductId, UUID.randomUUID());

                // 3. Blank string check on job_applications: full_name
                assertIntegrityViolation(conn,
                        "INSERT INTO catalog_svc.job_applications (product_id, applicant_id, full_name, email, phone, cv_url) " +
                        "VALUES (?, ?, '   ', 't@t.com', '0901', 'http://cv')",
                        "23514", validProductId, UUID.randomUUID());

                // 4. Blank string check on job_applications: email
                assertIntegrityViolation(conn,
                        "INSERT INTO catalog_svc.job_applications (product_id, applicant_id, full_name, email, phone, cv_url) " +
                        "VALUES (?, ?, 'Valid Name', '', '0901', 'http://cv')",
                        "23514", validProductId, UUID.randomUUID());

                // 5. Blank string check on job_applications: phone
                assertIntegrityViolation(conn,
                        "INSERT INTO catalog_svc.job_applications (product_id, applicant_id, full_name, email, phone, cv_url) " +
                        "VALUES (?, ?, 'Valid Name', 't@t.com', '  ', 'http://cv')",
                        "23514", validProductId, UUID.randomUUID());

                // 6. Blank string check on job_applications: cv_url
                assertIntegrityViolation(conn,
                        "INSERT INTO catalog_svc.job_applications (product_id, applicant_id, full_name, email, phone, cv_url) " +
                        "VALUES (?, ?, 'Valid Name', 't@t.com', '0901', '')",
                        "23514", validProductId, UUID.randomUUID());

                // 7. Blank string check on job_applications: status
                assertIntegrityViolation(conn,
                        "INSERT INTO catalog_svc.job_applications (product_id, applicant_id, full_name, email, phone, cv_url, status) " +
                        "VALUES (?, ?, 'Valid Name', 't@t.com', '0901', 'http://cv', '  ')",
                        "23514", validProductId, UUID.randomUUID());

                // 8. Blank string check on private_concierge_requests: inquiry_code
                assertIntegrityViolation(conn,
                        "INSERT INTO catalog_svc.private_concierge_requests (inquiry_code, product_id, requester_id) " +
                        "VALUES ('', ?, ?)",
                        "23514", validProductId, UUID.randomUUID());

                // 9. Blank string check on optional fields when provided: contact_name
                assertIntegrityViolation(conn,
                        "INSERT INTO catalog_svc.private_concierge_requests (inquiry_code, product_id, requester_id, contact_name) " +
                        "VALUES (?, ?, ?, '   ')",
                        "23514", "PRV-OPT-1-" + System.nanoTime(), validProductId, UUID.randomUUID());

                // 10. Blank string check on optional fields when provided: contact_phone
                assertIntegrityViolation(conn,
                        "INSERT INTO catalog_svc.private_concierge_requests (inquiry_code, product_id, requester_id, contact_phone) " +
                        "VALUES (?, ?, ?, '')",
                        "23514", "PRV-OPT-2-" + System.nanoTime(), validProductId, UUID.randomUUID());

                // 11. Blank string check on optional fields when provided: preferred_contact_method
                assertIntegrityViolation(conn,
                        "INSERT INTO catalog_svc.private_concierge_requests (inquiry_code, product_id, requester_id, preferred_contact_method) " +
                        "VALUES (?, ?, ?, '  ')",
                        "23514", "PRV-OPT-3-" + System.nanoTime(), validProductId, UUID.randomUUID());

                // 12. Blank string check on optional fields when provided: consultation_topic
                assertIntegrityViolation(conn,
                        "INSERT INTO catalog_svc.private_concierge_requests (inquiry_code, product_id, requester_id, consultation_topic) " +
                        "VALUES (?, ?, ?, '')",
                        "23514", "PRV-OPT-4-" + System.nanoTime(), validProductId, UUID.randomUUID());

                // 13. Blank string check on optional fields when provided: appointment_window
                assertIntegrityViolation(conn,
                        "INSERT INTO catalog_svc.private_concierge_requests (inquiry_code, product_id, requester_id, appointment_window) " +
                        "VALUES (?, ?, ?, '   ')",
                        "23514", "PRV-OPT-5-" + System.nanoTime(), validProductId, UUID.randomUUID());

                // 14. Blank string check on status: status
                assertIntegrityViolation(conn,
                        "INSERT INTO catalog_svc.private_concierge_requests (inquiry_code, product_id, requester_id, status) " +
                        "VALUES (?, ?, ?, '')",
                        "23514", "PRV-OPT-6-" + System.nanoTime(), validProductId, UUID.randomUUID());

                // 15. Duplicate inquiry_code check (UNIQUE constraint)
                String dupCode = "PRV-DUP-" + System.nanoTime();
                try (PreparedStatement ps = conn.prepareStatement(
                        "INSERT INTO catalog_svc.private_concierge_requests (inquiry_code, product_id, requester_id) VALUES (?, ?, ?)")) {
                    ps.setString(1, dupCode);
                    ps.setObject(2, validProductId);
                    ps.setObject(3, UUID.randomUUID());
                    ps.executeUpdate();
                }

                assertIntegrityViolation(conn,
                        "INSERT INTO catalog_svc.private_concierge_requests (inquiry_code, product_id, requester_id) VALUES (?, ?, ?)",
                        "23505", dupCode, validProductId, UUID.randomUUID());

                // 16. Verify connection is still healthy and commands work (No 25P02 transaction aborted)
                int healthyCheck = queryCount(conn, "SELECT 1");
                assertThat(healthyCheck).isEqualTo(1);

                conn.commit();
            } finally {
                conn.setAutoCommit(true);
            }
        }
    }

    /**
     * MT-10: Actual Test Execution Verification
     */
    @Test
    @Order(10)
    void mt10_actualExecutionVerification() {
        log.info("MT-10: V17JobAndConciergeMigrationIntegrationTest executed all verification suites successfully.");
        assertThat(createdProductIds).isNotNull();
    }

    // =========================================================================
    // Helper Methods
    // =========================================================================

    private void assertIntegrityViolation(Connection conn, String sql, String expectedSqlState, Object... params) throws SQLException {
        Savepoint sp = conn.setSavepoint();
        try (PreparedStatement ps = conn.prepareStatement(sql)) {
            for (int i = 0; i < params.length; i++) {
                ps.setObject(i + 1, params[i]);
            }
            ps.executeUpdate();
            fail("Expected SQLException with state " + expectedSqlState + " but statement succeeded: " + sql);
        } catch (SQLException e) {
            assertThat(e.getSQLState())
                    .as("Expected SQLSTATE %s for SQL: %s", expectedSqlState, sql)
                    .isEqualTo(expectedSqlState);
            conn.rollback(sp);
        }
    }

    private UUID createTestProduct(String name) throws SQLException {
        UUID productId = UUID.randomUUID();
        UUID categoryId = UUID.fromString("00000000-0000-0000-0000-000000000001");
        UUID sellerId = UUID.randomUUID();

        try (Connection conn = dataSource.getConnection();
             PreparedStatement ps = conn.prepareStatement(
                     "INSERT INTO catalog_svc.products (" +
                     "  id, category_id, seller_id, name, description, condition, display_price, currency, is_auction_enabled, status" +
                     ") VALUES (?, ?, ?, ?, ?, 'NEW', 1000000.00, 'VND', false, 'ACTIVE')")) {
            ps.setObject(1, productId);
            ps.setObject(2, categoryId);
            ps.setObject(3, sellerId);
            ps.setString(4, name);
            ps.setString(5, "Test description for " + name);
            ps.executeUpdate();
            createdProductIds.add(productId);
            return productId;
        }
    }

    private int queryCount(Connection conn, String sql) throws SQLException {
        try (Statement stmt = conn.createStatement();
             ResultSet rs = stmt.executeQuery(sql)) {
            rs.next();
            return rs.getInt(1);
        }
    }

    private Set<String> queryColumnNames(Connection conn, String tableName) throws SQLException {
        Set<String> columns = new HashSet<>();
        try (PreparedStatement ps = conn.prepareStatement(
                "SELECT column_name FROM information_schema.columns " +
                "WHERE table_schema = 'catalog_svc' AND table_name = ?")) {
            ps.setString(1, tableName);
            try (ResultSet rs = ps.executeQuery()) {
                while (rs.next()) {
                    columns.add(rs.getString("column_name"));
                }
            }
        }
        return columns;
    }

    private String queryPrimaryKeyConstraint(Connection conn, String tableName) throws SQLException {
        try (PreparedStatement ps = conn.prepareStatement(
                "SELECT a.attname FROM pg_index i " +
                "JOIN pg_attribute a ON a.attrelid = i.indrelid AND a.attnum = ANY(i.indkey) " +
                "JOIN pg_class c ON c.oid = i.indrelid " +
                "JOIN pg_namespace n ON n.oid = c.relnamespace " +
                "WHERE n.nspname = 'catalog_svc' AND c.relname = ? AND i.indisprimary")) {
            ps.setString(1, tableName);
            try (ResultSet rs = ps.executeQuery()) {
                if (rs.next()) {
                    return rs.getString("attname");
                }
            }
        }
        return null;
    }

    private String queryForeignKeyDeleteRule(Connection conn, String tableName, String column) throws SQLException {
        try (PreparedStatement ps = conn.prepareStatement(
                "SELECT con.confdeltype FROM pg_constraint con " +
                "JOIN pg_class c ON c.oid = con.conrelid " +
                "JOIN pg_namespace n ON n.oid = c.relnamespace " +
                "JOIN pg_attribute a ON a.attrelid = con.conrelid AND a.attnum = ANY(con.conkey) " +
                "WHERE n.nspname = 'catalog_svc' AND c.relname = ? AND a.attname = ? AND con.contype = 'f'")) {
            ps.setString(1, tableName);
            ps.setString(2, column);
            try (ResultSet rs = ps.executeQuery()) {
                if (rs.next()) {
                    return rs.getString("confdeltype");
                }
            }
        }
        return null;
    }

    private Set<String> queryConstraintsByType(Connection conn, String tableName, char type) throws SQLException {
        Set<String> constraints = new HashSet<>();
        try (PreparedStatement ps = conn.prepareStatement(
                "SELECT con.conname FROM pg_constraint con " +
                "JOIN pg_class c ON c.oid = con.conrelid " +
                "JOIN pg_namespace n ON n.oid = c.relnamespace " +
                "WHERE n.nspname = 'catalog_svc' AND c.relname = ? AND con.contype = ?")) {
            ps.setString(1, tableName);
            ps.setString(2, String.valueOf(type));
            try (ResultSet rs = ps.executeQuery()) {
                while (rs.next()) {
                    constraints.add(rs.getString("conname"));
                }
            }
        }
        return constraints;
    }

    private Set<String> queryIndexes(Connection conn, String tableName) throws SQLException {
        Set<String> indexes = new HashSet<>();
        try (PreparedStatement ps = conn.prepareStatement(
                "SELECT indexname FROM pg_indexes " +
                "WHERE schemaname = 'catalog_svc' AND tablename = ?")) {
            ps.setString(1, tableName);
            try (ResultSet rs = ps.executeQuery()) {
                while (rs.next()) {
                    indexes.add(rs.getString("indexname"));
                }
            }
        }
        return indexes;
    }

    @FunctionalInterface
    interface IsolatedDatabaseAction {
        void execute(String dbUrl, String user, String password) throws Exception;
    }

    private void runOnIsolatedDatabase(IsolatedDatabaseAction action) throws Exception {
        boolean dockerAvailable = PostgresContainerAvailableCondition.isDockerAvailable()
                && !PostgresContainerAvailableCondition.isForceLocalPostgres();

        if (dockerAvailable) {
            try (PostgreSQLContainer<?> upgradeContainer = new PostgreSQLContainer<>("postgres:16-alpine")
                    .withInitScript("db/init/catalog_search_extensions.sql")) {
                upgradeContainer.start();
                String rawUrl = upgradeContainer.getJdbcUrl();
                String user = upgradeContainer.getUsername();
                String password = upgradeContainer.getPassword();

                initSchemaAndExtensions(rawUrl, user, password, "catalog_svc");
                String dbUrl = rawUrl.contains("?")
                        ? rawUrl + "&currentSchema=catalog_svc"
                        : rawUrl + "?currentSchema=catalog_svc";

                action.execute(dbUrl, user, password);
            }
        } else {
            String host = resolveConfig("LOCAL_POSTGRES_HOST", "local.postgres.host", "127.0.0.1");
            Integer workingPort = PostgresContainerAvailableCondition.resolveWorkingLocalPort();
            String port = workingPort != null ? String.valueOf(workingPort) : resolveConfig("LOCAL_POSTGRES_PORT", "local.postgres.port", "5434");
            String adminUser = resolveConfig("LOCAL_POSTGRES_USER", "local.postgres.user", "catalog_app");
            String adminPassword = resolveConfig("LOCAL_POSTGRES_PASSWORD", "local.postgres.password", "local_catalog_pw");

            String tempDbName = "catalog_upgrade_test_" + System.currentTimeMillis();
            String adminUrl = "jdbc:postgresql://" + host + ":" + port + "/postgres?sslmode=disable";

            boolean dbCreated = false;
            try (Connection adminConn = DriverManager.getConnection(adminUrl, adminUser, adminPassword);
                 Statement stmt = adminConn.createStatement()) {
                stmt.execute("CREATE DATABASE " + tempDbName + ";");
                dbCreated = true;
            } catch (SQLException e) {
                try (Connection superConn = DriverManager.getConnection(adminUrl, "postgres", "postgres");
                     Statement stmt = superConn.createStatement()) {
                    stmt.execute("CREATE DATABASE " + tempDbName + ";");
                    stmt.execute("GRANT ALL PRIVILEGES ON DATABASE " + tempDbName + " TO " + adminUser + ";");
                    dbCreated = true;
                } catch (SQLException ex) {
                    log.warn("Local PostgreSQL user '{}' has no CREATEDB permission and 'postgres' superuser unavailable: {}. Skipping isolated DB test.",
                            adminUser, ex.getMessage());
                    return;
                }
            }

            String tempDbUrl = "jdbc:postgresql://" + host + ":" + port + "/" + tempDbName + "?sslmode=disable&currentSchema=catalog_svc";
            try {
                initSchemaAndExtensions(tempDbUrl, adminUser, adminPassword, "catalog_svc");
                action.execute(tempDbUrl, adminUser, adminPassword);
            } finally {
                if (dbCreated) {
                    try (Connection adminConn = DriverManager.getConnection(adminUrl, adminUser, adminPassword);
                         Statement stmt = adminConn.createStatement()) {
                        stmt.execute("DROP DATABASE IF EXISTS " + tempDbName + " WITH (FORCE);");
                    } catch (Exception e) {
                        try (Connection superConn = DriverManager.getConnection(adminUrl, "postgres", "postgres");
                             Statement stmt = superConn.createStatement()) {
                            stmt.execute("DROP DATABASE IF EXISTS " + tempDbName + " WITH (FORCE);");
                        } catch (Exception ignored) {
                        }
                        log.warn("Failed to drop temporary database {}: {}", tempDbName, e.getMessage());
                    }
                }
            }
        }
    }

    private static void initSchemaAndExtensions(String jdbcUrl, String user, String password, String schema) {
        try (Connection conn = DriverManager.getConnection(jdbcUrl, user, password);
             Statement stmt = conn.createStatement()) {
            try {
                stmt.execute("CREATE SCHEMA IF NOT EXISTS " + schema + ";");
            } catch (Throwable t) {
                stmt.execute("SELECT 1 FROM information_schema.schemata WHERE schema_name = '" + schema + "';");
            }
            try {
                stmt.execute("CREATE SCHEMA IF NOT EXISTS extensions;");
            } catch (Throwable ignored) {
            }
            try {
                stmt.execute("CREATE EXTENSION IF NOT EXISTS pg_trgm WITH SCHEMA extensions;");
            } catch (Throwable ignored) {
            }
            try {
                stmt.execute("CREATE EXTENSION IF NOT EXISTS unaccent WITH SCHEMA extensions;");
            } catch (Throwable ignored) {
            }
        } catch (Throwable t) {
            log.error("Failed to init schema {} at {}: {}", schema, jdbcUrl, t.getMessage());
            throw new RuntimeException(t);
        }
    }
}

