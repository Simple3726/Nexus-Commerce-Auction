package com.nexus.auction.infrastructure.persistence;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.sql.Connection;
import java.sql.Date;
import java.sql.DriverManager;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Statement;
import java.sql.Timestamp;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import org.flywaydb.core.Flyway;
import org.flywaydb.core.api.MigrationInfo;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.MethodOrderer;
import org.junit.jupiter.api.Order;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestInstance;
import org.junit.jupiter.api.TestMethodOrder;
import org.junit.jupiter.api.extension.ExtendWith;
import org.testcontainers.containers.PostgreSQLContainer;

/**
 * Targeted Integration Test for Flyway Migration V6:
 * - 6 Certificate fields on auctions table
 * - auction_inquiries table with state consistency and foreign key ON DELETE RESTRICT
 * - Fresh migration, Upgrade migration from V4, Data preservation, Indexes & Constraints
 */
@ExtendWith(PostgresContainerAvailableCondition.class)
@TestInstance(TestInstance.Lifecycle.PER_CLASS)
@TestMethodOrder(MethodOrderer.OrderAnnotation.class)
public class V6AuctionCertificateAndInquiriesMigrationIntegrationTest {

    private static PostgreSQLContainer<?> postgres;
    private static String rawJdbcUrl;
    private static String dbUsername;
    private static String dbPassword;

    @BeforeAll
    void startContainer() throws SQLException {
        if (System.getProperty("api.version") == null && System.getenv("DOCKER_API_VERSION") == null) {
            System.setProperty("api.version", "1.44");
        }

        if (PostgresContainerAvailableCondition.isDockerAvailable() && !PostgresContainerAvailableCondition.isForceLocalPostgres()) {
            postgres = new PostgreSQLContainer<>("postgres:16-alpine");
            postgres.start();
            rawJdbcUrl = postgres.getJdbcUrl();
            dbUsername = postgres.getUsername();
            dbPassword = postgres.getPassword();

            // Ensure schema auction_svc exists in default test database
            try (Connection conn = DriverManager.getConnection(rawJdbcUrl, dbUsername, dbPassword);
                 Statement stmt = conn.createStatement()) {
                stmt.execute("CREATE SCHEMA IF NOT EXISTS auction_svc;");
                stmt.execute("CREATE DATABASE test_upgrade;");
            }

            // Ensure schema auction_svc exists in test_upgrade database
            String upgradeDbUrl = rawJdbcUrl.replace("/test", "/test_upgrade");
            try (Connection conn = DriverManager.getConnection(upgradeDbUrl, dbUsername, dbPassword);
                 Statement stmt = conn.createStatement()) {
                stmt.execute("CREATE SCHEMA IF NOT EXISTS auction_svc;");
            }
        } else if (PostgresContainerAvailableCondition.isLocalPostgresAvailable()) {
            String host = AbstractPostgresIntegrationTest.resolveConfig("LOCAL_POSTGRES_HOST", "local.postgres.host", "127.0.0.1");
            Integer workingPort = PostgresContainerAvailableCondition.resolveWorkingLocalPort();
            String port = workingPort != null ? String.valueOf(workingPort) : AbstractPostgresIntegrationTest.resolveConfig("LOCAL_POSTGRES_PORT", "local.postgres.port", "5432");
            String db = AbstractPostgresIntegrationTest.resolveConfig("LOCAL_POSTGRES_DB", "local.postgres.db", "postgres");
            dbUsername = AbstractPostgresIntegrationTest.resolveConfig("LOCAL_POSTGRES_USER", "local.postgres.user", "auction_app");
            dbPassword = AbstractPostgresIntegrationTest.resolveConfig("LOCAL_POSTGRES_PASSWORD", "local.postgres.password", "local_auction_pw");

            rawJdbcUrl = "jdbc:postgresql://" + host + ":" + port + "/" + db + "?sslmode=disable";
            postgres = null;

            try (Connection conn = DriverManager.getConnection(rawJdbcUrl, dbUsername, dbPassword);
                 Statement stmt = conn.createStatement()) {
                stmt.execute("CREATE SCHEMA IF NOT EXISTS auction_svc;");
                try {
                    stmt.execute("CREATE DATABASE test_upgrade;");
                } catch (Throwable ignored) {
                }
            }
        }
    }

    @AfterAll
    void stopContainer() {
        if (postgres != null && postgres.isRunning()) {
            postgres.stop();
        }
    }

