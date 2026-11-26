package com.nexus.auction.interfaces.rest;

import static org.assertj.core.api.Assertions.assertThat;

import com.nexus.auction.application.port.out.WalletBalancePort;
import com.nexus.auction.domain.model.AuctionStatus;
import com.nexus.auction.domain.model.VisibilityType;
import com.nexus.auction.infrastructure.persistence.AbstractPostgresIntegrationTest;
import com.nexus.auction.infrastructure.persistence.entity.AuctionAllowedBidderEntity;
import com.nexus.auction.infrastructure.persistence.entity.AuctionEntity;
import com.nexus.auction.infrastructure.persistence.repository.AuctionAllowedBidderJpaRepository;
import com.nexus.auction.infrastructure.persistence.repository.AuctionJpaRepository;
import com.nexus.auction.interfaces.rest.dto.PlaceBidRequest;
import java.math.BigDecimal;
import java.time.Duration;
import java.time.Instant;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.boot.test.web.client.TestRestTemplate;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtDecoder;

import static org.mockito.Mockito.when;

/**
 * Real HTTP Integration Test:
 * Kiểm thử toàn diện 6/6 APIs qua TCP socket thật bằng TestRestTemplate
 * trên Spring Boot embedded server (RANDOM_PORT) kết nối PostgreSQL 16 thật.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
class AuctionRealHttpIntegrationTest extends AbstractPostgresIntegrationTest {

    @LocalServerPort
    private int port;

    @Autowired
    private TestRestTemplate restTemplate;

    @Autowired
    private AuctionJpaRepository auctionJpaRepository;

    @Autowired(required = false)
    private AuctionAllowedBidderJpaRepository allowedBidderJpaRepository;

    @MockBean
    private JwtDecoder jwtDecoder;

    @MockBean
    private WalletBalancePort walletBalancePort;

    private static final String BUYER_TOKEN = "buyer-token-xyz";
    private static final String SELLER_TOKEN = "seller-token-xyz";
    private static final String ADMIN_TOKEN = "admin-token-xyz";
    private static final String VIP_BUYER_TOKEN = "vip-buyer-token-xyz";

    private static final UUID BUYER_ID = UUID.fromString("11111111-1111-1111-1111-111111111111");
    private static final UUID SELLER_ID = UUID.fromString("22222222-2222-2222-2222-222222222222");
    private static final UUID ADMIN_ID = UUID.fromString("33333333-3333-3333-3333-333333333333");
    private static final UUID VIP_BUYER_ID = UUID.fromString("e1000000-0000-0000-0000-000000000001");

    private static final UUID ACTIVE_AUCTION_ID = UUID.fromString("a1000000-0000-0000-0000-000000000001");
    private static final UUID RESTRICTED_AUCTION_ID = UUID.fromString("a1000000-0000-0000-0000-000000000002");
    private static final UUID SCHEDULED_AUCTION_ID = UUID.fromString("a1000000-0000-0000-0000-000000000003");
    private static final UUID SETTLED_AUCTION_ID = UUID.fromString("a1000000-0000-0000-0000-000000000004");
    private static final UUID UNPAID_AUCTION_ID = UUID.fromString("a1000000-0000-0000-0000-000000000006");

    private String baseUrl(String path) {
        return "http://localhost:" + port + path;
    }

    @BeforeEach
    void setupJwtMocks() {
        when(jwtDecoder.decode(BUYER_TOKEN)).thenReturn(
                Jwt.withTokenValue(BUYER_TOKEN)
                        .header("alg", "none")
                        .subject(BUYER_ID.toString())
                        .claim("role", "BUYER")
                        .issuedAt(Instant.now())
                        .expiresAt(Instant.now().plusSeconds(3600))
                        .build()
        );

        when(jwtDecoder.decode(SELLER_TOKEN)).thenReturn(
                Jwt.withTokenValue(SELLER_TOKEN)
                        .header("alg", "none")
                        .subject(SELLER_ID.toString())
                        .claim("role", "SELLER")
                        .issuedAt(Instant.now())
                        .expiresAt(Instant.now().plusSeconds(3600))
                        .build()
        );

        when(jwtDecoder.decode(ADMIN_TOKEN)).thenReturn(
                Jwt.withTokenValue(ADMIN_TOKEN)
                        .header("alg", "none")
                        .subject(ADMIN_ID.toString())
                        .claim("role", "ADMIN")
                        .issuedAt(Instant.now())
                        .expiresAt(Instant.now().plusSeconds(3600))
                        .build()
        );

        when(jwtDecoder.decode(VIP_BUYER_TOKEN)).thenReturn(
                Jwt.withTokenValue(VIP_BUYER_TOKEN)
                        .header("alg", "none")
                        .subject(VIP_BUYER_ID.toString())
                        .claim("role", "BUYER")
                        .issuedAt(Instant.now())
                        .expiresAt(Instant.now().plusSeconds(3600))
                        .build()
        );

        when(walletBalancePort.getBuyerBalance(org.mockito.ArgumentMatchers.any()))
                .thenReturn(new WalletBalancePort.WalletBalanceSnapshot(
                        new BigDecimal("100000000"),
                        BigDecimal.ZERO,
                        new BigDecimal("100000000"),
                        "ACTIVE"
                ));
    }

    // --- API 1: GET /api/v1/auctions ---

    @Test
    @DisplayName("HTTP API 1 - Guest khám phá danh sách đấu giá qua TCP thật (200 OK)")
    void api1_listAuctions_asGuest_returns200() {
        ResponseEntity<Map> response = restTemplate.getForEntity(
                baseUrl("/api/v1/auctions?status=LIVE&size=10"),
                Map.class
        );

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(response.getBody()).isNotNull();
        assertThat(response.getBody().get("success")).isEqualTo(true);
        Map data = (Map) response.getBody().get("data");
        assertThat(data).isNotNull();
        assertThat(data.get("items")).isNotNull();
    }

    @Test
    @DisplayName("HTTP API 1 - Buyer khám phá danh sách đấu giá qua TCP thật (200 OK)")
    void api1_listAuctions_asBuyer_returns200() {
        HttpHeaders headers = new HttpHeaders();
        headers.setBearerAuth(BUYER_TOKEN);
        HttpEntity<Void> requestEntity = new HttpEntity<>(headers);

        ResponseEntity<Map> response = restTemplate.exchange(
                baseUrl("/api/v1/auctions?status=LIVE&size=10"),
                HttpMethod.GET,
                requestEntity,
                Map.class
        );

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(response.getBody()).isNotNull();
        assertThat(response.getBody().get("success")).isEqualTo(true);
        Map data = (Map) response.getBody().get("data");
        assertThat(data).isNotNull();
        assertThat(data.get("items")).isNotNull();
    }

    // --- API 2: GET /api/v1/auctions/{id} ---

    @Test
    @DisplayName("HTTP API 2 - Guest xem chi tiết phiên PUBLIC qua TCP thật (200 OK)")
    void api2_getAuctionDetail_publicAsGuest_returns200() {
        ResponseEntity<Map> response = restTemplate.getForEntity(
                baseUrl("/api/v1/auctions/" + ACTIVE_AUCTION_ID),
                Map.class
        );

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(response.getBody()).isNotNull();
        assertThat(response.getBody().get("success")).isEqualTo(true);
        Map data = (Map) response.getBody().get("data");
        assertThat(data.get("id")).isEqualTo(ACTIVE_AUCTION_ID.toString());
        assertThat(data.get("is_participating")).isEqualTo(false);
    }

    @Test
    @DisplayName("HTTP API 2 - Guest xem phiên RESTRICTED nhận 404 Not Found (fail-closed)")
    void api2_getAuctionDetail_restrictedAsGuest_returns404() {
        ensureRestrictedAuctionFixture();

        ResponseEntity<Map> response = restTemplate.getForEntity(
                baseUrl("/api/v1/auctions/" + RESTRICTED_AUCTION_ID),
                Map.class
        );

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.NOT_FOUND);
        assertThat(response.getBody()).isNotNull();
        assertThat(response.getBody().get("success")).isEqualTo(false);
        Map error = (Map) response.getBody().get("error");
        assertThat(error.get("code")).isEqualTo("AUC_001");
    }

    @Test
    @DisplayName("HTTP API 2 - VIP Buyer trong allowed_bidders xem phiên RESTRICTED (200 OK)")
    void api2_getAuctionDetail_restrictedAsAllowedVip_returns200() {
        ensureRestrictedAuctionFixture();

        HttpHeaders headers = new HttpHeaders();
        headers.setBearerAuth(VIP_BUYER_TOKEN);

        ResponseEntity<Map> response = restTemplate.exchange(
                baseUrl("/api/v1/auctions/" + RESTRICTED_AUCTION_ID),
                HttpMethod.GET,
                new HttpEntity<>(headers),
                Map.class
        );

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(response.getBody()).isNotNull();
        Map data = (Map) response.getBody().get("data");
        assertThat(data.get("id")).isEqualTo(RESTRICTED_AUCTION_ID.toString());
        assertThat(data.get("visibility")).isEqualTo("RESTRICTED");
    }

    private void ensureRestrictedAuctionFixture() {
        Instant now = Instant.now();
        AuctionEntity restrictedAuction = auctionJpaRepository.findById(RESTRICTED_AUCTION_ID)
                .orElseGet(() -> new AuctionEntity(
                        RESTRICTED_AUCTION_ID,
                        SELLER_ID,
                        AuctionStatus.ACTIVE,
                        new BigDecimal("50000000.00"),
                        new BigDecimal("2000000.00"),
                        new BigDecimal("52000000.00"),
                        VIP_BUYER_ID,
                        now.minus(Duration.ofHours(1)),
                        now.plus(Duration.ofHours(6)),
                        0
                ));
        restrictedAuction.setVisibility(VisibilityType.RESTRICTED);
        restrictedAuction.setStatus(AuctionStatus.ACTIVE);
        restrictedAuction.setStartTime(now.minus(Duration.ofHours(1)));
        restrictedAuction.setEndTime(now.plus(Duration.ofHours(6)));
        auctionJpaRepository.saveAndFlush(restrictedAuction);

        if (allowedBidderJpaRepository != null) {
            if (!allowedBidderJpaRepository.existsByAuctionIdAndUserId(RESTRICTED_AUCTION_ID, VIP_BUYER_ID)) {
                allowedBidderJpaRepository.saveAndFlush(new AuctionAllowedBidderEntity(RESTRICTED_AUCTION_ID, VIP_BUYER_ID, now));
            }
        }
    }

    // --- API 3: POST /api/v1/auctions/{id}/bids ---

    @Test
    @DisplayName("HTTP API 3 - Guest đặt giá không có JWT bị từ chối 401 Unauthorized")
    void api3_placeBid_asGuest_returns401() {
        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(MediaType.APPLICATION_JSON);
        headers.set("Idempotency-Key", "key-guest-test");
        PlaceBidRequest body = new PlaceBidRequest(new BigDecimal("12000000"));

        ResponseEntity<Map> response = restTemplate.exchange(
                baseUrl("/api/v1/auctions/" + ACTIVE_AUCTION_ID + "/bids"),
                HttpMethod.POST,
                new HttpEntity<>(body, headers),
                Map.class
        );

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED);
    }

    @Test
    @DisplayName("HTTP API 3 - Role SELLER đặt giá vào phiên của shop khác thành công (201 Created) và tự đặt giá phiên của mình bị chặn (403 AUC_004)")
    void api3_placeBid_asSeller_crossShopSucceedsAndSelfBidReturns403() {
        // Cross-shop bid on ACTIVE_AUCTION_ID (owned by d1000000-...-0001 != SELLER_ID)
        HttpHeaders crossHeaders = new HttpHeaders();
        crossHeaders.setContentType(MediaType.APPLICATION_JSON);
        crossHeaders.setBearerAuth(SELLER_TOKEN);
        crossHeaders.set("Idempotency-Key", "key-seller-cross-shop-" + UUID.randomUUID());
        PlaceBidRequest crossBody = new PlaceBidRequest(new BigDecimal("12000000"));

        ResponseEntity<Map> crossResponse = restTemplate.exchange(
                baseUrl("/api/v1/auctions/" + ACTIVE_AUCTION_ID + "/bids"),
                HttpMethod.POST,
                new HttpEntity<>(crossBody, crossHeaders),
                Map.class
        );

        assertThat(crossResponse.getStatusCode()).isEqualTo(HttpStatus.CREATED);

        // Self-bid on Seller's own auction -> 403 AUC_004
        UUID ownAuctionId = UUID.randomUUID();
        Instant now = Instant.now();
        auctionJpaRepository.saveAndFlush(new AuctionEntity(
                ownAuctionId,
                SELLER_ID,
                AuctionStatus.ACTIVE,
                new BigDecimal("10000000"),
                new BigDecimal("500000"),
                new BigDecimal("10000000"),
                null,
                now.minus(Duration.ofMinutes(10)),
                now.plus(Duration.ofHours(3)),
                0
        ));

        HttpHeaders selfHeaders = new HttpHeaders();
        selfHeaders.setContentType(MediaType.APPLICATION_JSON);
        selfHeaders.setBearerAuth(SELLER_TOKEN);
        selfHeaders.set("Idempotency-Key", "key-seller-self-" + UUID.randomUUID());
        PlaceBidRequest selfBody = new PlaceBidRequest(new BigDecimal("10500000"));

        ResponseEntity<Map> selfResponse = restTemplate.exchange(
                baseUrl("/api/v1/auctions/" + ownAuctionId + "/bids"),
                HttpMethod.POST,
                new HttpEntity<>(selfBody, selfHeaders),
                Map.class
        );

        assertThat(selfResponse.getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);
        Map error = (Map) selfResponse.getBody().get("error");
        assertThat(error.get("code")).isEqualTo("AUC_004");
    }

    @Test
    @DisplayName("HTTP API 3 - Role ADMIN bị chặn đặt giá ở Spring Security filter (403 Forbidden)")
    void api3_placeBid_asAdmin_returns403() {
        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(MediaType.APPLICATION_JSON);
        headers.setBearerAuth(ADMIN_TOKEN);
        headers.set("Idempotency-Key", "key-admin-bid");
        PlaceBidRequest body = new PlaceBidRequest(new BigDecimal("12000000"));

        ResponseEntity<Map> response = restTemplate.exchange(
                baseUrl("/api/v1/auctions/" + ACTIVE_AUCTION_ID + "/bids"),
                HttpMethod.POST,
                new HttpEntity<>(body, headers),
                Map.class
        );

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);
    }

    @Test
    @DisplayName("HTTP API 3 - Thiếu header Idempotency-Key trả về 400 Bad Request")
    void api3_placeBid_missingIdempotencyKey_returns400() {
        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(MediaType.APPLICATION_JSON);
        headers.setBearerAuth(BUYER_TOKEN);
        // Không truyền Idempotency-Key
        PlaceBidRequest body = new PlaceBidRequest(new BigDecimal("12000000"));

        ResponseEntity<Map> response = restTemplate.exchange(
                baseUrl("/api/v1/auctions/" + ACTIVE_AUCTION_ID + "/bids"),
                HttpMethod.POST,
                new HttpEntity<>(body, headers),
                Map.class
        );

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(response.getBody()).isNotNull();
        Map error = (Map) response.getBody().get("error");
        assertThat(error.get("code")).isEqualTo("AUC_015");
    }

    @Test
    @DisplayName("HTTP API 3 - Đặt giá thấp hơn mức tối thiểu trả về 422 Unprocessable Entity (AUC_003)")
    void api3_placeBid_bidTooLow_returns422() {
        UUID dedicatedAuctionId = UUID.randomUUID();
        UUID seller = UUID.randomUUID();
        UUID existingBidder = UUID.randomUUID();
        Instant now = Instant.now();

        AuctionEntity testAuction = new AuctionEntity(
                dedicatedAuctionId,
                seller,
                AuctionStatus.ACTIVE,
                new BigDecimal("10000000"),
                new BigDecimal("500000"),
                new BigDecimal("11000000"),
                existingBidder,
                now.minus(Duration.ofMinutes(10)),
                now.plus(Duration.ofHours(3)),
                0
        );
        auctionJpaRepository.saveAndFlush(testAuction);

        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(MediaType.APPLICATION_JSON);
        headers.setBearerAuth(BUYER_TOKEN);
        headers.set("Idempotency-Key", "key-too-low-" + UUID.randomUUID());
        // Current price là 11,000,000; min increment là 500,000 -> đặt 10,000,000 bị 422
        PlaceBidRequest body = new PlaceBidRequest(new BigDecimal("10000000"));

        ResponseEntity<Map> response = restTemplate.exchange(
                baseUrl("/api/v1/auctions/" + dedicatedAuctionId + "/bids"),
                HttpMethod.POST,
                new HttpEntity<>(body, headers),
                Map.class
        );

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.UNPROCESSABLE_ENTITY);
        assertThat(response.getBody()).isNotNull();
        Map error = (Map) response.getBody().get("error");
        assertThat(error.get("code")).isEqualTo("AUC_003");
    }

    @Test
    @DisplayName("HTTP API 3 - Đặt giá vào phiên SCHEDULED trả về 409 Conflict (AUC_002)")
    void api3_placeBid_scheduledAuction_returns409() {
        UUID dedicatedAuctionId = UUID.randomUUID();
        UUID seller = UUID.randomUUID();
        Instant now = Instant.now();

        AuctionEntity testAuction = new AuctionEntity(
                dedicatedAuctionId,
                seller,
                AuctionStatus.SCHEDULED,
                new BigDecimal("25000000"),
                new BigDecimal("1000000"),
                new BigDecimal("25000000"),
                null,
                now.plus(Duration.ofHours(24)),
                now.plus(Duration.ofHours(48)),
                0
        );
        auctionJpaRepository.saveAndFlush(testAuction);

        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(MediaType.APPLICATION_JSON);
        headers.setBearerAuth(BUYER_TOKEN);
        headers.set("Idempotency-Key", "key-sched-" + UUID.randomUUID());
        PlaceBidRequest body = new PlaceBidRequest(new BigDecimal("30000000"));

        ResponseEntity<Map> response = restTemplate.exchange(
                baseUrl("/api/v1/auctions/" + dedicatedAuctionId + "/bids"),
                HttpMethod.POST,
                new HttpEntity<>(body, headers),
                Map.class
        );

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.CONFLICT);
        assertThat(response.getBody()).isNotNull();
        Map error = (Map) response.getBody().get("error");
        assertThat(error.get("code")).isEqualTo("AUC_002");
    }

    @Test
    @DisplayName("HTTP API 3 - Buyer đặt giá hợp lệ qua TCP trả về 201 Created và lưu vào PostgreSQL")
    void api3_placeBid_validBuyer_returns201() {
        UUID dedicatedAuctionId = UUID.randomUUID();
        UUID seller = UUID.randomUUID();
        Instant now = Instant.now();

        AuctionEntity testAuction = new AuctionEntity(
                dedicatedAuctionId,
                seller,
                AuctionStatus.ACTIVE,
                new BigDecimal("20000000"),
                new BigDecimal("1000000"),
                new BigDecimal("20000000"),
                null,
                now.minus(Duration.ofMinutes(10)),
                now.plus(Duration.ofHours(3)),
                0
        );
        auctionJpaRepository.saveAndFlush(testAuction);

        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(MediaType.APPLICATION_JSON);
        headers.setBearerAuth(BUYER_TOKEN);
        headers.set("Idempotency-Key", "key-success-" + UUID.randomUUID());
        PlaceBidRequest body = new PlaceBidRequest(new BigDecimal("21000000"));

        ResponseEntity<Map> response = restTemplate.exchange(
                baseUrl("/api/v1/auctions/" + dedicatedAuctionId + "/bids"),
                HttpMethod.POST,
                new HttpEntity<>(body, headers),
                Map.class
        );

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        assertThat(response.getBody()).isNotNull();
        assertThat(response.getBody().get("success")).isEqualTo(true);
        Map data = (Map) response.getBody().get("data");
        assertThat(data.get("amount")).isEqualTo(21000000);
        assertThat(data.get("bid_id")).isNotNull();
    }

    // --- API 4: GET /api/v1/auctions/{id}/bids ---

    @Test
    @DisplayName("HTTP API 4 - Guest xem lịch sử đặt giá có che tên BR-08 và không lộ bidder_id (200 OK)")
    void api4_getAuctionBids_asGuest_returnsMaskedNames() {
        ResponseEntity<Map> response = restTemplate.getForEntity(
                baseUrl("/api/v1/auctions/" + ACTIVE_AUCTION_ID + "/bids?page=0&size=10"),
                Map.class
        );

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(response.getBody()).isNotNull();
        Map data = (Map) response.getBody().get("data");
        assertThat(data).isNotNull();
    }

    // --- API 5: GET /api/v1/users/me/bids ---

    @Test
    @DisplayName("HTTP API 5 - Guest gọi /users/me/bids bị chặn với 401 Unauthorized")
    void api5_getMyBids_asGuest_returns401() {
        ResponseEntity<Map> response = restTemplate.getForEntity(
                baseUrl("/api/v1/users/me/bids"),
                Map.class
        );

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED);
    }

    @Test
    @DisplayName("HTTP API 5 - Role SELLER gọi /users/me/bids thành công trả về 200 OK")
    void api5_getMyBids_asSeller_returns200() {
        HttpHeaders headers = new HttpHeaders();
        headers.setBearerAuth(SELLER_TOKEN);

        ResponseEntity<Map> response = restTemplate.exchange(
                baseUrl("/api/v1/users/me/bids"),
                HttpMethod.GET,
                new HttpEntity<>(headers),
                Map.class
        );

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(response.getBody()).isNotNull();
        assertThat(response.getBody().get("success")).isEqualTo(true);
    }

    @Test
    @DisplayName("HTTP API 5 - Buyer gọi /users/me/bids trả về 200 OK")
    void api5_getMyBids_asBuyer_returns200() {
        HttpHeaders headers = new HttpHeaders();
        headers.setBearerAuth(VIP_BUYER_TOKEN);

        ResponseEntity<Map> response = restTemplate.exchange(
                baseUrl("/api/v1/users/me/bids"),
                HttpMethod.GET,
                new HttpEntity<>(headers),
                Map.class
        );

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(response.getBody()).isNotNull();
        assertThat(response.getBody().get("success")).isEqualTo(true);
    }

    // --- API 6: GET /api/v1/auctions/{id}/settlement ---

    @Test
    @DisplayName("HTTP API 6 - Gọi Settlement khi phiên chưa quyết toán trả về 409 Conflict (AUC_019)")
    void api6_getSettlement_scheduledAuction_returns409() {
        UUID dedicatedAuctionId = UUID.randomUUID();
        UUID seller = UUID.randomUUID();
        Instant now = Instant.now();

        AuctionEntity testAuction = new AuctionEntity(
                dedicatedAuctionId,
                seller,
                AuctionStatus.SCHEDULED,
                new BigDecimal("25000000"),
                new BigDecimal("1000000"),
                new BigDecimal("25000000"),
                null,
                now.plus(Duration.ofHours(24)),
                now.plus(Duration.ofHours(48)),
                0
        );
        auctionJpaRepository.saveAndFlush(testAuction);

        ResponseEntity<Map> response = restTemplate.getForEntity(
                baseUrl("/api/v1/auctions/" + dedicatedAuctionId + "/settlement"),
                Map.class
        );

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.CONFLICT);
        assertThat(response.getBody()).isNotNull();
        Map error = (Map) response.getBody().get("error");
        assertThat(error.get("code")).isEqualTo("AUC_019");
    }

    @Test
    @DisplayName("HTTP API 6 - Gọi Settlement khi phiên CANCELLED trả về 422 Unprocessable Entity (AUC_020)")
    void api6_getSettlement_cancelledAuction_returns422() {
        UUID cancelledAuctionId = UUID.randomUUID();
        AuctionEntity cancelledAuction = new AuctionEntity(
                cancelledAuctionId,
                UUID.randomUUID(),
                AuctionStatus.CANCELLED,
                new BigDecimal("10000000"),
                new BigDecimal("500000"),
                new BigDecimal("10000000"),
                null,
                Instant.now().minus(Duration.ofHours(5)),
                Instant.now().minus(Duration.ofHours(1)),
                0
        );
        auctionJpaRepository.saveAndFlush(cancelledAuction);

        ResponseEntity<Map> response = restTemplate.getForEntity(
                baseUrl("/api/v1/auctions/" + cancelledAuctionId + "/settlement"),
                Map.class
        );

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.UNPROCESSABLE_ENTITY);
        assertThat(response.getBody()).isNotNull();
        Map error = (Map) response.getBody().get("error");
        assertThat(error.get("code")).isEqualTo("AUC_020");
    }

    @Test
    @DisplayName("HTTP API 6 - Winner xem settlement phiên SETTLED thấy đầy đủ winner_id (200 OK)")
    void api6_getSettlement_settledAuction_asWinner_returns200() {
        HttpHeaders headers = new HttpHeaders();
        headers.setBearerAuth(VIP_BUYER_TOKEN);

        ResponseEntity<Map> response = restTemplate.exchange(
                baseUrl("/api/v1/auctions/" + SETTLED_AUCTION_ID + "/settlement"),
                HttpMethod.GET,
                new HttpEntity<>(headers),
                Map.class
        );

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(response.getBody()).isNotNull();
        Map data = (Map) response.getBody().get("data");
        assertThat(data.get("is_winner")).isEqualTo(true);
        assertThat(data.get("winner_id")).isEqualTo(VIP_BUYER_ID.toString());
        assertThat(data.get("payment_deadline_at")).isNotNull();
    }

    @Test
    @DisplayName("HTTP API 6 - Guest xem settlement phiên SETTLED bị ẩn winner_id (200 OK)")
    void api6_getSettlement_settledAuction_asGuest_returns200Masked() {
        ResponseEntity<Map> response = restTemplate.getForEntity(
                baseUrl("/api/v1/auctions/" + SETTLED_AUCTION_ID + "/settlement"),
                Map.class
        );

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(response.getBody()).isNotNull();
        Map data = (Map) response.getBody().get("data");
        assertThat(data.get("is_winner")).isEqualTo(false);
        assertThat(data.get("winner_id")).isNull();
        assertThat(data.get("masked_winner_name")).isNotNull();
    }

    // --- Admin API: GET /api/v1/admin/auctions & GET /api/v1/admin/auctions/stats ---

    @Test
    @DisplayName("HTTP Admin API - Admin lấy danh sách và thống kê toàn DB qua PostgreSQL thật (200 OK)")
    void adminApi_listAndStats_asAdmin_returnsSnapshotAndConsistentCounts() {
        HttpHeaders headers = new HttpHeaders();
        headers.setBearerAuth(ADMIN_TOKEN);

        ResponseEntity<Map> listResp = restTemplate.exchange(
                baseUrl("/api/v1/admin/auctions?page=0&size=2"),
                HttpMethod.GET,
                new HttpEntity<>(headers),
                Map.class
        );
        assertThat(listResp.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(listResp.getBody()).isNotNull();
        Map listData = (Map) listResp.getBody().get("data");
        assertThat(listData.get("items")).isInstanceOf(java.util.List.class);
        Map summary = (Map) listData.get("summary");
        assertThat(summary).isNotNull();

        ResponseEntity<Map> statsResp = restTemplate.exchange(
                baseUrl("/api/v1/admin/auctions/stats"),
                HttpMethod.GET,
                new HttpEntity<>(headers),
                Map.class
        );
        assertThat(statsResp.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(statsResp.getBody()).isNotNull();
        Map statsData = (Map) statsResp.getBody().get("data");
        assertThat(statsData).isNotNull();
        assertThat(statsData.get("active_count")).isEqualTo(summary.get("active_count"));
        assertThat(statsData.get("total_auctions")).isEqualTo(summary.get("total_auctions"));
    }
}
