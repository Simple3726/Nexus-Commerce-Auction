package com.nexus.notification.chat.infrastructure.persistence;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.nexus.notification.infrastructure.persistence.AbstractPostgresIntegrationTest;
import com.nexus.notification.infrastructure.persistence.PostgresContainerAvailableCondition;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Savepoint;
import java.sql.Statement;
import java.util.HashSet;
import java.util.Set;
import java.util.UUID;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.MethodOrderer;
import org.junit.jupiter.api.Order;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestInstance;
import org.junit.jupiter.api.TestMethodOrder;
import org.junit.jupiter.api.extension.ExtendWith;
import org.testcontainers.containers.PostgreSQLContainer;

/**
 * Isolated PostgreSQL 16 integration tests verifying Flyway migration V4__create_chat_tables.sql:
 * - Fresh install (V1 -> V4)
 * - Upgrade migration (V3 -> V4) preserving existing notification rows
 * - Schema, 6 tables, constraints, partial/GIN/lease indexes, FKs, zero cross-schema FKs,
 *   pg_trgm search_path behavior, and rejection of invalid data.
 */
@ExtendWith(PostgresContainerAvailableCondition.class)
@TestInstance(TestInstance.Lifecycle.PER_CLASS)
@TestMethodOrder(MethodOrderer.OrderAnnotation.class)
class V4ChatMigrationIntegrationTest {

    private static PostgreSQLContainer<?> freshPostgres;
    private static PostgreSQLContainer<?> upgradePostgres;

    private String freshUrl;
    private String freshUser;
    private String freshPassword;

    private String upgradeUrl;
    private String upgradeUser;
    private String upgradePassword;

    private boolean usingFallbackLocalPostgres = false;
    private String freshSchema = "notification_svc";
    private String upgradeSchema = "notification_svc";

    @BeforeAll
    void setUpDatabases() throws SQLException {
        if (System.getProperty("api.version") == null && System.getenv("DOCKER_API_VERSION") == null) {
            System.setProperty("api.version", "1.44");
        }

        if (PostgresContainerAvailableCondition.isDockerAvailable()
                && !PostgresContainerAvailableCondition.isForceLocalPostgres()) {
            freshPostgres = new PostgreSQLContainer<>("postgres:16-alpine")
                    .withInitScript("db/init/notification_schema.sql");
            freshPostgres.start();
            freshUrl = withCurrentSchema(freshPostgres.getJdbcUrl(), "notification_svc");
            freshUser = freshPostgres.getUsername();
            freshPassword = freshPostgres.getPassword();

            upgradePostgres = new PostgreSQLContainer<>("postgres:16-alpine")
                    .withInitScript("db/init/notification_schema.sql");
            upgradePostgres.start();
            upgradeUrl = withCurrentSchema(upgradePostgres.getJdbcUrl(), "notification_svc");
            upgradeUser = upgradePostgres.getUsername();
            upgradePassword = upgradePostgres.getPassword();
        } else if (PostgresContainerAvailableCondition.isLocalPostgresAvailable()) {
            usingFallbackLocalPostgres = true;
            String host = AbstractPostgresIntegrationTest.resolveConfig("LOCAL_POSTGRES_HOST", "local.postgres.host", "127.0.0.1");
            Integer workingPort = PostgresContainerAvailableCondition.resolveWorkingLocalPort();
            String port = workingPort != null ? String.valueOf(workingPort) : "5434";
            String db = AbstractPostgresIntegrationTest.resolveConfig("LOCAL_POSTGRES_DB", "local.postgres.db", "postgres");
            String user = AbstractPostgresIntegrationTest.resolveConfig("LOCAL_POSTGRES_USER", "local.postgres.user", "notification_app");
            String password = AbstractPostgresIntegrationTest.resolveConfig("LOCAL_POSTGRES_PASSWORD", "local.postgres.password", "local_notification_pw");

            String suffix = UUID.randomUUID().toString().replace("-", "").substring(0, 8);
            freshSchema = "notification_chat_fresh_" + suffix;
            upgradeSchema = "notification_chat_upg_" + suffix;

            String baseUrl = "jdbc:postgresql://" + host + ":" + port + "/" + db + "?sslmode=disable";
            try (Connection conn = DriverManager.getConnection(baseUrl, user, password);
                 Statement stmt = conn.createStatement()) {
                stmt.execute("CREATE SCHEMA IF NOT EXISTS " + freshSchema);
                stmt.execute("CREATE SCHEMA IF NOT EXISTS " + upgradeSchema);
            }

            freshUrl = withCurrentSchema(baseUrl, freshSchema);
            freshUser = user;
            freshPassword = password;

            upgradeUrl = withCurrentSchema(baseUrl, upgradeSchema);
            upgradeUser = user;
            upgradePassword = password;
        } else {
            throw new IllegalStateException("Neither Docker nor local PostgreSQL test instance is available");
        }
    }

