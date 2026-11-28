package com.nexus.catalog.infrastructure.persistence;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.nexus.catalog.domain.model.ProductDomainType;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Statement;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.atomic.AtomicInteger;
import javax.sql.DataSource;
import org.flywaydb.core.Flyway;
import org.flywaydb.core.api.FlywayException;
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
import org.springframework.data.domain.PageRequest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.testcontainers.containers.PostgreSQLContainer;

/**
 * Comprehensive Integration Test for Flyway Migration V18:
 * Concurrency Constraints, CV Metadata, Concierge Enhancements & Category Domain.
 * Covers all 20 required verification scenarios (MT-01 to MT-20).
 */
@DataJpaTest
@AutoConfigureTestDatabase(replace = AutoConfigureTestDatabase.Replace.NONE)
@Transactional(propagation = Propagation.NOT_SUPPORTED)
@TestMethodOrder(MethodOrderer.OrderAnnotation.class)
@TestInstance(TestInstance.Lifecycle.PER_CLASS)
class V18JobCvConciergeMigrationIntegrationTest extends AbstractPostgresIntegrationTest {

    private static final Logger log = LoggerFactory.getLogger(V18JobCvConciergeMigrationIntegrationTest.class);

    @Autowired
    private DataSource dataSource;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @Autowired
    private CategoryJpaRepository categoryRepository;

    private final List<UUID> createdProductIds = new ArrayList<>();
    private final List<UUID> createdCategoryIds = new ArrayList<>();
    private final List<UUID> createdCvFileIds = new ArrayList<>();