    private String getRawJdbcUrl() {
        return (postgres != null) ? postgres.getJdbcUrl() : rawJdbcUrl;
    }

    private String getDbUser() {
        return (postgres != null) ? postgres.getUsername() : dbUsername;
    }

    private String getDbPassword() {
        return (postgres != null) ? postgres.getPassword() : dbPassword;
    }

    private Connection createConnection(String dbName) throws SQLException {
        String base = getRawJdbcUrl();
        String url = (dbName != null) ? base.replace("/test", "/" + dbName) : base;
        String fullUrl = url + (url.contains("?") ? "&" : "?") + "currentSchema=auction_svc";
        return DriverManager.getConnection(fullUrl, getDbUser(), getDbPassword());
    }

    // =====================================================================
    // A. FRESH MIGRATION
    // =====================================================================
    @Test
    @Order(1)
    @DisplayName("A1. Fresh migration applies V1, V2, V3, V4, V5, V6 successfully without out-of-order")
    void freshMigration_appliesAllMigrationsCleanly() {
        Flyway flyway = Flyway.configure()
                .dataSource(getRawJdbcUrl(), getDbUser(), getDbPassword())
                .schemas("auction_svc")
                .defaultSchema("auction_svc")
                .locations("classpath:db/migration")
                .load();

        int applied = flyway.migrate().migrationsExecuted;
        assertThat(applied).isGreaterThanOrEqualTo(6);

        MigrationInfo[] info = flyway.info().all();
        List<String> versions = new ArrayList<>();
        for (MigrationInfo mi : info) {
            versions.add(mi.getVersion().getVersion());
            assertThat(mi.getState().isApplied()).isTrue();
        }

        assertThat(versions).containsExactly("1", "2", "3", "4", "5", "6");
    }

    // =====================================================================
    // B. UPGRADE MIGRATION & DATA PRESERVATION
    // =====================================================================
    @Test
    @Order(2)
    @DisplayName("B1. Upgrade from V4 to V6 preserves existing auctions and bids with NULL certificate")
    void upgradeMigration_preservesExistingData() throws SQLException {
        String upgradeDbUrl = getRawJdbcUrl().replace("/test", "/test_upgrade");

        // Step 1: Migrate up to V4 only
        Flyway flywayV4 = Flyway.configure()
                .dataSource(upgradeDbUrl, getDbUser(), getDbPassword())
                .schemas("auction_svc")
                .defaultSchema("auction_svc")
                .locations("classpath:db/migration")
                .target("4")
                .load();
        flywayV4.migrate();

        UUID customAuctionId = UUID.randomUUID();
        UUID customSellerId = UUID.randomUUID();
        UUID customProductId = UUID.randomUUID();
        UUID customSkuId = UUID.randomUUID();
        UUID customBidderId = UUID.randomUUID();

        // Step 2: Insert fixture auction and bid in V4 schema
        try (Connection conn = createConnection("test_upgrade")) {
            try (PreparedStatement ps = conn.prepareStatement(
                    "INSERT INTO auction_svc.auctions (" +
                    " id, product_id, sku_id, seller_id, starting_price, bid_increment, current_price, " +
                    " start_time, end_time, original_end_time, status) " +
                    "VALUES (?, ?, ?, ?, 100000, 10000, 100000, now(), now() + interval '1 day', now() + interval '1 day', 'ACTIVE')")) {
                ps.setObject(1, customAuctionId);
                ps.setObject(2, customProductId);
                ps.setObject(3, customSkuId);
                ps.setObject(4, customSellerId);
                ps.executeUpdate();
            }

            try (PreparedStatement ps = conn.prepareStatement(
                    "INSERT INTO auction_svc.bids (" +
                    " id, auction_id, bidder_id, bid_amount, status, idempotency_key, bid_time) " +
                    "VALUES (?, ?, ?, 110000, 'ACCEPTED', ?, now())")) {
                ps.setObject(1, UUID.randomUUID());
                ps.setObject(2, customAuctionId);
                ps.setObject(3, customBidderId);
                ps.setString(4, "IDEMP-" + UUID.randomUUID());
                ps.executeUpdate();
            }
        }

        // Step 3: Migrate to V6
        Flyway flywayV6 = Flyway.configure()
                .dataSource(upgradeDbUrl, getDbUser(), getDbPassword())
                .schemas("auction_svc")
                .defaultSchema("auction_svc")
                .locations("classpath:db/migration")
                .target("6")
                .load();
        flywayV6.migrate();

        // Step 4: Verify custom auction and demo auctions from V3 are preserved
        try (Connection conn = createConnection("test_upgrade")) {
            // Verify custom auction has NULL certificate fields
            try (PreparedStatement ps = conn.prepareStatement(
                    "SELECT certificate_code, certificate_inspector, certificate_inspection_date, " +
                    "       certificate_status_badge, certificate_summary, certificate_findings " +
                    "FROM auction_svc.auctions WHERE id = ?")) {
                ps.setObject(1, customAuctionId);
                try (ResultSet rs = ps.executeQuery()) {
                    assertThat(rs.next()).isTrue();
                    assertThat(rs.getString("certificate_code")).isNull();
                    assertThat(rs.getString("certificate_inspector")).isNull();
                    assertThat(rs.getDate("certificate_inspection_date")).isNull();
                    assertThat(rs.getString("certificate_status_badge")).isNull();
                    assertThat(rs.getString("certificate_summary")).isNull();
                    assertThat(rs.getString("certificate_findings")).isNull();
                }
            }

            // Verify demo auctions from V3 still exist and have NULL certificate (no fake certificate seeded)
            UUID demo1Id = UUID.fromString("a1000000-0000-0000-0000-000000000001");
            try (PreparedStatement ps = conn.prepareStatement(
                    "SELECT certificate_code FROM auction_svc.auctions WHERE id = ?")) {
                ps.setObject(1, demo1Id);
                try (ResultSet rs = ps.executeQuery()) {
                    assertThat(rs.next()).isTrue();
                    assertThat(rs.getString("certificate_code")).isNull();
                }
            }

            // Verify bids table preserved
            try (PreparedStatement ps = conn.prepareStatement(
                    "SELECT COUNT(*) FROM auction_svc.bids WHERE auction_id = ?")) {
                ps.setObject(1, customAuctionId);
                try (ResultSet rs = ps.executeQuery()) {
                    assertThat(rs.next()).isTrue();
                    assertThat(rs.getInt(1)).isEqualTo(1);
                }
            }
        }
    }

