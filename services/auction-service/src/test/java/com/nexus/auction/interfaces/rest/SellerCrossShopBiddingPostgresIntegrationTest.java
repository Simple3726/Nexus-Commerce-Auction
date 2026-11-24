package com.nexus.auction.interfaces.rest;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.when;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.nexus.auction.application.port.out.HighestBidCache;
import com.nexus.auction.domain.model.AuctionStatus;
import com.nexus.auction.domain.model.BidStatus;
import com.nexus.auction.domain.model.VisibilityType;
import com.nexus.auction.infrastructure.persistence.AbstractPostgresIntegrationTest;
import com.nexus.auction.infrastructure.persistence.entity.AuctionEntity;
import com.nexus.auction.infrastructure.persistence.repository.AuctionDepositJpaRepository;
import com.nexus.auction.infrastructure.persistence.repository.AuctionJpaRepository;
import com.nexus.auction.infrastructure.persistence.repository.BidJpaRepository;
import com.nexus.auction.interfaces.rest.dto.PlaceBidRequest;
import com.sun.net.httpserver.HttpServer;
import java.io.IOException;
import java.io.OutputStream;
import java.math.BigDecimal;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicInteger;
import org.junit.jupiter.api.AfterAll;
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
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;

/**
 * End-to-End Integration Test backed by PostgreSQL 16 Testcontainers and an embedded
 * dual-wallet HTTP server simulating user-service BUYER vs SELLER wallets.
 * Covers synthetic P0 reproduction and authorization/wallet/ownership gates T01-T24.
 */
@SpringBootTest(
        webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT,
        properties = {
                "spring.autoconfigure.exclude=org.springframework.boot.autoconfigure.data.redis.RedisAutoConfiguration,org.springframework.boot.autoconfigure.data.redis.RedisReactiveAutoConfiguration",
                "management.health.redis.enabled=false",
                "nexus.auction.dev-fallback-enabled=false"
        }
)
class SellerCrossShopBiddingPostgresIntegrationTest extends AbstractPostgresIntegrationTest {

    private static final ObjectMapper JSON = new ObjectMapper();
    private static final String INTERNAL_TOKEN = "nexus-internal-secret-token";

    private static HttpServer walletStubServer;
    private static int walletStubPort;
    private static final Map<UUID, WalletAccount> BUYER_WALLETS = new ConcurrentHashMap<>();
    private static final Map<UUID, WalletAccount> SELLER_WALLETS = new ConcurrentHashMap<>();
    private static volatile boolean failWalletLookups = false;
    private static final AtomicInteger HOLD_BUYER_CALLS = new AtomicInteger(0);

    private static final UUID BUYER_USER_ID = UUID.fromString("10000000-0000-4000-8000-000000000101");
    private static final UUID SELLER_A_USER_ID = UUID.fromString("10000000-0000-4000-8000-000000000201");
    private static final UUID SELLER_B_USER_ID = UUID.fromString("10000000-0000-4000-8000-000000000301");
    private static final UUID SELLER_EMPTY_BUYER_WALLET_ID = UUID.fromString("10000000-0000-4000-8000-000000000401");
    private static final UUID ADMIN_USER_ID = UUID.fromString("10000000-0000-4000-8000-000000000901");

    private static final String TOKEN_BUYER = "token-buyer-synthetic";
    private static final String TOKEN_SELLER_A = "token-seller-a-synthetic";
    private static final String TOKEN_SELLER_A_STALE_BUYER = "token-seller-a-stale-buyer";
    private static final String TOKEN_SELLER_B = "token-seller-b-synthetic";
    private static final String TOKEN_SELLER_EMPTY_BUYER = "token-seller-empty-buyer-synthetic";
    private static final String TOKEN_ADMIN = "token-admin-synthetic";

    static final class WalletAccount {
        BigDecimal balance;
        BigDecimal holdBalance;
        String status;

        WalletAccount(BigDecimal balance, BigDecimal holdBalance, String status) {
            this.balance = balance;
            this.holdBalance = holdBalance;
            this.status = status;
        }

        BigDecimal available() {
            return balance.subtract(holdBalance).max(BigDecimal.ZERO);
        }
    }