    @AfterAll
    void tearDown() {
        if (createdProductIds.isEmpty() && createdCategoryIds.isEmpty() && createdCvFileIds.isEmpty()) {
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
            for (UUID cvId : createdCvFileIds) {
                try (PreparedStatement ps = conn.prepareStatement("DELETE FROM catalog_svc.job_application_cv_files WHERE id = ?")) {
                    ps.setObject(1, cvId);
                    ps.executeUpdate();
                } catch (SQLException e) {
                    log.warn("Error cleaning up test CV file {}: {}", cvId, e.getMessage());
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
     * Verifies that Flyway applied V1..V18 successfully on Database A and recorded V18 in flyway_schema_history.
     */
    @Test
    @Order(1)
    void mt01_freshMigration_V1ToV18_AppliedSuccessfully() throws SQLException {
        try (Connection conn = dataSource.getConnection();
             PreparedStatement ps = conn.prepareStatement(
                     "SELECT version, description, type, script, success, installed_on " +
                     "FROM catalog_svc.flyway_schema_history WHERE version = '18'")) {
            try (ResultSet rs = ps.executeQuery()) {
                assertThat(rs.next()).as("Flyway schema history should contain migration version 18").isTrue();
                assertThat(rs.getString("version")).isEqualTo("18");
                assertThat(rs.getString("script")).isEqualTo("V18__enhance_job_applications_cv_concierge_and_category_domain.sql");
                assertThat(rs.getBoolean("success")).isTrue();
                assertThat(rs.getTimestamp("installed_on")).isNotNull();
            }
        }
    }

    /**
     * MT-02 & MT-03: Upgrade Migration Verification (Database B - Isolated Environment)
     * Migrates to V17, inserts V17 data fixtures, upgrades to V18, and asserts existing data preserved.
     */
    @Test
    @Order(2)
    void mt02_upgradeMigration_V17ToV18_PreservesExistingData_ZeroDemoSeed() throws Exception {
        runOnIsolatedDatabase((dbUrl, user, password) -> {
            // Step 1: Migrate up to V17 on Database B
            Flyway flywayV17 = Flyway.configure()
                    .dataSource(dbUrl, user, password)
                    .defaultSchema("catalog_svc")
                    .schemas("catalog_svc")
                    .locations("classpath:db/migration")
                    .target(MigrationVersion.fromVersion("17"))
                    .load();
            flywayV17.migrate();

            UUID fixtureProductId = UUID.randomUUID();
            UUID fixtureSellerId = UUID.randomUUID();
            UUID fixtureCategoryId = UUID.fromString("00000000-0000-0000-0000-000000000001");
            UUID fixtureApplicantId = UUID.randomUUID();
            UUID fixtureAppId = UUID.randomUUID();
            UUID fixtureConciergeId = UUID.randomUUID();

            int categoriesBefore;
            int productsBefore;

            try (Connection conn = DriverManager.getConnection(dbUrl, user, password)) {
                // Insert product fixture
                try (PreparedStatement psProd = conn.prepareStatement(
                        "INSERT INTO catalog_svc.products (" +
                        "  id, category_id, seller_id, name, description, condition, display_price, currency, is_auction_enabled, status" +
                        ") VALUES (?, ?, ?, ?, ?, 'NEW', 1500000.00, 'VND', false, 'ACTIVE')")) {
                    psProd.setObject(1, fixtureProductId);
                    psProd.setObject(2, fixtureCategoryId);
                    psProd.setObject(3, fixtureSellerId);
                    psProd.setString(4, "Fixture Product V17 Baseline");
                    psProd.setString(5, "Testing data preservation during V18 upgrade");
                    psProd.executeUpdate();
                }

                // Insert V17 job application fixture (without cv_file_id, valid status PENDING)
                try (PreparedStatement psApp = conn.prepareStatement(
                        "INSERT INTO catalog_svc.job_applications (" +
                        "  id, product_id, applicant_id, full_name, email, phone, cv_url, cover_letter, status" +
                        ") VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'PENDING')")) {
                    psApp.setObject(1, fixtureAppId);
                    psApp.setObject(2, fixtureProductId);
                    psApp.setObject(3, fixtureApplicantId);
                    psApp.setString(4, "Le Van C");
                    psApp.setString(5, "levanc@example.com");
                    psApp.setString(6, "0912345678");
                    psApp.setString(7, "https://storage.example.com/legacy-cv.pdf");
                    psApp.setString(8, "Cover letter legacy");
                    psApp.executeUpdate();
                }

                // Insert V17 concierge request fixture (status NEW, inquiry_code)
                try (PreparedStatement psCon = conn.prepareStatement(
                        "INSERT INTO catalog_svc.private_concierge_requests (" +
                        "  id, inquiry_code, product_id, requester_id, contact_name, contact_phone, status" +
                        ") VALUES (?, 'PRV-INQ-UPG-001', ?, ?, 'Pham Van D', '0987654321', 'NEW')")) {
                    psCon.setObject(1, fixtureConciergeId);
                    psCon.setObject(2, fixtureProductId);
                    psCon.setObject(3, fixtureApplicantId);
                    psCon.executeUpdate();
                }

                categoriesBefore = queryCount(conn, "SELECT COUNT(*) FROM catalog_svc.categories");
                productsBefore = queryCount(conn, "SELECT COUNT(*) FROM catalog_svc.products");
            }

            // Step 2: Migrate Database B strictly to target V18
            Flyway flywayV18 = Flyway.configure()
                    .dataSource(dbUrl, user, password)
                    .defaultSchema("catalog_svc")
                    .schemas("catalog_svc")
                    .locations("classpath:db/migration")
                    .target(MigrationVersion.fromVersion("18"))
                    .load();
            flywayV18.migrate();

            // Step 3: Verify post-migration state on Database B
            try (Connection conn = DriverManager.getConnection(dbUrl, user, password)) {
                // Verify V18 record in schema history
                try (PreparedStatement ps = conn.prepareStatement(
                        "SELECT version, script, success FROM catalog_svc.flyway_schema_history WHERE version = '18'")) {
                    try (ResultSet rs = ps.executeQuery()) {
                        assertThat(rs.next()).isTrue();
                        assertThat(rs.getString("script")).isEqualTo("V18__enhance_job_applications_cv_concierge_and_category_domain.sql");
                        assertThat(rs.getBoolean("success")).isTrue();
                    }
                }

                // MT-03: Existing product and application data preserved
                int productsAfter = queryCount(conn, "SELECT COUNT(*) FROM catalog_svc.products");
                assertThat(productsAfter).isEqualTo(productsBefore);

                // Categories increased by exactly 3 (the 3 Reference Global Root Categories)
                int categoriesAfter = queryCount(conn, "SELECT COUNT(*) FROM catalog_svc.categories");
                assertThat(categoriesAfter).isEqualTo(categoriesBefore + 3);

                // Verify legacy job_application preserved with cv_file_id NULL
                try (PreparedStatement ps = conn.prepareStatement(
                        "SELECT id, cv_url, cv_file_id, cv_file_name, status FROM catalog_svc.job_applications WHERE id = ?")) {
                    ps.setObject(1, fixtureAppId);
                    try (ResultSet rs = ps.executeQuery()) {
                        assertThat(rs.next()).isTrue();
                        assertThat(rs.getString("cv_url")).isEqualTo("https://storage.example.com/legacy-cv.pdf");
                        assertThat(rs.getObject("cv_file_id")).isNull();
                        assertThat(rs.getObject("cv_file_name")).isNull();
                        assertThat(rs.getString("status")).isEqualTo("PENDING");
                    }
                }

                // Verify legacy concierge request preserved with budget_range NULL
                try (PreparedStatement ps = conn.prepareStatement(
                        "SELECT id, inquiry_code, budget_range, status FROM catalog_svc.private_concierge_requests WHERE id = ?")) {
                    ps.setObject(1, fixtureConciergeId);
                    try (ResultSet rs = ps.executeQuery()) {
                        assertThat(rs.next()).isTrue();
                        assertThat(rs.getString("inquiry_code")).isEqualTo("PRV-INQ-UPG-001");
                        assertThat(rs.getObject("budget_range")).isNull();
                        assertThat(rs.getString("status")).isEqualTo("NEW");
                    }
                }
            }
        });
    }

    /**
     * MT-04: Metadata Verification (Tables, Columns, Indexes, Constraints)
     */
    @Test
    @Order(4)
    void mt04_verifySchemaMetadata_ColumnsConstraintsAndIndexes() throws SQLException {
        try (Connection conn = dataSource.getConnection()) {
            // Verify job_application_cv_files columns
            assertThat(columnExists(conn, "job_application_cv_files", "id")).isTrue();
            assertThat(columnExists(conn, "job_application_cv_files", "applicant_id")).isTrue();
            assertThat(columnExists(conn, "job_application_cv_files", "object_key")).isTrue();
            assertThat(columnExists(conn, "job_application_cv_files", "original_filename")).isTrue();
            assertThat(columnExists(conn, "job_application_cv_files", "content_type")).isTrue();
            assertThat(columnExists(conn, "job_application_cv_files", "file_size")).isTrue();
            assertThat(columnExists(conn, "job_application_cv_files", "sha256_checksum")).isTrue();
            assertThat(columnExists(conn, "job_application_cv_files", "status")).isTrue();

            // Verify job_applications columns
            assertThat(columnExists(conn, "job_applications", "cv_file_id")).isTrue();
            assertThat(columnExists(conn, "job_applications", "cv_file_name")).isTrue();

            // Verify private_concierge_requests columns
            assertThat(columnExists(conn, "private_concierge_requests", "budget_range")).isTrue();

            // Verify categories column
            assertThat(columnExists(conn, "categories", "domain_type")).isTrue();

            // Verify indexes
            assertThat(indexExists(conn, "uq_job_applications_active_product_applicant")).isTrue();
            assertThat(indexExists(conn, "uq_job_applications_cv_file_id")).isTrue();
            assertThat(indexExists(conn, "ix_job_application_cv_files_applicant")).isTrue();
            assertThat(indexExists(conn, "ix_job_application_cv_files_status")).isTrue();
            assertThat(indexExists(conn, "ix_categories_domain_type")).isTrue();
        }
    }

    /**
     * MT-05 & MT-06: One applicant has one active application. Active duplicate throws SQLSTATE 23505.
     */
    @Test
    @Order(5)
    void mt05_mt06_oneActiveApplicationPerJobAndApplicant_DuplicateThrows23505() throws SQLException {
        UUID productId = createFixtureProduct("Job Product MT-05");
        UUID applicantId = UUID.randomUUID();

        try (Connection conn = dataSource.getConnection()) {
            // 1. First active application (PENDING) -> succeeds
            UUID appId1 = UUID.randomUUID();
            insertJobApplication(conn, appId1, productId, applicantId, "Applicant One", "app1@test.com", "0901111111", "https://cv/1.pdf", "PENDING", null, null);

            // 2. Second active application (REVIEWING) for same (product_id, applicant_id) -> must fail with 23505
            UUID appId2 = UUID.randomUUID();
            assertThatThrownBy(() -> insertJobApplication(conn, appId2, productId, applicantId, "Applicant One", "app1@test.com", "0901111111", "https://cv/2.pdf", "REVIEWING", null, null))
                    .isInstanceOf(SQLException.class)
                    .satisfies(ex -> {
                        SQLException sqlEx = (SQLException) ex;
                        assertThat(sqlEx.getSQLState()).isEqualTo("23505");
                        assertThat(sqlEx.getMessage()).contains("uq_job_applications_active_product_applicant");
                    });
        }
    }

    /**
     * MT-07: REJECTED or WITHDRAWN application allows creating a new active application (Re-apply).
     */
    @Test
    @Order(7)
    void mt07_reapplyAllowedAfterRejectedOrWithdrawn() throws SQLException {
        UUID productId = createFixtureProduct("Job Product MT-07");
        UUID applicantId = UUID.randomUUID();

        try (Connection conn = dataSource.getConnection()) {
            // 1. Initial application in PENDING
            UUID appId1 = UUID.randomUUID();
            insertJobApplication(conn, appId1, productId, applicantId, "Applicant Reapply", "reapply@test.com", "0902222222", "https://cv/init.pdf", "PENDING", null, null);

            // 2. Seller rejects the application
            try (PreparedStatement ps = conn.prepareStatement("UPDATE catalog_svc.job_applications SET status = 'REJECTED' WHERE id = ?")) {
                ps.setObject(1, appId1);
                ps.executeUpdate();
            }

            // 3. Applicant re-applies with new application (PENDING) -> succeeds!
            UUID appId2 = UUID.randomUUID();
            insertJobApplication(conn, appId2, productId, applicantId, "Applicant Reapply", "reapply@test.com", "0902222222", "https://cv/reapply.pdf", "PENDING", null, null);

            // 4. Applicant withdraws the second application
            try (PreparedStatement ps = conn.prepareStatement("UPDATE catalog_svc.job_applications SET status = 'WITHDRAWN' WHERE id = ?")) {
                ps.setObject(1, appId2);
                ps.executeUpdate();
            }

            // 5. Applicant re-applies third time -> succeeds!
            UUID appId3 = UUID.randomUUID();
            insertJobApplication(conn, appId3, productId, applicantId, "Applicant Reapply", "reapply@test.com", "0902222222", "https://cv/reapply2.pdf", "PENDING", null, null);

            // Verify all 3 historical applications exist in DB
            int appCount = queryCount(conn, "SELECT COUNT(*) FROM catalog_svc.job_applications WHERE product_id = '" + productId + "' AND applicant_id = '" + applicantId + "'");
            assertThat(appCount).isEqualTo(3);
        }
    }

    /**
     * MT-08: ACCEPTED application blocks creating new active application for same applicant/job.
     */
    @Test
    @Order(8)
    void mt08_acceptedBlocksNewActiveApplicationForSameApplicantAndJob() throws SQLException {
        UUID productId = createFixtureProduct("Job Product MT-08");
        UUID applicantId = UUID.randomUUID();

        try (Connection conn = dataSource.getConnection()) {
            UUID appId1 = UUID.randomUUID();
            insertJobApplication(conn, appId1, productId, applicantId, "Accepted Applicant", "accepted@test.com", "0903333333", "https://cv/acc.pdf", "ACCEPTED", null, null);

            // Attempting to re-apply when status is ACCEPTED -> must fail with 23505
            UUID appId2 = UUID.randomUUID();
            assertThatThrownBy(() -> insertJobApplication(conn, appId2, productId, applicantId, "Accepted Applicant", "accepted@test.com", "0903333333", "https://cv/acc2.pdf", "PENDING", null, null))
                    .isInstanceOf(SQLException.class)
                    .satisfies(ex -> {
                        SQLException sqlEx = (SQLException) ex;
                        assertThat(sqlEx.getSQLState()).isEqualTo("23505");
                        assertThat(sqlEx.getMessage()).contains("uq_job_applications_active_product_applicant");
                    });
        }
    }

    /**
     * MT-09: Two different applicants can apply to the same Job concurrently/independently.
     */
    @Test
    @Order(9)
    void mt09_differentApplicantsCanApplyToSameJob() throws SQLException {
        UUID productId = createFixtureProduct("Job Product MT-09");
        UUID applicant1 = UUID.randomUUID();
        UUID applicant2 = UUID.randomUUID();

        try (Connection conn = dataSource.getConnection()) {
            UUID appId1 = UUID.randomUUID();
            UUID appId2 = UUID.randomUUID();

            insertJobApplication(conn, appId1, productId, applicant1, "Applicant One", "one@test.com", "0904444441", "https://cv/1.pdf", "PENDING", null, null);
            insertJobApplication(conn, appId2, productId, applicant2, "Applicant Two", "two@test.com", "0904444442", "https://cv/2.pdf", "PENDING", null, null);

            int count = queryCount(conn, "SELECT COUNT(*) FROM catalog_svc.job_applications WHERE product_id = '" + productId + "' AND status = 'PENDING'");
            assertThat(count).isEqualTo(2);
        }
    }

    /**
     * MT-10: Two concurrent transactions for same applicant/job create at most one active application.
     */
    @Test
    @Order(10)
    void mt10_concurrentTransactionsForSameApplicantAndJob_OnlyOneSucceeds() throws Exception {
        UUID productId = createFixtureProduct("Job Product MT-10 Concurrency");
        UUID applicantId = UUID.randomUUID();

        int threads = 2;
        ExecutorService executor = Executors.newFixedThreadPool(threads);
        CountDownLatch readyLatch = new CountDownLatch(threads);
        CountDownLatch startLatch = new CountDownLatch(1);

        AtomicInteger successCount = new AtomicInteger(0);
        AtomicInteger duplicateErrorCount = new AtomicInteger(0);

        List<Future<?>> futures = new ArrayList<>();
        for (int i = 0; i < threads; i++) {
            final int index = i;
            futures.add(executor.submit(() -> {
                readyLatch.countDown();
                try {
                    startLatch.await();
                    try (Connection conn = dataSource.getConnection()) {
                        conn.setAutoCommit(false);
                        UUID appId = UUID.randomUUID();
                        try {
                            insertJobApplication(conn, appId, productId, applicantId, "Concurrent User", "conc@test.com", "090555555" + index, "https://cv/c" + index + ".pdf", "PENDING", null, null);
                            conn.commit();
                            successCount.incrementAndGet();
                        } catch (SQLException ex) {
                            conn.rollback();
                            if ("23505".equals(ex.getSQLState())) {
                                duplicateErrorCount.incrementAndGet();
                            } else {
                                log.error("Unexpected error in thread {}: {}", index, ex.getMessage());
                            }
                        }
                    }
                } catch (Exception e) {
                    log.error("Execution error: {}", e.getMessage());
                }
            }));
        }

        readyLatch.await();
        startLatch.countDown();

        for (Future<?> f : futures) {
            f.get();
        }
        executor.shutdown();

        assertThat(successCount.get()).as("Exactly 1 concurrent submission must succeed").isEqualTo(1);
        assertThat(duplicateErrorCount.get()).as("Exactly 1 concurrent submission must receive unique violation 23505").isEqualTo(1);

        try (Connection conn = dataSource.getConnection()) {
            int activeCount = queryCount(conn, "SELECT COUNT(*) FROM catalog_svc.job_applications WHERE product_id = '" + productId + "' AND applicant_id = '" + applicantId + "' AND status = 'PENDING'");
            assertThat(activeCount).isEqualTo(1);
        }
    }

    /**
     * MT-11: CV Metadata Constraints, FK RESTRICT, and Binding Uniqueness.
     */
    @Test
    @Order(11)
    void mt11_cvMetadataConstraints_FkRestrict_BindingUniqueness() throws SQLException {
        UUID applicantId = UUID.randomUUID();
        UUID productId = createFixtureProduct("Job Product MT-11");

        try (Connection conn = dataSource.getConnection()) {
            UUID cvId1 = UUID.randomUUID();
            createdCvFileIds.add(cvId1);

            // Valid insert
            insertCvFile(conn, cvId1, applicantId, "cv/test1.pdf", "resume.pdf", "application/pdf", 1024L, "a".repeat(64), "UPLOADED");

            // 1. File size > 10MB fails CHECK
            UUID cvTooLarge = UUID.randomUUID();
            assertThatThrownBy(() -> insertCvFile(conn, cvTooLarge, applicantId, "cv/too-large.pdf", "large.pdf", "application/pdf", 10485761L, "a".repeat(64), "UPLOADED"))
                    .isInstanceOf(SQLException.class);

            // 2. Unsupported content_type fails CHECK
            UUID cvInvalidType = UUID.randomUUID();
            assertThatThrownBy(() -> insertCvFile(conn, cvInvalidType, applicantId, "cv/zip.zip", "test.zip", "application/zip", 1024L, "a".repeat(64), "UPLOADED"))
                    .isInstanceOf(SQLException.class);

            // 3. Invalid sha256 checksum length fails CHECK
            UUID cvInvalidSha = UUID.randomUUID();
            assertThatThrownBy(() -> insertCvFile(conn, cvInvalidSha, applicantId, "cv/badsha.pdf", "badsha.pdf", "application/pdf", 1024L, "short_hash", "UPLOADED"))
                    .isInstanceOf(SQLException.class);

            // 4. Duplicate object_key fails UNIQUE
            UUID cvDupKey = UUID.randomUUID();
            assertThatThrownBy(() -> insertCvFile(conn, cvDupKey, applicantId, "cv/test1.pdf", "dup.pdf", "application/pdf", 1024L, "b".repeat(64), "UPLOADED"))
                    .isInstanceOf(SQLException.class)
                    .satisfies(ex -> assertThat(((SQLException) ex).getSQLState()).isEqualTo("23505"));

            // 5. Link cv_file_id to job_application
            UUID appId1 = UUID.randomUUID();
            insertJobApplication(conn, appId1, productId, applicantId, "User CV", "cv@test.com", "0906666666", "https://cv/cv.pdf", "PENDING", cvId1, "resume.pdf");

            // 6. Binding Uniqueness (uq_job_applications_cv_file_id): Another application cannot reuse the same cv_file_id
            UUID appId2 = UUID.randomUUID();
            UUID applicant2 = UUID.randomUUID();
            assertThatThrownBy(() -> insertJobApplication(conn, appId2, productId, applicant2, "User CV 2", "cv2@test.com", "0906666667", "https://cv/cv2.pdf", "PENDING", cvId1, "resume.pdf"))
                    .isInstanceOf(SQLException.class)
                    .satisfies(ex -> {
                        SQLException sqlEx = (SQLException) ex;
                        assertThat(sqlEx.getSQLState()).isEqualTo("23505");
                        assertThat(sqlEx.getMessage()).contains("uq_job_applications_cv_file_id");
                    });

            // 7. FK RESTRICT: Deleting cv_file_id referenced by job_application throws 23503
            assertThatThrownBy(() -> {
                try (PreparedStatement ps = conn.prepareStatement("DELETE FROM catalog_svc.job_application_cv_files WHERE id = ?")) {
                    ps.setObject(1, cvId1);
                    ps.executeUpdate();
                }
            }).isInstanceOf(SQLException.class)
              .satisfies(ex -> assertThat(((SQLException) ex).getSQLState()).isEqualTo("23503"));
        }
    }

    /**
     * MT-12: Existing V17 application with cv_file_id NULL is preserved and queryable.
     */
    @Test
    @Order(12)
    void mt12_existingV17ApplicationWithNullCvFileIdIsPreserved() throws SQLException {
        UUID productId = createFixtureProduct("Job Product MT-12");
        UUID applicantId = UUID.randomUUID();
        UUID appId = UUID.randomUUID();

        try (Connection conn = dataSource.getConnection()) {
            insertJobApplication(conn, appId, productId, applicantId, "Legacy User", "legacy@test.com", "0907777777", "https://legacy.storage.com/cv.pdf", "PENDING", null, null);

            try (PreparedStatement ps = conn.prepareStatement(
                    "SELECT id, cv_url, cv_file_id, cv_file_name FROM catalog_svc.job_applications WHERE id = ?")) {
                ps.setObject(1, appId);
                try (ResultSet rs = ps.executeQuery()) {
                    assertThat(rs.next()).isTrue();
                    assertThat(rs.getString("cv_url")).isEqualTo("https://legacy.storage.com/cv.pdf");
                    assertThat(rs.getObject("cv_file_id")).isNull();
                    assertThat(rs.getObject("cv_file_name")).isNull();
                }
            }
        }
    }

    /**
     * MT-13: Concierge budget_range and Canonical Statuses.
     */
    @Test
    @Order(13)
    void mt13_conciergeBudgetRangeAndCanonicalStatuses() throws SQLException {
        UUID productId = createFixtureProduct("Concierge Product MT-13");
        UUID requesterId = UUID.randomUUID();

        try (Connection conn = dataSource.getConnection()) {
            // 1. Valid budget_range and CONSULTATION_SCHEDULED status -> succeeds
            UUID req1 = UUID.randomUUID();
            insertConciergeRequest(conn, req1, "PRV-INQ-MT13-001", productId, requesterId, "100K_500K_USD", "CONSULTATION_SCHEDULED");

            // 2. Blank budget_range -> fails CHECK
            UUID reqBlankBudget = UUID.randomUUID();
            assertThatThrownBy(() -> insertConciergeRequest(conn, reqBlankBudget, "PRV-INQ-MT13-002", productId, requesterId, "   ", "NEW"))
                    .isInstanceOf(SQLException.class);

            // 3. Non-canonical status 'SCHEDULED' -> fails CHECK ck_concierge_status
            UUID reqScheduled = UUID.randomUUID();
            assertThatThrownBy(() -> insertConciergeRequest(conn, reqScheduled, "PRV-INQ-MT13-003", productId, requesterId, "50K_100K_USD", "SCHEDULED"))
                    .isInstanceOf(SQLException.class);

            // 4. Canonical statuses: NEW, CONTACTED, CLOSED, CANCELLED all succeed
            insertConciergeRequest(conn, UUID.randomUUID(), "PRV-INQ-MT13-004", productId, requesterId, null, "NEW");
            insertConciergeRequest(conn, UUID.randomUUID(), "PRV-INQ-MT13-005", productId, requesterId, "200K_USD", "CONTACTED");
            insertConciergeRequest(conn, UUID.randomUUID(), "PRV-INQ-MT13-006", productId, requesterId, null, "CLOSED");
            insertConciergeRequest(conn, UUID.randomUUID(), "PRV-INQ-MT13-007", productId, requesterId, null, "CANCELLED");
        }
    }

    /**
     * MT-14: Migration fails with clear message when database has duplicate active records.
     */
    @Test
    @Order(14)
    void mt14_migrationFailsWhenDatabaseHasDuplicateActiveJobApplications() throws Exception {
        runOnIsolatedDatabase((dbUrl, user, password) -> {
            // Step 1: Migrate up to V17
            Flyway flywayV17 = Flyway.configure()
                    .dataSource(dbUrl, user, password)
                    .defaultSchema("catalog_svc")
                    .schemas("catalog_svc")
                    .locations("classpath:db/migration")
                    .target(MigrationVersion.fromVersion("17"))
                    .load();
            flywayV17.migrate();

            UUID productId = UUID.randomUUID();
            UUID applicantId = UUID.randomUUID();
            UUID categoryId = UUID.fromString("00000000-0000-0000-0000-000000000001");
            UUID sellerId = UUID.randomUUID();

            try (Connection conn = DriverManager.getConnection(dbUrl, user, password)) {
                try (PreparedStatement psProd = conn.prepareStatement(
                        "INSERT INTO catalog_svc.products (id, category_id, seller_id, name, condition, display_price, status) " +
                        "VALUES (?, ?, ?, 'Job Prod', 'NEW', 1000.0, 'ACTIVE')")) {
                    psProd.setObject(1, productId);
                    psProd.setObject(2, categoryId);
                    psProd.setObject(3, sellerId);
                    psProd.executeUpdate();
                }

                // Insert duplicate active applications using V17 schema
                insertV17JobApplication(conn, UUID.randomUUID(), productId, applicantId, "User 1", "u1@test.com", "0911111111", "https://cv/1.pdf", "PENDING");
                insertV17JobApplication(conn, UUID.randomUUID(), productId, applicantId, "User 1", "u1@test.com", "0911111111", "https://cv/2.pdf", "REVIEWING");
            }

            // Step 2: Attempt to run V18 -> Must fail with BLOCKED message
            Flyway flywayV18 = Flyway.configure()
                    .dataSource(dbUrl, user, password)
                    .defaultSchema("catalog_svc")
                    .schemas("catalog_svc")
                    .locations("classpath:db/migration")
                    .target(MigrationVersion.fromVersion("18"))
                    .load();

            assertThatThrownBy(flywayV18::migrate)
                    .isInstanceOf(FlywayException.class)
                    .hasMessageContaining("BLOCKED [V18]: Found")
                    .hasMessageContaining("active duplicate (product_id, applicant_id) group(s)");
        });
    }

    /**
     * MT-15: Migration fails when database has non-canonical status.
     */
    @Test
    @Order(15)
    void mt15_migrationFailsWhenDatabaseHasNonCanonicalConciergeStatus() throws Exception {
        runOnIsolatedDatabase((dbUrl, user, password) -> {
            Flyway flywayV17 = Flyway.configure()
                    .dataSource(dbUrl, user, password)
                    .defaultSchema("catalog_svc")
                    .schemas("catalog_svc")
                    .locations("classpath:db/migration")
                    .target(MigrationVersion.fromVersion("17"))
                    .load();
            flywayV17.migrate();

            UUID productId = UUID.randomUUID();
            UUID requesterId = UUID.randomUUID();
            UUID categoryId = UUID.fromString("00000000-0000-0000-0000-000000000001");
            UUID sellerId = UUID.randomUUID();

            try (Connection conn = DriverManager.getConnection(dbUrl, user, password)) {
                try (PreparedStatement psProd = conn.prepareStatement(
                        "INSERT INTO catalog_svc.products (id, category_id, seller_id, name, condition, display_price, status) " +
                        "VALUES (?, ?, ?, 'Concierge Prod', 'NEW', 1000.0, 'ACTIVE')")) {
                    psProd.setObject(1, productId);
                    psProd.setObject(2, categoryId);
                    psProd.setObject(3, sellerId);
                    psProd.executeUpdate();
                }

                // Insert concierge request with non-canonical status SCHEDULED using V17 schema
                insertV17ConciergeRequest(conn, UUID.randomUUID(), "PRV-INQ-MT15-SCH", productId, requesterId, "SCHEDULED");
            }

            Flyway flywayV18 = Flyway.configure()
                    .dataSource(dbUrl, user, password)
                    .defaultSchema("catalog_svc")
                    .schemas("catalog_svc")
                    .locations("classpath:db/migration")
                    .target(MigrationVersion.fromVersion("18"))
                    .load();

            assertThatThrownBy(flywayV18::migrate)
                    .isInstanceOf(FlywayException.class)
                    .hasMessageContaining("BLOCKED [V18]: Found")
                    .hasMessageContaining("non-canonical status in catalog_svc.private_concierge_requests");
        });
    }

    /**
     * MT-16: Three Global Root Reference Categories created properly.
     */
    @Test
    @Order(16)
    void mt16_threeGlobalRootReferenceCategoriesCreatedProperly() throws SQLException {
        try (Connection conn = dataSource.getConnection()) {
            assertCategoryRoot(conn, "a0000000-0000-4000-8000-000000000001", "Tuyển dụng & Việc làm", "JOBS");
            assertCategoryRoot(conn, "a0000000-0000-4000-8000-000000000002", "Bất động sản", "REAL_ESTATE");
            assertCategoryRoot(conn, "a0000000-0000-4000-8000-000000000003", "Giao dịch kín & Đặc quyền", "PRIVATE_SALES");
        }
    }

    /**
     * MT-17: No demo products or variants created by V18.
     */
    @Test
    @Order(17)
    void mt17_noDemoProductsOrVariantsCreatedByV18() throws SQLException {
        try (Connection conn = dataSource.getConnection()) {
            int dummyJobs = queryCount(conn, "SELECT COUNT(*) FROM catalog_svc.products WHERE name LIKE '%Senior Java Microservices Architect%'");
            int dummyRe = queryCount(conn, "SELECT COUNT(*) FROM catalog_svc.products WHERE name LIKE '%Vinhomes Central Park Penthouse%'");
            int dummyPriv = queryCount(conn, "SELECT COUNT(*) FROM catalog_svc.products WHERE name LIKE '%Patek Philippe Nautilus%'");

            assertThat(dummyJobs).as("No demo job products seeded").isZero();
            assertThat(dummyRe).as("No demo real estate products seeded").isZero();
            assertThat(dummyPriv).as("No demo private sales products seeded").isZero();
        }
    }

    /**
     * MT-18: Category domain defaults to STANDARD for existing categories.
     */
    @Test
    @Order(18)
    void mt18_categoryDomainDefaultsToStandardForExistingCategories() throws SQLException {
        try (Connection conn = dataSource.getConnection()) {
            // Check categories seeded by V14/V16
            try (PreparedStatement ps = conn.prepareStatement(
                    "SELECT domain_type FROM catalog_svc.categories WHERE id = '00000000-0000-0000-0000-000000000001'")) {
                try (ResultSet rs = ps.executeQuery()) {
                    assertThat(rs.next()).isTrue();
                    assertThat(rs.getString("domain_type")).isEqualTo("STANDARD");
                }
            }
        }
    }

    /**
     * MT-19: Category lineage mapping is compatible with new domain_type.
     */
    @Test
    @Order(19)
    void mt19_categoryLineageMappingCompatibleWithDomainType() {
        UUID jobsRootId = UUID.fromString("a0000000-0000-4000-8000-000000000001");
        List<CategoryJpaEntity> lineage = categoryRepository.findLineageInContext(
                jobsRootId, "GLOBAL", null, 3);

        assertThat(lineage).isNotEmpty();
        assertThat(lineage.getFirst().getId()).isEqualTo(jobsRootId);
        assertThat(lineage.getFirst().getDomainType()).isEqualTo(ProductDomainType.JOBS);
    }

    /**
     * MT-20: Hibernate schema validation and existing Category queries don't fail.
     */
    @Test
    @Order(20)
    void mt20_hibernateQueriesAndProjectionsExecuteWithoutError() {
        var globalRoots = categoryRepository.findPublicGlobalRoots(PageRequest.of(0, 10));
        assertThat(globalRoots).isNotNull();
        assertThat(globalRoots.getContent()).isNotEmpty();

        // Verify entity fields mapped cleanly
        boolean hasJobs = globalRoots.getContent().stream()
                .anyMatch(c -> c.getDomainType() == ProductDomainType.JOBS);
        assertThat(hasJobs).as("Global roots should include JOBS root category").isTrue();
    }

    // =========================================================================
    // Helper Methods
    // =========================================================================

    private void assertCategoryRoot(Connection conn, String uuidStr, String expectedName, String expectedDomain) throws SQLException {
        try (PreparedStatement ps = conn.prepareStatement(
                "SELECT name, level, status, scope, parent_id, seller_id, domain_type " +
                "FROM catalog_svc.categories WHERE id = ?::uuid")) {
            ps.setString(1, uuidStr);
            try (ResultSet rs = ps.executeQuery()) {
                assertThat(rs.next()).as("Category %s should exist", uuidStr).isTrue();
                assertThat(rs.getString("name")).isEqualTo(expectedName);
                assertThat(rs.getInt("level")).isEqualTo(1);
                assertThat(rs.getString("status")).isEqualTo("ACTIVE");
                assertThat(rs.getString("scope")).isEqualTo("GLOBAL");
                assertThat(rs.getObject("parent_id")).isNull();
                assertThat(rs.getObject("seller_id")).isNull();
                assertThat(rs.getString("domain_type")).isEqualTo(expectedDomain);
            }
        }
    }

    private UUID createFixtureProduct(String name) throws SQLException {
        UUID productId = UUID.randomUUID();
        UUID sellerId = UUID.randomUUID();
        UUID categoryId = UUID.fromString("00000000-0000-0000-0000-000000000001");

        try (Connection conn = dataSource.getConnection();
             PreparedStatement ps = conn.prepareStatement(
                     "INSERT INTO catalog_svc.products (id, category_id, seller_id, name, condition, display_price, status) " +
                     "VALUES (?, ?, ?, ?, 'NEW', 1000000.0, 'ACTIVE')")) {
            ps.setObject(1, productId);
            ps.setObject(2, categoryId);
            ps.setObject(3, sellerId);
            ps.setString(4, name);
            ps.executeUpdate();
        }
        createdProductIds.add(productId);
        return productId;
    }

    private void insertV17JobApplication(Connection conn, UUID id, UUID productId, UUID applicantId,
                                         String fullName, String email, String phone, String cvUrl,
                                         String status) throws SQLException {
        String sql = "INSERT INTO catalog_svc.job_applications (" +
                     "  id, product_id, applicant_id, full_name, email, phone, cv_url, status" +
                     ") VALUES (?, ?, ?, ?, ?, ?, ?, ?)";
        try (PreparedStatement ps = conn.prepareStatement(sql)) {
            ps.setObject(1, id);
            ps.setObject(2, productId);
            ps.setObject(3, applicantId);
            ps.setString(4, fullName);
            ps.setString(5, email);
            ps.setString(6, phone);
            ps.setString(7, cvUrl);
            ps.setString(8, status);
            ps.executeUpdate();
        }
    }

    private void insertV17ConciergeRequest(Connection conn, UUID id, String inquiryCode, UUID productId,
                                           UUID requesterId, String status) throws SQLException {
        String sql = "INSERT INTO catalog_svc.private_concierge_requests (" +
                     "  id, inquiry_code, product_id, requester_id, contact_name, contact_phone, status" +
                     ") VALUES (?, ?, ?, ?, 'Contact Test', '098111222', ?)";
        try (PreparedStatement ps = conn.prepareStatement(sql)) {
            ps.setObject(1, id);
            ps.setString(2, inquiryCode);
            ps.setObject(3, productId);
            ps.setObject(4, requesterId);
            ps.setString(5, status);
            ps.executeUpdate();
        }
    }

    private void insertJobApplication(Connection conn, UUID id, UUID productId, UUID applicantId,
                                      String fullName, String email, String phone, String cvUrl,
                                      String status, UUID cvFileId, String cvFileName) throws SQLException {
        String sql = "INSERT INTO catalog_svc.job_applications (" +
                     "  id, product_id, applicant_id, full_name, email, phone, cv_url, status, cv_file_id, cv_file_name" +
                     ") VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)";
        try (PreparedStatement ps = conn.prepareStatement(sql)) {
            ps.setObject(1, id);
            ps.setObject(2, productId);
            ps.setObject(3, applicantId);
            ps.setString(4, fullName);
            ps.setString(5, email);
            ps.setString(6, phone);
            ps.setString(7, cvUrl);
            ps.setString(8, status);
            ps.setObject(9, cvFileId);
            ps.setString(10, cvFileName);
            ps.executeUpdate();
        }
    }

    private void insertConciergeRequest(Connection conn, UUID id, String inquiryCode, UUID productId,
                                        UUID requesterId, String budgetRange, String status) throws SQLException {
        String sql = "INSERT INTO catalog_svc.private_concierge_requests (" +
                     "  id, inquiry_code, product_id, requester_id, contact_name, contact_phone, budget_range, status" +
                     ") VALUES (?, ?, ?, ?, 'Contact Test', '098111222', ?, ?)";
        try (PreparedStatement ps = conn.prepareStatement(sql)) {
            ps.setObject(1, id);
            ps.setString(2, inquiryCode);
            ps.setObject(3, productId);
            ps.setObject(4, requesterId);
            ps.setString(5, budgetRange);
            ps.setString(6, status);
            ps.executeUpdate();
        }
    }

    private void insertCvFile(Connection conn, UUID id, UUID applicantId, String objectKey,
                              String originalFilename, String contentType, long fileSize,
                              String sha256, String status) throws SQLException {
        String sql = "INSERT INTO catalog_svc.job_application_cv_files (" +
                     "  id, applicant_id, object_key, original_filename, content_type, file_size, sha256_checksum, status" +
                     ") VALUES (?, ?, ?, ?, ?, ?, ?, ?)";
        try (PreparedStatement ps = conn.prepareStatement(sql)) {
            ps.setObject(1, id);
            ps.setObject(2, applicantId);
            ps.setString(3, objectKey);
            ps.setString(4, originalFilename);
            ps.setString(5, contentType);
            ps.setLong(6, fileSize);
            ps.setString(7, sha256);
            ps.setString(8, status);
            ps.executeUpdate();
        }
    }

    private boolean columnExists(Connection conn, String table, String column) throws SQLException {
        try (PreparedStatement ps = conn.prepareStatement(
                "SELECT 1 FROM information_schema.columns WHERE table_schema = 'catalog_svc' AND table_name = ? AND column_name = ?")) {
            ps.setString(1, table);
            ps.setString(2, column);
            try (ResultSet rs = ps.executeQuery()) {
                return rs.next();
            }
        }
    }

    private boolean indexExists(Connection conn, String indexName) throws SQLException {
        try (PreparedStatement ps = conn.prepareStatement(
                "SELECT 1 FROM pg_indexes WHERE schemaname = 'catalog_svc' AND indexname = ?")) {
            ps.setString(1, indexName);
            try (ResultSet rs = ps.executeQuery()) {
                return rs.next();
            }
        }
    }

    private int queryCount(Connection conn, String sql) throws SQLException {
        try (Statement stmt = conn.createStatement();
             ResultSet rs = stmt.executeQuery(sql)) {
            rs.next();
            return rs.getInt(1);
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

    @FunctionalInterface
    interface IsolatedDatabaseAction {
        void execute(String dbUrl, String user, String password) throws Exception;
    }

    private void runOnIsolatedDatabase(IsolatedDatabaseAction action) throws Exception {
        boolean dockerAvailable = PostgresContainerAvailableCondition.isDockerAvailable()
                && !PostgresContainerAvailableCondition.isForceLocalPostgres();

        if (dockerAvailable) {
            try (PostgreSQLContainer<?> container = new PostgreSQLContainer<>("postgres:16-alpine")
                    .withInitScript("db/init/catalog_search_extensions.sql")) {
                container.start();
                String rawUrl = container.getJdbcUrl();
                String user = container.getUsername();
                String password = container.getPassword();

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

            String tempDbName = "catalog_test_iso_" + System.currentTimeMillis();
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
                    log.warn("Local PostgreSQL user '{}' has no CREATEDB permission: {}. Skipping isolated test.", adminUser, ex.getMessage());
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
                    }
                }
            }
        }
    }
}