    // =====================================================================
    // C. CERTIFICATE SCHEMA & CONSTRAINTS
    // =====================================================================
    @Test
    @Order(3)
    @DisplayName("C1. Insert and update valid certificate with DATE and JSONB array round-trips correctly")
    void certificate_validDataRoundTrips() throws SQLException {
        UUID auctionId = UUID.randomUUID();
        LocalDate inspectionDate = LocalDate.of(2026, 11, 1);
        String jsonFindings = "[{\"label\": \"Sai số vận hành\", \"value\": \"+1.5s/ngày\"}, {\"label\": \"Kháng nước\", \"value\": \"10 ATM\"}]";

        try (Connection conn = createConnection(null)) {
            // Insert auction with full certificate
            try (PreparedStatement ps = conn.prepareStatement(
                    "INSERT INTO auction_svc.auctions (" +
                    " id, product_id, sku_id, seller_id, starting_price, bid_increment, current_price, " +
                    " start_time, end_time, original_end_time, status, " +
                    " certificate_code, certificate_inspector, certificate_inspection_date, " +
                    " certificate_status_badge, certificate_summary, certificate_findings) " +
                    "VALUES (?, ?, ?, ?, 500000, 50000, 500000, now(), now() + interval '2 days', now() + interval '2 days', 'SCHEDULED', " +
                    "        ?, ?, ?, ?, ?, ?::jsonb)")) {
                ps.setObject(1, auctionId);
                ps.setObject(2, UUID.randomUUID());
                ps.setObject(3, UUID.randomUUID());
                ps.setObject(4, UUID.randomUUID());
                ps.setString(5, "NX-CERT-2026-001");
                ps.setString(6, "Viện Giám Định Đồng Hồ Quốc Tế");
                ps.setDate(7, Date.valueOf(inspectionDate));
                ps.setString(8, "Đạt chuẩn xuất sắc");
                ps.setString(9, "Tình trạng hoàn hảo, đầy đủ hộp sổ thẻ bảo hành chính hãng.");
                ps.setString(10, jsonFindings);
                ps.executeUpdate();
            }

            // Read back and assert exact values
            try (PreparedStatement ps = conn.prepareStatement(
                    "SELECT certificate_code, certificate_inspector, certificate_inspection_date, " +
                    "       certificate_status_badge, certificate_summary, certificate_findings " +
                    "FROM auction_svc.auctions WHERE id = ?")) {
                ps.setObject(1, auctionId);
                try (ResultSet rs = ps.executeQuery()) {
                    assertThat(rs.next()).isTrue();
                    assertThat(rs.getString("certificate_code")).isEqualTo("NX-CERT-2026-001");
                    assertThat(rs.getString("certificate_inspector")).isEqualTo("Viện Giám Định Đồng Hồ Quốc Tế");
                    assertThat(rs.getDate("certificate_inspection_date")).isEqualTo(Date.valueOf(inspectionDate));
                    assertThat(rs.getString("certificate_status_badge")).isEqualTo("Đạt chuẩn xuất sắc");
                    assertThat(rs.getString("certificate_summary")).contains("Tình trạng hoàn hảo");
                    assertThat(rs.getString("certificate_findings")).contains("Sai số vận hành");
                }
            }
        }
    }

