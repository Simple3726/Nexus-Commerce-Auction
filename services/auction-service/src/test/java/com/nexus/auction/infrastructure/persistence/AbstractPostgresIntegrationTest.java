package com.nexus.auction.infrastructure.persistence;

import java.net.InetSocketAddress;
import java.net.Socket;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.Statement;
import org.junit.jupiter.api.extension.ExtendWith;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;

/**
 * Base class for auction integration tests requiring real PostgreSQL.
 * Connects to running Docker container (nexus-postgres on 5434 or 5432).
 * Gracefully skips when PostgreSQL is unreachable.
 */
@ExtendWith(PostgresContainerAvailableCondition.class)
public abstract class AbstractPostgresIntegrationTest {

    private static final Logger log = LoggerFactory.getLogger(AbstractPostgresIntegrationTest.class);

    static final String DB_URL;
    static final String DB_USER;
    static final String DB_PASSWORD;
    static final boolean POSTGRES_AVAILABLE;

    static {
        System.setProperty("user.timezone", "UTC");
        java.util.TimeZone.setDefault(java.util.TimeZone.getTimeZone("UTC"));

        String url = null;
        String user = null;
        String password = null;
        boolean available = false;

        int[] ports = {5434, 5432};
        for (int port : ports) {
            if (isLocalPortOpen("127.0.0.1", port, 1000)) {
                String testUrl = "jdbc:postgresql://127.0.0.1:" + port + "/postgres?sslmode=disable&currentSchema=auction_svc&stringtype=unspecified";
                String testUser = "auction_app";
                String testPass = "local_auction_pw";
                try (Connection conn = DriverManager.getConnection(testUrl, testUser, testPass);
                     Statement stmt = conn.createStatement()) {
                    stmt.execute("SELECT 1;");
                    url = testUrl;
                    user = testUser;
                    password = testPass;
                    available = true;
                    log.info("Connected to PostgreSQL Docker container on port {}: {}", port, url);
                    break;
                } catch (Throwable t) {
                    System.err.println("Port " + port + " connection error: " + t.getClass().getName() + " - " + t.getMessage());
                    t.printStackTrace();
                }
            }
        }

        DB_URL = url;
        DB_USER = user;
        DB_PASSWORD = password;
        POSTGRES_AVAILABLE = available;

        if (!POSTGRES_AVAILABLE) {
            log.warn("PostgreSQL container is not reachable. PostgreSQL integration tests will be skipped.");
        }
    }

    private static boolean isLocalPortOpen(String host, int port, int timeoutMs) {
        try (Socket socket = new Socket()) {
            socket.connect(new InetSocketAddress(host, port), timeoutMs);
            return true;
        } catch (Throwable t) {
            return false;
        }
    }

    public static boolean isDatabaseAvailable() {
        return POSTGRES_AVAILABLE;
    }

    @DynamicPropertySource
    static void configureDataSource(DynamicPropertyRegistry registry) {
        if (POSTGRES_AVAILABLE && DB_URL != null) {
            registry.add("spring.datasource.url", () -> DB_URL);
            registry.add("spring.datasource.username", () -> DB_USER);
            registry.add("spring.datasource.password", () -> DB_PASSWORD);
            registry.add("spring.flyway.url", () -> DB_URL);
            registry.add("spring.flyway.user", () -> DB_USER);
            registry.add("spring.flyway.password", () -> DB_PASSWORD);
            registry.add("spring.flyway.create-schemas", () -> true);
            registry.add("spring.flyway.enabled", () -> true);
        }
    }
}