    private static synchronized void ensureWalletStubStarted() {
        if (walletStubServer != null) {
            return;
        }
        try {
            walletStubServer = HttpServer.create(new InetSocketAddress(0), 0);
            walletStubPort = walletStubServer.getAddress().getPort();
            walletStubServer.createContext("/api/v1/internal/wallets/", exchange -> {
                String token = exchange.getRequestHeaders().getFirst("X-Internal-Token");
                if (!INTERNAL_TOKEN.equals(token)) {
                    writeJson(exchange, 403, "{\"success\":false,\"error\":{\"code\":\"USR_FORBIDDEN\"}}");
                    return;
                }
                if (failWalletLookups) {
                    writeJson(exchange, 503, "{\"success\":false,\"error\":{\"code\":\"SERVICE_UNAVAILABLE\"}}");
                    return;
                }

                String path = exchange.getRequestURI().getPath();
                String query = exchange.getRequestURI().getQuery();
                if ("GET".equalsIgnoreCase(exchange.getRequestMethod()) && path.endsWith("/balance")) {
                    String prefix = "/api/v1/internal/wallets/";
                    String idStr = path.substring(prefix.length(), path.length() - "/balance".length());
                    UUID userId = UUID.fromString(idStr);
                    String requestedType = (query != null && query.contains("type="))
                            ? query.replaceAll(".*type=([^&]+).*", "$1").toUpperCase()
                            : "BUYER";

                    if (!"BUYER".equals(requestedType)) {
                        writeJson(exchange, 400, "{\"success\":false,\"error\":{\"code\":\"EXPECTED_BUYER_WALLET\"}}");
                        return;
                    }

                    WalletAccount acct = BUYER_WALLETS.getOrDefault(
                            userId,
                            new WalletAccount(BigDecimal.ZERO, BigDecimal.ZERO, "ACTIVE")
                    );
                    String body = String.format(
                            "{\"success\":true,\"data\":{\"walletType\":\"BUYER\",\"balance\":%s,\"holdBalance\":%s,\"availableBalance\":%s,\"status\":\"%s\"}}",
                            acct.balance.toPlainString(),
                            acct.holdBalance.toPlainString(),
                            acct.available().toPlainString(),
                            acct.status
                    );
                    writeJson(exchange, 200, body);
                    return;
                }

                if ("POST".equalsIgnoreCase(exchange.getRequestMethod()) && path.endsWith("/escrow")) {
                    byte[] raw = exchange.getRequestBody().readAllBytes();
                    Map<String, Object> req = JSON.readValue(raw, new TypeReference<>() {});
                    UUID userId = UUID.fromString(String.valueOf(req.get("userId")));
                    String op = String.valueOf(req.get("operation"));
                    BigDecimal amount = new BigDecimal(String.valueOf(req.get("amount")));

                    if ("CREDIT_SELLER".equals(op)) {
                        WalletAccount sellerAcct = SELLER_WALLETS.computeIfAbsent(
                                userId, id -> new WalletAccount(BigDecimal.ZERO, BigDecimal.ZERO, "ACTIVE")
                        );
                        sellerAcct.balance = sellerAcct.balance.add(amount);
                        writeJson(exchange, 200, "{\"success\":true,\"data\":{\"transactionId\":\"" + UUID.randomUUID() + "\"}}");
                        return;
                    }

                    WalletAccount buyerAcct = BUYER_WALLETS.computeIfAbsent(
                            userId, id -> new WalletAccount(BigDecimal.ZERO, BigDecimal.ZERO, "ACTIVE")
                    );
                    if ("HOLD_BUYER".equals(op)) {
                        HOLD_BUYER_CALLS.incrementAndGet();
                        if (!"ACTIVE".equalsIgnoreCase(buyerAcct.status) || buyerAcct.available().compareTo(amount) < 0) {
                            writeJson(exchange, 422, "{\"success\":false,\"error\":{\"code\":\"INSUFFICIENT_BALANCE\"}}");
                            return;
                        }
                        buyerAcct.holdBalance = buyerAcct.holdBalance.add(amount);
                        writeJson(exchange, 200, "{\"success\":true,\"data\":{\"transactionId\":\"" + UUID.randomUUID() + "\"}}");
                        return;
                    }
                    if ("RELEASE_HOLD".equals(op)) {
                        buyerAcct.holdBalance = buyerAcct.holdBalance.subtract(amount).max(BigDecimal.ZERO);
                        writeJson(exchange, 200, "{\"success\":true,\"data\":{\"transactionId\":\"" + UUID.randomUUID() + "\"}}");
                        return;
                    }

                    writeJson(exchange, 400, "{\"success\":false,\"error\":{\"code\":\"UNSUPPORTED_OP\"}}");
                    return;
                }

                writeJson(exchange, 404, "{\"success\":false}");
            });
            walletStubServer.start();
        } catch (IOException ex) {
            throw new IllegalStateException("Failed to start embedded wallet stub HTTP server", ex);
        }
    }

    private static void writeJson(com.sun.net.httpserver.HttpExchange exchange, int status, String json) throws IOException {
        byte[] bytes = json.getBytes(StandardCharsets.UTF_8);
        exchange.getResponseHeaders().set("Content-Type", "application/json; charset=utf-8");
        exchange.sendResponseHeaders(status, bytes.length);
        try (OutputStream os = exchange.getResponseBody()) {
            os.write(bytes);
        }
    }