    @AfterAll
    void tearDownDatabases() {
        if (freshPostgres != null && freshPostgres.isRunning()) {
            freshPostgres.stop();
        }
        if (upgradePostgres != null && upgradePostgres.isRunning()) {
            upgradePostgres.stop();
        }
        if (usingFallbackLocalPostgres) {
            try (Connection conn = DriverManager.getConnection(
                    freshUrl.substring(0, freshUrl.indexOf("&currentSchema")), freshUser, freshPassword);
                 Statement stmt = conn.createStatement()) {
                stmt.execute("DROP SCHEMA IF EXISTS " + freshSchema + " CASCADE");
                stmt.execute("DROP SCHEMA IF EXISTS " + upgradeSchema + " CASCADE");
            } catch (SQLException ignored) {
            }
        }
    }

    @Test
    @Order(1)
    void freshMigration_V1ToV4_createsAll6TablesConstraintsIndexesAndNoCrossSchemaFks() throws SQLException {
        Flyway flyway = Flyway.configure()
                .dataSource(freshUrl, freshUser, freshPassword)
                .schemas(freshSchema)
                .defaultSchema(freshSchema)
                .locations("classpath:db/migration")
                .target("4")
                .load();
        var result = flyway.migrate();
        assertThat(result.migrationsExecuted).isEqualTo(4);

        try (Connection conn = DriverManager.getConnection(freshUrl, freshUser, freshPassword)) {
            // 1. Verify flyway_schema_history has V1..V4
            Set<String> appliedVersions = new HashSet<>();
            try (PreparedStatement ps = conn.prepareStatement(
                    "SELECT version, script, success FROM " + freshSchema + ".flyway_schema_history")) {
                try (ResultSet rs = ps.executeQuery()) {
                    while (rs.next()) {
                        assertThat(rs.getBoolean("success")).isTrue();
                        appliedVersions.add(rs.getString("version"));
                        if ("4".equals(rs.getString("version"))) {
                            assertThat(rs.getString("script")).isEqualTo("V4__create_chat_tables.sql");
                        }
                    }
                }
            }
            assertThat(appliedVersions).containsExactlyInAnyOrder("1", "2", "3", "4");

            // 2. Verify all 6 chat_* tables + existing notification tables
            Set<String> tables = queryTables(conn, freshSchema);
            assertThat(tables).contains(
                    "notification",
                    "notification_channel",
                    "notification_template",
                    "user_contact",
                    "outbox_event",
                    "inbox_event",
                    "chat_conversations",
                    "chat_conversation_participants",
                    "chat_messages",
                    "chat_message_attachments",
                    "chat_conversation_items",
                    "chat_outbox_events"
            );

            // 3. Verify all expected indexes exist
            Set<String> indexes = queryIndexes(conn, freshSchema);
            assertThat(indexes).contains(
                    "uq_chat_conv_direct_pair",
                    "uq_chat_conv_complaint_code",
                    "idx_chat_conv_sort",
                    "idx_chat_conv_dispute_trgm",
                    "uq_chat_participant_conv_user",
                    "idx_chat_participant_user_role",
                    "idx_chat_participant_name_trgm",
                    "uq_chat_msg_idempotency",
                    "idx_chat_msg_cursor_page",
                    "idx_chat_attachment_msg",
                    "uq_chat_conv_item",
                    "idx_chat_conv_item_sort",
                    "idx_chat_conv_item_title_trgm",
                    "idx_chat_outbox_claimable",
                    "idx_chat_outbox_expired_lease",
                    "idx_chat_outbox_cleanup"
            );

            // 4. Verify Foreign Keys stay strictly within freshSchema (zero cross-schema FKs)
            int fkCount = 0;
            try (PreparedStatement ps = conn.prepareStatement("""
                    SELECT con.conname, tgt_ns.nspname AS target_schema, tgt_cls.relname AS target_table
                    FROM pg_constraint con
                    JOIN pg_class src_cls ON src_cls.oid = con.conrelid
                    JOIN pg_namespace src_ns ON src_ns.oid = src_cls.relnamespace
                    JOIN pg_class tgt_cls ON tgt_cls.oid = con.confrelid
                    JOIN pg_namespace tgt_ns ON tgt_ns.oid = tgt_cls.relnamespace
                    WHERE con.contype = 'f'
                      AND src_ns.nspname = ?
                      AND src_cls.relname LIKE 'chat_%'
                    """)) {
                ps.setString(1, freshSchema);
                try (ResultSet rs = ps.executeQuery()) {
                    while (rs.next()) {
                        fkCount++;
                        assertThat(rs.getString("target_schema")).isEqualTo(freshSchema);
                        assertThat(rs.getString("target_table")).startsWith("chat_");
                    }
                }
            }
            assertThat(fkCount).isEqualTo(5);

            // 5. Verify pg_trgm search works with search_path
            verifyPgTrgmSearchAndInvalidConstraints(conn, freshSchema);
        }
    }