    @Test
    @Order(4)
    @DisplayName("C2. Invalid JSON shape for certificate_findings (non-array object) is rejected by CHECK constraint")
    void certificate_nonArrayFindings_rejectedByConstraint() throws SQLException {
        UUID auctionId = UUID.randomUUID();

        try (Connection conn = createConnection(null)) {
            assertThatThrownBy(() -> {
                try (PreparedStatement ps = conn.prepareStatement(
                        "INSERT INTO auction_svc.auctions (" +
                        " id, product_id, sku_id, seller_id, starting_price, bid_increment, current_price, " +
                        " start_time, end_time, original_end_time, status, certificate_findings) " +
                        "VALUES (?, ?, ?, ?, 100000, 10000, 100000, now(), now() + interval '1 day', now() + interval '1 day', 'SCHEDULED', " +
                        "        '{\"not\": \"an array\"}'::jsonb)")) {
                    ps.setObject(1, auctionId);
                    ps.setObject(2, UUID.randomUUID());
                    ps.setObject(3, UUID.randomUUID());
                    ps.setObject(4, UUID.randomUUID());
                    ps.executeUpdate();
                }
            }).isInstanceOf(SQLException.class)
              .hasMessageContaining("ck_auctions_certificate_findings_array");
        }
    }

    // =====================================================================
    // D. INQUIRIES SCHEMA, CONSTRAINTS & STATE TRANSITIONS
    // =====================================================================
    @Test
    @Order(5)
    @DisplayName("D1. Insert PENDING inquiry succeeds and updates to ANSWERED with full actor/timestamps")
    void inquiry_pendingToAnswered_lifecycle() throws SQLException {
        UUID auctionId = UUID.fromString("a1000000-0000-0000-0000-000000000001");
        UUID inquiryId = UUID.randomUUID();
        UUID buyerId = UUID.randomUUID();
        UUID sellerId = UUID.randomUUID();

        try (Connection conn = createConnection(null)) {
            // 1. Insert PENDING inquiry
            try (PreparedStatement ps = conn.prepareStatement(
                    "INSERT INTO auction_svc.auction_inquiries (" +
                    " id, auction_id, sender_id, question, status) " +
                    "VALUES (?, ?, ?, ?, 'PENDING')")) {
                ps.setObject(1, inquiryId);
                ps.setObject(2, auctionId);
                ps.setObject(3, buyerId);
                ps.setString(4, "Cho mình hỏi đồng hồ có đầy đủ giấy tờ bảo hành không?");
                ps.executeUpdate();
            }

            // Verify PENDING state
            try (PreparedStatement ps = conn.prepareStatement(
                    "SELECT question, answer, answered_by, answered_at, status FROM auction_svc.auction_inquiries WHERE id = ?")) {
                ps.setObject(1, inquiryId);
                try (ResultSet rs = ps.executeQuery()) {
                    assertThat(rs.next()).isTrue();
                    assertThat(rs.getString("status")).isEqualTo("PENDING");
                    assertThat(rs.getString("answer")).isNull();
                    assertThat(rs.getObject("answered_by")).isNull();
                    assertThat(rs.getTimestamp("answered_at")).isNull();
                }
            }

            // 2. Transition to ANSWERED
            Instant now = Instant.now();
            try (PreparedStatement ps = conn.prepareStatement(
                    "UPDATE auction_svc.auction_inquiries SET " +
                    " answer = ?, answered_by = ?, answered_at = ?, status = 'ANSWERED', updated_at = now() " +
                    "WHERE id = ?")) {
                ps.setString(1, "Dạ có đầy đủ sổ thẻ bảo hành chính hãng từ Geneva bạn nhé.");
                ps.setObject(2, sellerId);
                ps.setTimestamp(3, Timestamp.from(now));
                ps.setObject(4, inquiryId);
                int rows = ps.executeUpdate();
                assertThat(rows).isEqualTo(1);
            }

            // Verify ANSWERED state
            try (PreparedStatement ps = conn.prepareStatement(
                    "SELECT answer, answered_by, answered_at, status FROM auction_svc.auction_inquiries WHERE id = ?")) {
                ps.setObject(1, inquiryId);
                try (ResultSet rs = ps.executeQuery()) {
                    assertThat(rs.next()).isTrue();
                    assertThat(rs.getString("status")).isEqualTo("ANSWERED");
                    assertThat(rs.getString("answer")).contains("Dạ có đầy đủ sổ thẻ bảo hành");
                    assertThat((UUID) rs.getObject("answered_by")).isEqualTo(sellerId);
                    assertThat(rs.getTimestamp("answered_at")).isNotNull();
                }
            }
        }
    }