    @DynamicPropertySource
    static void registerDynamicProps(DynamicPropertyRegistry registry) {
        ensureWalletStubStarted();
        registry.add("nexus.services.user.url", () -> "http://localhost:" + walletStubPort);
    }

    @AfterAll
    static void stopWalletStub() {
        if (walletStubServer != null) {
            walletStubServer.stop(0);
            walletStubServer = null;
        }
    }

    @LocalServerPort
    private int port;

    @Autowired
    private TestRestTemplate restTemplate;

    @Autowired
    private AuctionJpaRepository auctionJpaRepository;

    @Autowired
    private BidJpaRepository bidJpaRepository;

    @Autowired
    private AuctionDepositJpaRepository depositJpaRepository;

    @MockBean
    private JwtDecoder jwtDecoder;

    @MockBean
    private HighestBidCache highestBidCache;

    private String url(String path) {
        return "http://localhost:" + port + path;
    }

    @BeforeEach
    void resetState() {
        failWalletLookups = false;
        HOLD_BUYER_CALLS.set(0);
        BUYER_WALLETS.clear();
        SELLER_WALLETS.clear();
        depositJpaRepository.deleteAll();
        bidJpaRepository.deleteAll();
        auctionJpaRepository.deleteAll();

        BUYER_WALLETS.put(BUYER_USER_ID, new WalletAccount(new BigDecimal("25000000"), BigDecimal.ZERO, "ACTIVE"));
        BUYER_WALLETS.put(SELLER_A_USER_ID, new WalletAccount(new BigDecimal("17750000"), BigDecimal.ZERO, "ACTIVE"));
        SELLER_WALLETS.put(SELLER_A_USER_ID, new WalletAccount(BigDecimal.ZERO, BigDecimal.ZERO, "ACTIVE"));
        BUYER_WALLETS.put(SELLER_EMPTY_BUYER_WALLET_ID, new WalletAccount(BigDecimal.ZERO, BigDecimal.ZERO, "ACTIVE"));
        SELLER_WALLETS.put(SELLER_EMPTY_BUYER_WALLET_ID, new WalletAccount(new BigDecimal("50000000"), BigDecimal.ZERO, "ACTIVE"));

        Instant now = Instant.now();
        when(jwtDecoder.decode(TOKEN_BUYER)).thenReturn(jwtFor(TOKEN_BUYER, BUYER_USER_ID, "BUYER", now));
        when(jwtDecoder.decode(TOKEN_SELLER_A)).thenReturn(jwtFor(TOKEN_SELLER_A, SELLER_A_USER_ID, "SELLER", now));
        when(jwtDecoder.decode(TOKEN_SELLER_A_STALE_BUYER)).thenReturn(jwtFor(TOKEN_SELLER_A_STALE_BUYER, SELLER_A_USER_ID, "BUYER", now));
        when(jwtDecoder.decode(TOKEN_SELLER_B)).thenReturn(jwtFor(TOKEN_SELLER_B, SELLER_B_USER_ID, "SELLER", now));
        when(jwtDecoder.decode(TOKEN_SELLER_EMPTY_BUYER)).thenReturn(jwtFor(TOKEN_SELLER_EMPTY_BUYER, SELLER_EMPTY_BUYER_WALLET_ID, "SELLER", now));
        when(jwtDecoder.decode(TOKEN_ADMIN)).thenReturn(jwtFor(TOKEN_ADMIN, ADMIN_USER_ID, "ADMIN", now));
    }

    private Jwt jwtFor(String value, UUID subject, String role, Instant now) {
        return Jwt.withTokenValue(value)
                .header("alg", "RS256")
                .subject(subject.toString())
                .claim("role", role)
                .issuedAt(now)
                .expiresAt(now.plusSeconds(1800))
                .build();
    }

    private AuctionEntity createActiveAuction(UUID sellerId, BigDecimal startPrice, BigDecimal increment, boolean depositRequired) {
        Instant now = Instant.now();
        AuctionEntity entity = new AuctionEntity(
                UUID.randomUUID(),
                UUID.randomUUID(),
                UUID.randomUUID(),
                sellerId,
                "Synthetic Collector Item",
                "https://cdn.nexus.test/item.jpg",
                startPrice,
                increment,
                VisibilityType.PUBLIC,
                startPrice,
                null,
                0,
                now.minus(Duration.ofMinutes(30)),
                now.plus(Duration.ofHours(4)),
                now.plus(Duration.ofHours(4)),
                0,
                2,
                AuctionStatus.ACTIVE,
                null, null, null, null, null, null, null, null, null,
                "RES-" + UUID.randomUUID().toString().substring(0, 8),
                0,
                now,
                now
        );
        entity.setDepositRequired(depositRequired);
        if (depositRequired) {
            entity.setDepositAmount(startPrice.multiply(new BigDecimal("0.10")));
        }
        return auctionJpaRepository.saveAndFlush(entity);
    }

