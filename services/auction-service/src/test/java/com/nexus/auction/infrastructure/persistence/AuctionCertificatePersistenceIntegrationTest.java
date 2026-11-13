package com.nexus.auction.infrastructure.persistence;

import static org.assertj.core.api.Assertions.assertThat;

import com.nexus.auction.domain.model.Auction;
import com.nexus.auction.domain.model.AuctionCertificate;
import com.nexus.auction.domain.model.AuctionStatus;
import com.nexus.auction.domain.model.VisibilityType;
import com.nexus.auction.infrastructure.persistence.adapter.AuctionRepositoryAdapter;
import java.math.BigDecimal;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.Statement;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.data.redis.connection.RedisConnectionFactory;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.testcontainers.containers.PostgreSQLContainer;

@SpringBootTest(properties = {
        "spring.autoconfigure.exclude=org.springframework.boot.autoconfigure.data.redis.RedisAutoConfiguration,org.springframework.boot.autoconfigure.data.redis.RedisReactiveAutoConfiguration",
        "management.health.redis.enabled=false"
})
@org.springframework.transaction.annotation.Transactional
class AuctionCertificatePersistenceIntegrationTest {

    private static PostgreSQLContainer<?> postgres;

    @BeforeAll
    static void startContainer() throws Exception {
        if (System.getProperty("api.version") == null && System.getenv("DOCKER_API_VERSION") == null) {
            System.setProperty("api.version", "1.44");
        }
        postgres = new PostgreSQLContainer<>("postgres:16-alpine");
        postgres.start();

        try (Connection conn = DriverManager.getConnection(postgres.getJdbcUrl(), postgres.getUsername(), postgres.getPassword());
             Statement stmt = conn.createStatement()) {
            stmt.execute("CREATE SCHEMA IF NOT EXISTS auction_svc;");
        }
    }

    @AfterAll
    static void stopContainer() {
        if (postgres != null) {
            postgres.stop();
        }
    }

    @DynamicPropertySource
    static void configureProperties(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url", () -> postgres.getJdbcUrl() + "&currentSchema=auction_svc");
        registry.add("spring.datasource.username", postgres::getUsername);
        registry.add("spring.datasource.password", postgres::getPassword);
        registry.add("spring.flyway.url", () -> postgres.getJdbcUrl() + "&currentSchema=auction_svc");
        registry.add("spring.flyway.user", postgres::getUsername);
        registry.add("spring.flyway.password", postgres::getPassword);
        registry.add("spring.flyway.schemas", () -> "auction_svc");
        registry.add("spring.flyway.default-schema", () -> "auction_svc");
        registry.add("spring.flyway.enabled", () -> "true");
    }

    @MockBean
    private JwtDecoder jwtDecoder;

    @MockBean
    private com.nexus.auction.application.port.out.HighestBidCache highestBidCache;

    @Autowired
    private AuctionRepositoryAdapter adapter;

    @Test
    @DisplayName("Lưu và nạp Auction kèm đầy đủ 6 trường Certificate và JSONB findings qua PostgreSQL")
    void saveAndFindAuction_withCompleteCertificate() {
        UUID auctionId = UUID.randomUUID();
        UUID sellerId = UUID.randomUUID();
        UUID productId = UUID.randomUUID();
        UUID skuId = UUID.randomUUID();
        Instant now = Instant.now();

        AuctionCertificate cert = new AuctionCertificate(
                "NX-POSTGRES-CERT-001",
                "Viện Giám Định Thụy Sỹ",
                LocalDate.of(2026, 11, 5),
                "AUTHENTIC_EXCELLENT",
                "Đồng hồ chính hãng, sai số +1s/ngày",
                List.of(
                        new AuctionCertificate.FindingItem("Bộ máy", "Calibre 3135 nguyên bản"),
                        new AuctionCertificate.FindingItem("Vỏ", "Thép 904L chưa đánh bóng")
                )
        );

        Auction auction = new Auction(
                auctionId,
                productId,
                skuId,
                sellerId,
                "Rolex Submariner Date",
                "https://cdn.nexus.io/submariner.jpg",
                new BigDecimal("250000000.00"),
                new BigDecimal("5000000.00"),
                VisibilityType.PUBLIC,
                new BigDecimal("250000000.00"),
                null,
                0,
                now.plusSeconds(3600),
                now.plusSeconds(86400),
                now.plusSeconds(86400),
                0,
                2,
                AuctionStatus.SCHEDULED,
                null, null, null, null, null, null, null, null, null,
                "RES-CERT-001",
                0,
                now,
                now,
                List.of(),
                cert
        );

        Auction saved = adapter.save(auction);
        assertThat(saved).isNotNull();

        Optional<Auction> foundOpt = adapter.findById(auctionId);
        assertThat(foundOpt).isPresent();
        Auction found = foundOpt.get();

        assertThat(found.getCertificate()).isNotNull();
        assertThat(found.getCertificate().certificateCode()).isEqualTo("NX-POSTGRES-CERT-001");
        assertThat(found.getCertificate().inspector()).isEqualTo("Viện Giám Định Thụy Sỹ");
        assertThat(found.getCertificate().inspectionDate()).isEqualTo(LocalDate.of(2026, 11, 5));
        assertThat(found.getCertificate().statusBadge()).isEqualTo("AUTHENTIC_EXCELLENT");
        assertThat(found.getCertificate().summary()).isEqualTo("Đồng hồ chính hãng, sai số +1s/ngày");
        assertThat(found.getCertificate().findings()).hasSize(2);
        assertThat(found.getCertificate().findings().get(0).label()).isEqualTo("Bộ máy");
        assertThat(found.getCertificate().findings().get(0).value()).isEqualTo("Calibre 3135 nguyên bản");
        assertThat(found.getCertificate().findings().get(1).label()).isEqualTo("Vỏ");
        assertThat(found.getCertificate().findings().get(1).value()).isEqualTo("Thép 904L chưa đánh bóng");
    }