    @Test
    @Order(6)
    @DisplayName("D2. Multiple inquiries by the same sender on the same auction are allowed")
    void inquiry_multipleInquiriesSameSender_allowed() throws SQLException {
        UUID auctionId = UUID.fromString("a1000000-0000-0000-0000-000000000001");
        UUID buyerId = UUID.randomUUID();

        try (Connection conn = createConnection(null)) {
            for (int i = 1; i <= 3; i++) {
                try (PreparedStatement ps = conn.prepareStatement(
                        "INSERT INTO auction_svc.auction_inquiries (" +
                        " id, auction_id, sender_id, question, status) " +
                        "VALUES (?, ?, ?, ?, 'PENDING')")) {
                    ps.setObject(1, UUID.randomUUID());
                    ps.setObject(2, auctionId);
                    ps.setObject(3, buyerId);
                    ps.setString(4, "Câu hỏi số " + i + " từ cùng một người mua?");
                    ps.executeUpdate();
                }
            }

            try (PreparedStatement ps = conn.prepareStatement(
                    "SELECT COUNT(*) FROM auction_svc.auction_inquiries WHERE auction_id = ? AND sender_id = ?")) {
                ps.setObject(1, auctionId);
                ps.setObject(2, buyerId);
                try (ResultSet rs = ps.executeQuery()) {
                    assertThat(rs.next()).isTrue();
                    assertThat(rs.getInt(1)).isEqualTo(3);
                }
            }
        }
    }

    @Test
    @Order(7)
    @DisplayName("D3. Invalid status is rejected by check constraint")
    void inquiry_invalidStatus_rejected() throws SQLException {
        UUID auctionId = UUID.fromString("a1000000-0000-0000-0000-000000000001");

        try (Connection conn = createConnection(null)) {
            assertThatThrownBy(() -> {
                try (PreparedStatement ps = conn.prepareStatement(
                        "INSERT INTO auction_svc.auction_inquiries (" +
                        " id, auction_id, sender_id, question, status) " +
                        "VALUES (?, ?, ?, ?, 'HIDDEN')")) {
                    ps.setObject(1, UUID.randomUUID());
                    ps.setObject(2, auctionId);
                    ps.setObject(3, UUID.randomUUID());
                    ps.setString(4, "Test câu hỏi với status không hợp lệ?");
                    ps.executeUpdate();
                }
            }).isInstanceOf(SQLException.class)
              .satisfies(e -> assertThat(e.getMessage()).containsAnyOf("ck_auction_inquiries_status", "ck_auction_inquiries_state_consistency"));
        }
    }

    @Test
    @Order(8)
    @DisplayName("D4. Blank or whitespace-only (spaces, tabs, newlines) question is rejected by check constraint")
    void inquiry_blankQuestion_rejected() throws SQLException {
        UUID auctionId = UUID.fromString("a1000000-0000-0000-0000-000000000001");

        try (Connection conn = createConnection(null)) {
            // Spaces only
            assertThatThrownBy(() -> {
                try (PreparedStatement ps = conn.prepareStatement(
                        "INSERT INTO auction_svc.auction_inquiries (" +
                        " id, auction_id, sender_id, question, status) " +
                        "VALUES (?, ?, ?, ?, 'PENDING')")) {
                    ps.setObject(1, UUID.randomUUID());
                    ps.setObject(2, auctionId);
                    ps.setObject(3, UUID.randomUUID());
                    ps.setString(4, "   ");
                    ps.executeUpdate();
                }
            }).isInstanceOf(SQLException.class)
              .hasMessageContaining("ck_auction_inquiries_question_not_blank");

            // Tabs and newlines only
            assertThatThrownBy(() -> {
                try (PreparedStatement ps = conn.prepareStatement(
                        "INSERT INTO auction_svc.auction_inquiries (" +
                        " id, auction_id, sender_id, question, status) " +
                        "VALUES (?, ?, ?, ?, 'PENDING')")) {
                    ps.setObject(1, UUID.randomUUID());
                    ps.setObject(2, auctionId);
                    ps.setObject(3, UUID.randomUUID());
                    ps.setString(4, "\t\r\n  \n\t");
                    ps.executeUpdate();
                }
            }).isInstanceOf(SQLException.class)
              .hasMessageContaining("ck_auction_inquiries_question_not_blank");
        }
    }