    @Test
    @DisplayName("T01/T02/T05/T10/T11/T13 - Synthetic P0 scenario: ROLE_SELLER bids on other shop ACTIVE auction using BUYER wallet and reads /users/me/bids")
    void t01_t02_t05_t10_t11_t13_sellerCrossShopBidUsesBuyerWalletAndHistoryWorks() {
        AuctionEntity sellerBAuction = createActiveAuction(SELLER_B_USER_ID, new BigDecimal("14000000"), new BigDecimal("500000"), true);

        // T13: Seller A initially has empty bid history -> 200 OK empty
        HttpHeaders sellerHeaders = new HttpHeaders();
        sellerHeaders.setBearerAuth(TOKEN_SELLER_A);
        ResponseEntity<Map> initialHistory = restTemplate.exchange(
                url("/api/v1/users/me/bids?page=0&size=10"),
                HttpMethod.GET,
                new HttpEntity<>(sellerHeaders),
                Map.class
        );
        assertThat(initialHistory.getStatusCode()).isEqualTo(HttpStatus.OK);
        List<?> initialItems = (List<?>) ((Map<?, ?>) initialHistory.getBody().get("data")).get("items");
        assertThat(initialItems).noneMatch(o -> sellerBAuction.getId().toString().equals(((Map<?, ?>) o).get("auction_id")));

        // T02 + T05: Seller A (17,750,000 VND in BUYER wallet, 0 in SELLER wallet) bids 14,910,000 VND
        HttpHeaders bidHeaders = new HttpHeaders();
        bidHeaders.setContentType(MediaType.APPLICATION_JSON);
        bidHeaders.setBearerAuth(TOKEN_SELLER_A);
        bidHeaders.set("Idempotency-Key", "p0-cross-shop-" + UUID.randomUUID());

        ResponseEntity<Map> bidResponse = restTemplate.exchange(
                url("/api/v1/auctions/" + sellerBAuction.getId() + "/bids"),
                HttpMethod.POST,
                new HttpEntity<>(new PlaceBidRequest(new BigDecimal("14910000")), bidHeaders),
                Map.class
        );

        assertThat(bidResponse.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        assertThat(bidResponse.getBody().get("success")).isEqualTo(true);
        Map<?, ?> bidData = (Map<?, ?>) bidResponse.getBody().get("data");
        assertThat(new BigDecimal(String.valueOf(bidData.get("amount")))).isEqualByComparingTo("14910000");

        // Verify HOLD_BUYER targeted BUYER wallet (10% of 14,000,000 = 1,400,000) and left SELLER wallet untouched
        assertThat(HOLD_BUYER_CALLS.get()).isEqualTo(1);
        assertThat(BUYER_WALLETS.get(SELLER_A_USER_ID).holdBalance).isEqualByComparingTo("1400000");
        assertThat(SELLER_WALLETS.get(SELLER_A_USER_ID).balance).isEqualByComparingTo("0");
        assertThat(depositJpaRepository.existsByAuctionIdAndBidderIdAndStatus(
                sellerBAuction.getId(), SELLER_A_USER_ID, com.nexus.auction.domain.model.AuctionDepositStatus.HELD
        )).isTrue();

        // T11: Seller A fetches GET /api/v1/users/me/bids -> 200 OK containing the new bid
        ResponseEntity<Map> sellerHistory = restTemplate.exchange(
                url("/api/v1/users/me/bids?page=0&size=10"),
                HttpMethod.GET,
                new HttpEntity<>(sellerHeaders),
                Map.class
        );
        assertThat(sellerHistory.getStatusCode()).isEqualTo(HttpStatus.OK);
        List<Map<String, Object>> sellerItems = (List<Map<String, Object>>) ((Map<?, ?>) sellerHistory.getBody().get("data")).get("items");
        assertThat(sellerItems).anySatisfy(item -> {
            assertThat(item.get("auction_id")).isEqualTo(sellerBAuction.getId().toString());
            assertThat(item.get("status")).isEqualTo(BidStatus.WINNING.name());
        });

        // T01 + T10: BUYER still bids and fetches history normally
        HttpHeaders buyerHeaders = new HttpHeaders();
        buyerHeaders.setContentType(MediaType.APPLICATION_JSON);
        buyerHeaders.setBearerAuth(TOKEN_BUYER);
        buyerHeaders.set("Idempotency-Key", "buyer-bid-" + UUID.randomUUID());
        ResponseEntity<Map> buyerBid = restTemplate.exchange(
                url("/api/v1/auctions/" + sellerBAuction.getId() + "/bids"),
                HttpMethod.POST,
                new HttpEntity<>(new PlaceBidRequest(new BigDecimal("15500000")), buyerHeaders),
                Map.class
        );
        assertThat(buyerBid.getStatusCode()).isEqualTo(HttpStatus.CREATED);

        ResponseEntity<Map> buyerHistory = restTemplate.exchange(
                url("/api/v1/users/me/bids?page=0&size=10"),
                HttpMethod.GET,
                new HttpEntity<>(buyerHeaders),
                Map.class
        );
        assertThat(buyerHistory.getStatusCode()).isEqualTo(HttpStatus.OK);
        List<Map<String, Object>> buyerItems = (List<Map<String, Object>>) ((Map<?, ?>) buyerHistory.getBody().get("data")).get("items");
        assertThat(buyerItems).anySatisfy(item -> assertThat(item.get("auction_id")).isEqualTo(sellerBAuction.getId().toString()));
    }

    @Test
    @DisplayName("T03/T04 - SELLER bidding on own auction or another product auction under same seller account is rejected with 403 AUC_004")
    void t03_t04_sellerBidsOnOwnOrSameAccountShopAuction_returns403Auc004() {
        AuctionEntity ownAuctionShopView = createActiveAuction(SELLER_A_USER_ID, new BigDecimal("10000000"), new BigDecimal("500000"), true);

        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(MediaType.APPLICATION_JSON);
        headers.setBearerAuth(TOKEN_SELLER_A);
        headers.set("Idempotency-Key", "self-bid-" + UUID.randomUUID());

        ResponseEntity<Map> response = restTemplate.exchange(
                url("/api/v1/auctions/" + ownAuctionShopView.getId() + "/bids"),
                HttpMethod.POST,
                new HttpEntity<>(new PlaceBidRequest(new BigDecimal("10500000")), headers),
                Map.class
        );

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);
        Map<?, ?> err = (Map<?, ?>) response.getBody().get("error");
        assertThat(err.get("code")).isEqualTo("AUC_004");
        assertThat(HOLD_BUYER_CALLS.get()).isZero();
        assertThat(bidJpaRepository.existsByAuctionIdAndBidderId(ownAuctionShopView.getId(), SELLER_A_USER_ID)).isFalse();

        // Client-supplied sellerId/ownerId/bidderId fields in JSON payload must NOT bypass JWT sub ownership guard
        String spoofedPayload = String.format(
                "{\"amount\":10500000,\"sellerId\":\"%s\",\"ownerId\":\"%s\",\"bidderId\":\"%s\"}",
                SELLER_B_USER_ID, SELLER_B_USER_ID, SELLER_B_USER_ID
        );
        headers.set("Idempotency-Key", "self-bid-spoof-" + UUID.randomUUID());
        ResponseEntity<Map> spoofedResponse = restTemplate.exchange(
                url("/api/v1/auctions/" + ownAuctionShopView.getId() + "/bids"),
                HttpMethod.POST,
                new HttpEntity<>(spoofedPayload, headers),
                Map.class
        );
        assertThat(spoofedResponse.getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);
        assertThat(((Map<?, ?>) spoofedResponse.getBody().get("error")).get("code")).isEqualTo("AUC_004");

        // Deposit endpoint (POST /api/v1/auctions/{id}/deposits) enforces the exact same AUC_004 guard on own auction
        HttpHeaders depositHeaders = new HttpHeaders();
        depositHeaders.setBearerAuth(TOKEN_SELLER_A);
        ResponseEntity<Map> selfDeposit = restTemplate.exchange(
                url("/api/v1/auctions/" + ownAuctionShopView.getId() + "/deposits"),
                HttpMethod.POST,
                new HttpEntity<>(depositHeaders),
                Map.class
        );
        assertThat(selfDeposit.getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);
        assertThat(((Map<?, ?>) selfDeposit.getBody().get("error")).get("code")).isEqualTo("AUC_004");

        // Cross-shop deposit on another seller's auction uses BUYER wallet (HOLD_BUYER) cleanly
        AuctionEntity otherShopAuction = createActiveAuction(SELLER_B_USER_ID, new BigDecimal("10000000"), new BigDecimal("500000"), true);
        ResponseEntity<Map> crossDeposit = restTemplate.exchange(
                url("/api/v1/auctions/" + otherShopAuction.getId() + "/deposits"),
                HttpMethod.POST,
                new HttpEntity<>(depositHeaders),
                Map.class
        );
        assertThat(crossDeposit.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        assertThat(HOLD_BUYER_CALLS.get()).isEqualTo(1);
        assertThat(BUYER_WALLETS.get(SELLER_A_USER_ID).holdBalance).isEqualByComparingTo("1000000");
        assertThat(SELLER_WALLETS.get(SELLER_A_USER_ID).balance).isEqualByComparingTo("0");
    }

    @Test
    @DisplayName("T06 - SELLER with 0 VND in BUYER wallet and 50M VND in SELLER wallet is rejected with 422 AUC_031")
    void t06_sellerWithEmptyBuyerWalletAndFundedSellerWallet_rejected422() {
        AuctionEntity auction = createActiveAuction(SELLER_B_USER_ID, new BigDecimal("10000000"), new BigDecimal("500000"), true);

        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(MediaType.APPLICATION_JSON);
        headers.setBearerAuth(TOKEN_SELLER_EMPTY_BUYER);
        headers.set("Idempotency-Key", "empty-buyer-wallet-" + UUID.randomUUID());

        ResponseEntity<Map> response = restTemplate.exchange(
                url("/api/v1/auctions/" + auction.getId() + "/bids"),
                HttpMethod.POST,
                new HttpEntity<>(new PlaceBidRequest(new BigDecimal("10500000")), headers),
                Map.class
        );

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.UNPROCESSABLE_ENTITY);
        Map<?, ?> err = (Map<?, ?>) response.getBody().get("error");
        assertThat(err.get("code")).isEqualTo("AUC_031");
        assertThat(SELLER_WALLETS.get(SELLER_EMPTY_BUYER_WALLET_ID).balance).isEqualByComparingTo("50000000");
        assertThat(HOLD_BUYER_CALLS.get()).isZero();
    }