    @Test
    @Order(2)
    void upgradeMigration_V3ToV4_preservesExistingNotificationDataAndAppliesV4Cleanly() throws SQLException {
        // Step 1: Migrate only up to V3
        Flyway flywayV3 = Flyway.configure()
                .dataSource(upgradeUrl, upgradeUser, upgradePassword)
                .schemas(upgradeSchema)
                .defaultSchema(upgradeSchema)
                .locations("classpath:db/migration")
                .target("3")
                .load();
        flywayV3.migrate();

        UUID existingUserId = UUID.randomUUID();
        UUID existingNotifId = UUID.randomUUID();
        UUID existingSourceEventId = UUID.randomUUID();

        // Step 2: Insert pre-existing notification data before V4
        try (Connection conn = DriverManager.getConnection(upgradeUrl, upgradeUser, upgradePassword)) {
            try (PreparedStatement ps = conn.prepareStatement("""
                    INSERT INTO notification (id, user_id, type, title, content, source_event_id, is_mandatory, is_read, audience)
                    VALUES (?, ?, 'OUTBID', 'Outbid Alert', 'Bid higher now', ?, FALSE, FALSE, 'BUYER')
                    """)) {
                ps.setObject(1, existingNotifId);
                ps.setObject(2, existingUserId);
                ps.setObject(3, existingSourceEventId);
                ps.executeUpdate();
            }
            try (PreparedStatement ps = conn.prepareStatement("""
                    INSERT INTO user_contact (user_id, email, full_name, locale, email_status)
                    VALUES (?, 'buyer@nexus.vn', 'Buyer Nexus', 'vi', 'VALID')
                    """)) {
                ps.setObject(1, existingUserId);
                ps.executeUpdate();
            }
        }

        // Step 3: Upgrade from V3 -> V4
        Flyway flywayV4 = Flyway.configure()
                .dataSource(upgradeUrl, upgradeUser, upgradePassword)
                .schemas(upgradeSchema)
                .defaultSchema(upgradeSchema)
                .locations("classpath:db/migration")
                .target("4")
                .load();
        var upgradeResult = flywayV4.migrate();
        assertThat(upgradeResult.migrationsExecuted).isEqualTo(1);

        // Step 4: Assert pre-existing notification data preserved and V4 tables exist
        try (Connection conn = DriverManager.getConnection(upgradeUrl, upgradeUser, upgradePassword)) {
            try (PreparedStatement ps = conn.prepareStatement(
                    "SELECT user_id, type, title, audience FROM notification WHERE id = ?")) {
                ps.setObject(1, existingNotifId);
                try (ResultSet rs = ps.executeQuery()) {
                    assertThat(rs.next()).isTrue();
                    assertThat(rs.getObject("user_id", UUID.class)).isEqualTo(existingUserId);
                    assertThat(rs.getString("type")).isEqualTo("OUTBID");
                    assertThat(rs.getString("audience")).isEqualTo("BUYER");
                }
            }
            try (PreparedStatement ps = conn.prepareStatement(
                    "SELECT COUNT(*) FROM notification_template")) {
                try (ResultSet rs = ps.executeQuery()) {
                    assertThat(rs.next()).isTrue();
                    assertThat(rs.getInt(1)).isGreaterThanOrEqualTo(8);
                }
            }
            Set<String> tables = queryTables(conn, upgradeSchema);
            assertThat(tables).contains(
                    "chat_conversations",
                    "chat_conversation_participants",
                    "chat_messages",
                    "chat_message_attachments",
                    "chat_conversation_items",
                    "chat_outbox_events"
            );
        }
    }