    @Test
    @Order(9)
    @DisplayName("D5. Oversized question (>1000 chars) is rejected by check constraint")
    void inquiry_oversizedQuestion_rejected() throws SQLException {
        UUID auctionId = UUID.fromString("a1000000-0000-0000-0000-000000000001");
        String oversized = "Q".repeat(1001);

        try (Connection conn = createConnection(null)) {
            assertThatThrownBy(() -> {
                try (PreparedStatement ps = conn.prepareStatement(
                        "INSERT INTO auction_svc.auction_inquiries (" +
                        " id, auction_id, sender_id, question, status) " +
                        "VALUES (?, ?, ?, ?, 'PENDING')")) {
                    ps.setObject(1, UUID.randomUUID());
                    ps.setObject(2, auctionId);
                    ps.setObject(3, UUID.randomUUID());
                    ps.setString(4, oversized);
                    ps.executeUpdate();
                }
            }).isInstanceOf(SQLException.class)
              .hasMessageContaining("ck_auction_inquiries_question_max_length");
        }
    }

    @Test
    @Order(10)
    @DisplayName("D6. Whitespace-only or oversized (>2000 chars) answer is rejected by check constraint")
    void inquiry_invalidAnswer_rejected() throws SQLException {
        UUID auctionId = UUID.fromString("a1000000-0000-0000-0000-000000000001");

        try (Connection conn = createConnection(null)) {
            // Whitespace-only answer (spaces, tabs, newlines)
            assertThatThrownBy(() -> {
                try (PreparedStatement ps = conn.prepareStatement(
                        "INSERT INTO auction_svc.auction_inquiries (" +
                        " id, auction_id, sender_id, question, status, answer, answered_by, answered_at) " +
                        "VALUES (?, ?, ?, ?, 'ANSWERED', ?, ?, now())")) {
                    ps.setObject(1, UUID.randomUUID());
                    ps.setObject(2, auctionId);
                    ps.setObject(3, UUID.randomUUID());
                    ps.setString(4, "Câu hỏi hợp lệ?");
                    ps.setString(5, " \t\r\n ");
                    ps.setObject(6, UUID.randomUUID());
                    ps.executeUpdate();
                }
            }).isInstanceOf(SQLException.class)
              .hasMessageContaining("ck_auction_inquiries_answer_not_blank");

            // Oversized answer (> 2000 chars)
            String oversizedAnswer = "A".repeat(2001);
            assertThatThrownBy(() -> {
                try (PreparedStatement ps = conn.prepareStatement(
                        "INSERT INTO auction_svc.auction_inquiries (" +
                        " id, auction_id, sender_id, question, status, answer, answered_by, answered_at) " +
                        "VALUES (?, ?, ?, ?, 'ANSWERED', ?, ?, now())")) {
                    ps.setObject(1, UUID.randomUUID());
                    ps.setObject(2, auctionId);
                    ps.setObject(3, UUID.randomUUID());
                    ps.setString(4, "Câu hỏi hợp lệ?");
                    ps.setString(5, oversizedAnswer);
                    ps.setObject(6, UUID.randomUUID());
                    ps.executeUpdate();
                }
            }).isInstanceOf(SQLException.class)
              .hasMessageContaining("ck_auction_inquiries_answer_max_length");
        }
    }