    @Test
    @DisplayName("T07/T09 - BUYER wallet holds reducing available balance or LOCKED status reject bid with 422 AUC_031")
    void t07_t09_holdsAndLockedWallet_rejected422() {
        AuctionEntity auction = createActiveAuction(SELLER_B_USER_ID, new BigDecimal("14000000"), new BigDecimal("500000"), false);

        // T07: existing hold reduces available balance below 14,910,000
        BUYER_WALLETS.put(SELLER_A_USER_ID, new WalletAccount(new BigDecimal("17750000"), new BigDecimal("5000000"), "ACTIVE"));

        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(MediaType.APPLICATION_JSON);
        headers.setBearerAuth(TOKEN_SELLER_A);
        headers.set("Idempotency-Key", "held-funds-" + UUID.randomUUID());

        ResponseEntity<Map> heldResponse = restTemplate.exchange(
                url("/api/v1/auctions/" + auction.getId() + "/bids"),
                HttpMethod.POST,
                new HttpEntity<>(new PlaceBidRequest(new BigDecimal("14910000")), headers),
                Map.class
        );
        assertThat(heldResponse.getStatusCode()).isEqualTo(HttpStatus.UNPROCESSABLE_ENTITY);
        assertThat(((Map<?, ?>) heldResponse.getBody().get("error")).get("code")).isEqualTo("AUC_031");

        // T09: wallet LOCKED for suspended/ineligible account
        BUYER_WALLETS.put(SELLER_A_USER_ID, new WalletAccount(new BigDecimal("50000000"), BigDecimal.ZERO, "LOCKED"));
        headers.set("Idempotency-Key", "locked-wallet-" + UUID.randomUUID());

        ResponseEntity<Map> lockedResponse = restTemplate.exchange(
                url("/api/v1/auctions/" + auction.getId() + "/bids"),
                HttpMethod.POST,
                new HttpEntity<>(new PlaceBidRequest(new BigDecimal("14910000")), headers),
                Map.class
        );
        assertThat(lockedResponse.getStatusCode()).isEqualTo(HttpStatus.UNPROCESSABLE_ENTITY);
        assertThat(((Map<?, ?>) lockedResponse.getBody().get("error")).get("code")).isEqualTo("AUC_031");
    }