    private void verifyPgTrgmSearchAndInvalidConstraints(Connection conn, String schema) throws SQLException {
        conn.setAutoCommit(false);
        try {
            UUID convId = UUID.randomUUID();
            UUID buyerId = UUID.randomUUID();
            UUID sellerId = UUID.randomUUID();
            UUID msgId = UUID.randomUUID();

            try (Statement s = conn.createStatement()) {
                s.execute("SET search_path TO " + schema + ", extensions, public");
            }

            // Seed valid parent conversation & message
            try (PreparedStatement ps = conn.prepareStatement("""
                    INSERT INTO chat_conversations (conversation_id, channel_type, status, buyer_id, seller_id, dispute_code)
                    VALUES (?, 'COMPLAINT', 'ACTIVE', ?, ?, 'DSP-8821')
                    """)) {
                ps.setObject(1, convId);
                ps.setObject(2, buyerId);
                ps.setObject(3, sellerId);
                ps.executeUpdate();
            }
            try (PreparedStatement ps = conn.prepareStatement("""
                    INSERT INTO chat_conversation_participants (conversation_id, user_id, participant_role, display_name)
                    VALUES (?, ?, 'SELLER', 'Nexus Audio Lab')
                    """)) {
                ps.setObject(1, convId);
                ps.setObject(2, sellerId);
                ps.executeUpdate();
            }
            try (PreparedStatement ps = conn.prepareStatement("""
                    INSERT INTO chat_messages (message_id, conversation_id, sender_id, sender_role, message_type, content, client_message_id)
                    VALUES (?, ?, ?, 'SELLER', 'TEXT', 'Hello', 'cli-seed-1')
                    """)) {
                ps.setObject(1, msgId);
                ps.setObject(2, convId);
                ps.setObject(3, sellerId);
                ps.executeUpdate();
            }

            // Verify trigram ILIKE search works via extensions.gin_trgm_ops
            try (PreparedStatement ps = conn.prepareStatement("""
                    SELECT c.dispute_code
                    FROM chat_conversations c
                    JOIN chat_conversation_participants p ON p.conversation_id = c.conversation_id
                    WHERE c.dispute_code ILIKE '%8821%'
                      AND p.display_name ILIKE '%audio%'
                    """)) {
                try (ResultSet rs = ps.executeQuery()) {
                    assertThat(rs.next()).isTrue();
                    assertThat(rs.getString(1)).isEqualTo("DSP-8821");
                }
            }

            // Reject invalid self-chat
            assertSqlConstraintFailure(conn,
                    "INSERT INTO chat_conversations (channel_type, buyer_id, seller_id) VALUES ('COMMERCE', '"
                            + buyerId + "', '" + buyerId + "')");

            // Reject COMPLAINT without dispute_code
            assertSqlConstraintFailure(conn,
                    "INSERT INTO chat_conversations (channel_type, buyer_id, seller_id) VALUES ('COMPLAINT', '"
                            + UUID.randomUUID() + "', '" + UUID.randomUUID() + "')");

            // Reject duplicate COMPLAINT dispute_code
            assertSqlConstraintFailure(conn,
                    "INSERT INTO chat_conversations (channel_type, buyer_id, seller_id, dispute_code) VALUES ('COMPLAINT', '"
                            + UUID.randomUUID() + "', '" + UUID.randomUUID() + "', 'DSP-8821')");

            // Reject negative unread_count
            assertSqlConstraintFailure(conn,
                    "INSERT INTO chat_conversation_participants (conversation_id, user_id, participant_role, unread_count) VALUES ('"
                            + convId + "', '" + buyerId + "', 'BUYER', -1)");

            // Reject duplicate (conversation_id, sender_id, client_message_id)
            assertSqlConstraintFailure(conn,
                    "INSERT INTO chat_messages (conversation_id, sender_id, sender_role, message_type, content, client_message_id) VALUES ('"
                            + convId + "', '" + sellerId + "', 'SELLER', 'TEXT', 'Dup', 'cli-seed-1')");

            // Reject invalid attachment content_type
            assertSqlConstraintFailure(conn,
                    "INSERT INTO chat_message_attachments (message_id, conversation_id, file_name, file_url, content_type, file_size_bytes) VALUES ('"
                            + msgId + "', '" + convId + "', 'doc.pdf', 'http://minio/doc.pdf', 'application/pdf', 100)");

            // Reject oversized attachment (> 10MB)
            assertSqlConstraintFailure(conn,
                    "INSERT INTO chat_message_attachments (message_id, conversation_id, file_name, file_url, content_type, file_size_bytes) VALUES ('"
                            + msgId + "', '" + convId + "', 'huge.png', 'http://minio/huge.png', 'image/png', 10485761)");

            // Reject invalid outbox status
            assertSqlConstraintFailure(conn,
                    "INSERT INTO chat_outbox_events (conversation_id, event_type, payload, status) VALUES ('"
                            + convId + "', 'CHAT_MESSAGE_CREATED', '{}'::jsonb, 'UNKNOWN')");

            // Reject normalized_variant_id mismatch when variant_id IS NULL
            UUID randomVariant = UUID.randomUUID();
            assertSqlConstraintFailure(conn,
                    "INSERT INTO chat_conversation_items (conversation_id, item_type, item_id, variant_id, normalized_variant_id, item_title, item_snapshot, first_shared_by, last_shared_by) "
                            + "VALUES ('" + convId + "', 'PRODUCT', '" + UUID.randomUUID() + "', NULL, '" + randomVariant + "', 'Test', '{}'::jsonb, '" + buyerId + "', '" + buyerId + "')");

            // Reject normalized_variant_id mismatch when variant_id IS NOT NULL
            assertSqlConstraintFailure(conn,
                    "INSERT INTO chat_conversation_items (conversation_id, item_type, item_id, variant_id, normalized_variant_id, item_title, item_snapshot, first_shared_by, last_shared_by) "
                            + "VALUES ('" + convId + "', 'PRODUCT', '" + UUID.randomUUID() + "', '" + randomVariant + "', '00000000-0000-0000-0000-000000000000', 'Test', '{}'::jsonb, '" + buyerId + "', '" + buyerId + "')");
        } finally {
            conn.rollback();
            conn.setAutoCommit(true);
        }
    }