    @Test
    @Order(11)
    @DisplayName("D7. State consistency constraint rejects invalid combinations for PENDING and ANSWERED")
    void inquiry_answeredWithoutDetails_rejectedByConsistencyConstraint() throws SQLException {
        UUID auctionId = UUID.fromString("a1000000-0000-0000-0000-000000000001");

        try (Connection conn = createConnection(null)) {
            // 1. ANSWERED but answer is null
            assertThatThrownBy(() -> {
                try (PreparedStatement ps = conn.prepareStatement(
                        "INSERT INTO auction_svc.auction_inquiries (" +
                        " id, auction_id, sender_id, question, status, answered_by, answered_at) " +
                        "VALUES (?, ?, ?, ?, 'ANSWERED', ?, now())")) {
                    ps.setObject(1, UUID.randomUUID());
                    ps.setObject(2, auctionId);
                    ps.setObject(3, UUID.randomUUID());
                    ps.setString(4, "Câu hỏi hợp lệ?");
                    ps.setObject(5, UUID.randomUUID());
                    ps.executeUpdate();
                }
            }).isInstanceOf(SQLException.class)
              .hasMessageContaining("ck_auction_inquiries_state_consistency");

            // 2. ANSWERED but answered_by is null
            assertThatThrownBy(() -> {
                try (PreparedStatement ps = conn.prepareStatement(
                        "INSERT INTO auction_svc.auction_inquiries (" +
                        " id, auction_id, sender_id, question, status, answer, answered_at) " +
                        "VALUES (?, ?, ?, ?, 'ANSWERED', 'Câu trả lời hợp lệ', now())")) {
                    ps.setObject(1, UUID.randomUUID());
                    ps.setObject(2, auctionId);
                    ps.setObject(3, UUID.randomUUID());
                    ps.setString(4, "Câu hỏi hợp lệ?");
                    ps.executeUpdate();
                }
            }).isInstanceOf(SQLException.class)
              .hasMessageContaining("ck_auction_inquiries_state_consistency");

            // 3. ANSWERED but answered_at is null
            assertThatThrownBy(() -> {
                try (PreparedStatement ps = conn.prepareStatement(
                        "INSERT INTO auction_svc.auction_inquiries (" +
                        " id, auction_id, sender_id, question, status, answer, answered_by) " +
                        "VALUES (?, ?, ?, ?, 'ANSWERED', 'Câu trả lời hợp lệ', ?)")) {
                    ps.setObject(1, UUID.randomUUID());
                    ps.setObject(2, auctionId);
                    ps.setObject(3, UUID.randomUUID());
                    ps.setString(4, "Câu hỏi hợp lệ?");
                    ps.setObject(5, UUID.randomUUID());
                    ps.executeUpdate();
                }
            }).isInstanceOf(SQLException.class)
              .hasMessageContaining("ck_auction_inquiries_state_consistency");

            // 4. PENDING but answer is non-null
            assertThatThrownBy(() -> {
                try (PreparedStatement ps = conn.prepareStatement(
                        "INSERT INTO auction_svc.auction_inquiries (" +
                        " id, auction_id, sender_id, question, status, answer) " +
                        "VALUES (?, ?, ?, ?, 'PENDING', 'Câu trả lời nhưng status vẫn PENDING')")) {
                    ps.setObject(1, UUID.randomUUID());
                    ps.setObject(2, auctionId);
                    ps.setObject(3, UUID.randomUUID());
                    ps.setString(4, "Câu hỏi hợp lệ?");
                    ps.executeUpdate();
                }
            }).isInstanceOf(SQLException.class)
              .hasMessageContaining("ck_auction_inquiries_state_consistency");

            // 5. PENDING but answered_by is non-null
            assertThatThrownBy(() -> {
                try (PreparedStatement ps = conn.prepareStatement(
                        "INSERT INTO auction_svc.auction_inquiries (" +
                        " id, auction_id, sender_id, question, status, answered_by) " +
                        "VALUES (?, ?, ?, ?, 'PENDING', ?)")) {
                    ps.setObject(1, UUID.randomUUID());
                    ps.setObject(2, auctionId);
                    ps.setObject(3, UUID.randomUUID());
                    ps.setString(4, "Câu hỏi hợp lệ?");
                    ps.setObject(5, UUID.randomUUID());
                    ps.executeUpdate();
                }
            }).isInstanceOf(SQLException.class)
              .hasMessageContaining("ck_auction_inquiries_state_consistency");

            // 6. PENDING but answered_at is non-null
            assertThatThrownBy(() -> {
                try (PreparedStatement ps = conn.prepareStatement(
                        "INSERT INTO auction_svc.auction_inquiries (" +
                        " id, auction_id, sender_id, question, status, answered_at) " +
                        "VALUES (?, ?, ?, ?, 'PENDING', now())")) {
                    ps.setObject(1, UUID.randomUUID());
                    ps.setObject(2, auctionId);
                    ps.setObject(3, UUID.randomUUID());
                    ps.setString(4, "Câu hỏi hợp lệ?");
                    ps.executeUpdate();
                }
            }).isInstanceOf(SQLException.class)
              .hasMessageContaining("ck_auction_inquiries_state_consistency");
        }
    }