    @Test
    @DisplayName("T08/T12/T24 - Anonymous 401, Admin 403, and spoofed userId parameter isolation on /users/me/bids")
    void t08_t12_t24_securityBoundariesAndPrivacyIsolation() {
        AuctionEntity sellerBAuction = createActiveAuction(SELLER_B_USER_ID, new BigDecimal("10000000"), new BigDecimal("500000"), false);

        // T08: Anonymous
        HttpHeaders anonHeaders = new HttpHeaders();
        anonHeaders.setContentType(MediaType.APPLICATION_JSON);
        anonHeaders.set("Idempotency-Key", "anon-" + UUID.randomUUID());
        ResponseEntity<Map> anonRes = restTemplate.exchange(
                url("/api/v1/auctions/" + sellerBAuction.getId() + "/bids"),
                HttpMethod.POST,
                new HttpEntity<>(new PlaceBidRequest(new BigDecimal("11000000")), anonHeaders),
                Map.class
        );
        assertThat(anonRes.getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED);

        // T24: ADMIN denied on both endpoints
        HttpHeaders adminHeaders = new HttpHeaders();
        adminHeaders.setContentType(MediaType.APPLICATION_JSON);
        adminHeaders.setBearerAuth(TOKEN_ADMIN);
        adminHeaders.set("Idempotency-Key", "admin-" + UUID.randomUUID());
        ResponseEntity<Map> adminBidRes = restTemplate.exchange(
                url("/api/v1/auctions/" + sellerBAuction.getId() + "/bids"),
                HttpMethod.POST,
                new HttpEntity<>(new PlaceBidRequest(new BigDecimal("11000000")), adminHeaders),
                Map.class
        );
        assertThat(adminBidRes.getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);

        ResponseEntity<Map> adminHistoryRes = restTemplate.exchange(
                url("/api/v1/users/me/bids"),
                HttpMethod.GET,
                new HttpEntity<>(adminHeaders),
                Map.class
        );
        assertThat(adminHistoryRes.getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);

        // Buyer places a bid; Seller B attempts to query Buyer's bids via spoofed params -> only Seller B (empty for this auction) returned
        HttpHeaders buyerHeaders = new HttpHeaders();
        buyerHeaders.setContentType(MediaType.APPLICATION_JSON);
        buyerHeaders.setBearerAuth(TOKEN_BUYER);
        buyerHeaders.set("Idempotency-Key", "buyer-privacy-" + UUID.randomUUID());
        assertThat(restTemplate.exchange(
                url("/api/v1/auctions/" + sellerBAuction.getId() + "/bids"),
                HttpMethod.POST,
                new HttpEntity<>(new PlaceBidRequest(new BigDecimal("11000000")), buyerHeaders),
                Map.class
        ).getStatusCode()).isEqualTo(HttpStatus.CREATED);

        HttpHeaders sellerBHeaders = new HttpHeaders();
        sellerBHeaders.setBearerAuth(TOKEN_SELLER_B);
        ResponseEntity<Map> spoofRes = restTemplate.exchange(
                url("/api/v1/users/me/bids?userId=" + BUYER_USER_ID + "&bidderId=" + BUYER_USER_ID),
                HttpMethod.GET,
                new HttpEntity<>(sellerBHeaders),
                Map.class
        );
        assertThat(spoofRes.getStatusCode()).isEqualTo(HttpStatus.OK);
        List<Map<String, Object>> sellerBItems = (List<Map<String, Object>>) ((Map<?, ?>) spoofRes.getBody().get("data")).get("items");
        assertThat(sellerBItems).noneMatch(item -> sellerBAuction.getId().toString().equals(item.get("auction_id")));
    }