    @Test
    @DisplayName("Cập nhật Certificate trên phiên đấu giá đã tồn tại trong DB")
    void updateAuction_updatesCertificateInDatabase() {
        UUID auctionId = UUID.randomUUID();
        UUID sellerId = UUID.randomUUID();
        Instant now = Instant.now();

        AuctionCertificate initialCert = new AuctionCertificate(
                "NX-INIT-001",
                "Chuyên gia A",
                LocalDate.of(2026, 10, 1),
                "PASSED",
                "Tình trạng ban đầu",
                List.of(new AuctionCertificate.FindingItem("Kính", "Sapphire"))
        );

        Auction auction = new Auction(
                auctionId,
                UUID.randomUUID(),
                UUID.randomUUID(),
                sellerId,
                "Patek Philippe Nautilus",
                "https://cdn.nexus.io/nautilus.jpg",
                new BigDecimal("800000000.00"),
                new BigDecimal("10000000.00"),
                VisibilityType.PUBLIC,
                new BigDecimal("800000000.00"),
                null,
                0,
                now.plusSeconds(3600),
                now.plusSeconds(86400),
                now.plusSeconds(86400),
                0,
                2,
                AuctionStatus.SCHEDULED,
                null, null, null, null, null, null, null, null, null,
                "RES-PP-001",
                0,
                now,
                now,
                List.of(),
                initialCert
        );

        adapter.save(auction);

        // Nạp và update
        Auction toUpdate = adapter.findById(auctionId).orElseThrow();
        AuctionCertificate updatedCert = new AuctionCertificate(
                "NX-INIT-001",
                "Hội đồng Giám Định Cao Cấp",
                LocalDate.of(2026, 11, 13),
                "MINT_COLLECTOR",
                "Tình trạng xuất sắc cấp bảo tàng",
                List.of(
                        new AuctionCertificate.FindingItem("Kính", "Sapphire nguyên khối"),
                        new AuctionCertificate.FindingItem("Hộp sổ", "Đầy đủ phụ kiện gốc")
                )
        );
        toUpdate.setCertificate(updatedCert);
        adapter.save(toUpdate);

        Auction reloaded = adapter.findById(auctionId).orElseThrow();
        assertThat(reloaded.getCertificate()).isNotNull();
        assertThat(reloaded.getCertificate().inspector()).isEqualTo("Hội đồng Giám Định Cao Cấp");
        assertThat(reloaded.getCertificate().inspectionDate()).isEqualTo(LocalDate.of(2026, 11, 13));
        assertThat(reloaded.getCertificate().statusBadge()).isEqualTo("MINT_COLLECTOR");
        assertThat(reloaded.getCertificate().summary()).isEqualTo("Tình trạng xuất sắc cấp bảo tàng");
        assertThat(reloaded.getCertificate().findings()).hasSize(2);
    }

    @Test
    @DisplayName("Lưu Auction không có certificate: DB lưu các cột NULL và adapter trả về null certificate")
    void saveAuction_withoutCertificate_persistsNulls() {
        UUID auctionId = UUID.randomUUID();
        UUID sellerId = UUID.randomUUID();
        Instant now = Instant.now();

        Auction auction = new Auction(
                auctionId,
                UUID.randomUUID(),
                UUID.randomUUID(),
                sellerId,
                "Omega Speedmaster",
                "https://cdn.nexus.io/speedmaster.jpg",
                new BigDecimal("120000000.00"),
                new BigDecimal("2000000.00"),
                VisibilityType.PUBLIC,
                new BigDecimal("120000000.00"),
                null,
                0,
                now.plusSeconds(3600),
                now.plusSeconds(86400),
                now.plusSeconds(86400),
                0,
                2,
                AuctionStatus.SCHEDULED,
                null, null, null, null, null, null, null, null, null,
                "RES-OMG-001",
                0,
                now,
                now,
                List.of(),
                null // Không có certificate
        );

        adapter.save(auction);

        Optional<Auction> foundOpt = adapter.findById(auctionId);
        assertThat(foundOpt).isPresent();
        assertThat(foundOpt.get().getCertificate()).isNull();
    }
}