    @Test
    @Order(12)
    @DisplayName("D8. Invalid auction_id is rejected by foreign key constraint")
    void inquiry_invalidAuctionId_rejectedByFk() throws SQLException {
        UUID nonExistentAuctionId = UUID.randomUUID();

        try (Connection conn = createConnection(null)) {
            assertThatThrownBy(() -> {
                try (PreparedStatement ps = conn.prepareStatement(
                        "INSERT INTO auction_svc.auction_inquiries (" +
                        " id, auction_id, sender_id, question, status) " +
                        "VALUES (?, ?, ?, ?, 'PENDING')")) {
                    ps.setObject(1, UUID.randomUUID());
                    ps.setObject(2, nonExistentAuctionId);
                    ps.setObject(3, UUID.randomUUID());
                    ps.setString(4, "Câu hỏi trên phiên không tồn tại?");
                    ps.executeUpdate();
                }
            }).isInstanceOf(SQLException.class)
              .hasMessageContaining("auction_inquiries_auction_id_fkey");
        }
    }

    @Test
    @Order(13)
    @DisplayName("D9. Deleting an auction with inquiries is RESTRICTED (cannot delete parent auction)")
    void inquiry_auctionDeletion_restricted() throws SQLException {
        UUID tempAuctionId = UUID.randomUUID();

        try (Connection conn = createConnection(null)) {
            // 1. Insert temporary auction
            try (PreparedStatement ps = conn.prepareStatement(
                    "INSERT INTO auction_svc.auctions (" +
                    " id, product_id, sku_id, seller_id, starting_price, bid_increment, current_price, " +
                    " start_time, end_time, original_end_time, status) " +
                    "VALUES (?, ?, ?, ?, 100000, 10000, 100000, now(), now() + interval '1 day', now() + interval '1 day', 'SCHEDULED')")) {
                ps.setObject(1, tempAuctionId);
                ps.setObject(2, UUID.randomUUID());
                ps.setObject(3, UUID.randomUUID());
                ps.setObject(4, UUID.randomUUID());
                ps.executeUpdate();
            }

            // 2. Insert inquiry on this auction
            try (PreparedStatement ps = conn.prepareStatement(
                    "INSERT INTO auction_svc.auction_inquiries (" +
                    " id, auction_id, sender_id, question, status) " +
                    "VALUES (?, ?, ?, ?, 'PENDING')")) {
                ps.setObject(1, UUID.randomUUID());
                ps.setObject(2, tempAuctionId);
                ps.setObject(3, UUID.randomUUID());
                ps.setString(4, "Câu hỏi thử nghiệm ràng buộc xóa?");
                ps.executeUpdate();
            }

            // 3. Attempt to delete auction -> Must fail with FK violation due to ON DELETE RESTRICT
            assertThatThrownBy(() -> {
                try (PreparedStatement ps = conn.prepareStatement(
                        "DELETE FROM auction_svc.auctions WHERE id = ?")) {
                    ps.setObject(1, tempAuctionId);
                    ps.executeUpdate();
                }
            }).isInstanceOf(SQLException.class)
              .hasMessageContaining("auction_inquiries_auction_id_fkey");
        }
    }

    @Test
    @Order(14)
    @DisplayName("D10. Verify indexes on auction_inquiries exist in PostgreSQL catalog")
    void inquiry_indexesExistInCatalog() throws SQLException {
        try (Connection conn = createConnection(null)) {
            try (PreparedStatement ps = conn.prepareStatement(
                    "SELECT indexname FROM pg_indexes WHERE schemaname = 'auction_svc' AND tablename = 'auction_inquiries'")) {
                try (ResultSet rs = ps.executeQuery()) {
                    List<String> indexes = new ArrayList<>();
                    while (rs.next()) {
                        indexes.add(rs.getString("indexname"));
                    }

                    assertThat(indexes).contains(
                            "ix_auction_inquiries_auction_created",
                            "ix_auction_inquiries_sender",
                            "ix_auction_inquiries_status"
                    );
                }
            }
        }
    }
}