    @Test
    @DisplayName("T14/T15/T16/T17/T19/T20 - Role refresh vs stale token, state/increment checks, idempotency, and fail-closed wallet outage")
    void t14_t15_t16_t17_t19_t20_lifecycleAndResilience() {
        AuctionEntity otherAuction = createActiveAuction(SELLER_B_USER_ID, new BigDecimal("10000000"), new BigDecimal("500000"), true);
        AuctionEntity ownAuction = createActiveAuction(SELLER_A_USER_ID, new BigDecimal("10000000"), new BigDecimal("500000"), false);

        // T15: Stale BUYER token cannot bypass own-auction guard (sub == SELLER_A_USER_ID)
        HttpHeaders staleHeaders = new HttpHeaders();
        staleHeaders.setContentType(MediaType.APPLICATION_JSON);
        staleHeaders.setBearerAuth(TOKEN_SELLER_A_STALE_BUYER);
        staleHeaders.set("Idempotency-Key", "stale-self-" + UUID.randomUUID());
        ResponseEntity<Map> staleSelf = restTemplate.exchange(
                url("/api/v1/auctions/" + ownAuction.getId() + "/bids"),
                HttpMethod.POST,
                new HttpEntity<>(new PlaceBidRequest(new BigDecimal("10500000")), staleHeaders),
                Map.class
        );
        assertThat(staleSelf.getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);
        assertThat(((Map<?, ?>) staleSelf.getBody().get("error")).get("code")).isEqualTo("AUC_004");

        // T17: Bid below minimum increment -> 422 AUC_003
        HttpHeaders sellerHeaders = new HttpHeaders();
        sellerHeaders.setContentType(MediaType.APPLICATION_JSON);
        sellerHeaders.setBearerAuth(TOKEN_SELLER_A);
        sellerHeaders.set("Idempotency-Key", "low-bid-" + UUID.randomUUID());
        ResponseEntity<Map> tooLow = restTemplate.exchange(
                url("/api/v1/auctions/" + otherAuction.getId() + "/bids"),
                HttpMethod.POST,
                new HttpEntity<>(new PlaceBidRequest(new BigDecimal("9000000")), sellerHeaders),
                Map.class
        );
        assertThat(tooLow.getStatusCode()).isEqualTo(HttpStatus.UNPROCESSABLE_ENTITY);
        assertThat(((Map<?, ?>) tooLow.getBody().get("error")).get("code")).isEqualTo("AUC_003");

        // T14 + T19: Refreshed SELLER token places bid + duplicate idempotency retry returns same bid_id without second hold
        String idemKey = "idem-replay-" + UUID.randomUUID();
        sellerHeaders.set("Idempotency-Key", idemKey);
        ResponseEntity<Map> first = restTemplate.exchange(
                url("/api/v1/auctions/" + otherAuction.getId() + "/bids"),
                HttpMethod.POST,
                new HttpEntity<>(new PlaceBidRequest(new BigDecimal("11000000")), sellerHeaders),
                Map.class
        );
        assertThat(first.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        String firstBidId = String.valueOf(((Map<?, ?>) first.getBody().get("data")).get("bid_id"));

        ResponseEntity<Map> replay = restTemplate.exchange(
                url("/api/v1/auctions/" + otherAuction.getId() + "/bids"),
                HttpMethod.POST,
                new HttpEntity<>(new PlaceBidRequest(new BigDecimal("11000000")), sellerHeaders),
                Map.class
        );
        assertThat(replay.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        assertThat(String.valueOf(((Map<?, ?>) replay.getBody().get("data")).get("bid_id"))).isEqualTo(firstBidId);
        assertThat(HOLD_BUYER_CALLS.get()).isEqualTo(1);

        // T20: Wallet service outage fails closed (503 AUC_032) and does not save bid
        AuctionEntity outageAuction = createActiveAuction(SELLER_B_USER_ID, new BigDecimal("10000000"), new BigDecimal("500000"), true);
        failWalletLookups = true;
        try {
            sellerHeaders.set("Idempotency-Key", "outage-" + UUID.randomUUID());
            ResponseEntity<Map> outageRes = restTemplate.exchange(
                    url("/api/v1/auctions/" + outageAuction.getId() + "/bids"),
                    HttpMethod.POST,
                    new HttpEntity<>(new PlaceBidRequest(new BigDecimal("10500000")), sellerHeaders),
                    Map.class
            );
            assertThat(outageRes.getStatusCode()).isEqualTo(HttpStatus.SERVICE_UNAVAILABLE);
            assertThat(((Map<?, ?>) outageRes.getBody().get("error")).get("code")).isEqualTo("AUC_032");
            assertThat(bidJpaRepository.existsByAuctionIdAndBidderId(outageAuction.getId(), SELLER_A_USER_ID)).isFalse();
        } finally {
            failWalletLookups = false;
        }

        // T16: Non-ACTIVE auction (CANCELLED) -> 409 AUC_002
        Instant now = Instant.now();
        AuctionEntity cancelled = new AuctionEntity(
                UUID.randomUUID(), UUID.randomUUID(), UUID.randomUUID(), SELLER_B_USER_ID,
                "Cancelled Auction", "https://cdn.nexus.test/c.jpg",
                new BigDecimal("10000000"), new BigDecimal("500000"), VisibilityType.PUBLIC,
                new BigDecimal("10000000"), null, 0,
                now.minus(Duration.ofHours(2)), now.plus(Duration.ofHours(2)), now.plus(Duration.ofHours(2)),
                0, 2, AuctionStatus.CANCELLED, null, null, null, null, null, null, null, null, null,
                "RES-CAN", 0, now, now
        );
        auctionJpaRepository.saveAndFlush(cancelled);
        sellerHeaders.set("Idempotency-Key", "cancelled-" + UUID.randomUUID());
        ResponseEntity<Map> cancelledRes = restTemplate.exchange(
                url("/api/v1/auctions/" + cancelled.getId() + "/bids"),
                HttpMethod.POST,
                new HttpEntity<>(new PlaceBidRequest(new BigDecimal("10500000")), sellerHeaders),
                Map.class
        );
        assertThat(cancelledRes.getStatusCode()).isEqualTo(HttpStatus.CONFLICT);
        assertThat(((Map<?, ?>) cancelledRes.getBody().get("error")).get("code")).isEqualTo("AUC_002");
    }
}