    private void assertSqlConstraintFailure(Connection conn, String sql) throws SQLException {
        Savepoint sp = conn.setSavepoint();
        try (Statement st = conn.createStatement()) {
            assertThatThrownBy(() -> st.execute(sql))
                    .isInstanceOf(SQLException.class);
        } finally {
            conn.rollback(sp);
        }
    }

    private Set<String> queryTables(Connection conn, String schema) throws SQLException {
        Set<String> result = new HashSet<>();
        try (PreparedStatement ps = conn.prepareStatement(
                "SELECT table_name FROM information_schema.tables WHERE table_schema = ?")) {
            ps.setString(1, schema);
            try (ResultSet rs = ps.executeQuery()) {
                while (rs.next()) {
                    result.add(rs.getString(1));
                }
            }
        }
        return result;
    }

    private Set<String> queryIndexes(Connection conn, String schema) throws SQLException {
        Set<String> result = new HashSet<>();
        try (PreparedStatement ps = conn.prepareStatement(
                "SELECT indexname FROM pg_indexes WHERE schemaname = ?")) {
            ps.setString(1, schema);
            try (ResultSet rs = ps.executeQuery()) {
                while (rs.next()) {
                    result.add(rs.getString(1));
                }
            }
        }
        return result;
    }

    private static String withCurrentSchema(String url, String schema) {
        return url.contains("?") ? url + "&currentSchema=" + schema : url + "?currentSchema=" + schema;
    }
}
