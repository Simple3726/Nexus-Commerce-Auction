package com.nexus.catalog.interfaces.rest;

import static org.assertj.core.api.Assertions.assertThat;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.nexus.catalog.domain.model.CategoryScope;
import com.nexus.catalog.domain.model.ProductCondition;
import com.nexus.catalog.domain.model.ProductDomainType;
import com.nexus.catalog.domain.model.ProductStatus;
import com.nexus.catalog.domain.model.StoreCategoryGlobalMappingStatus;
import com.nexus.catalog.infrastructure.persistence.CategoryJpaEntity;
import com.nexus.catalog.infrastructure.persistence.CategoryJpaRepository;
import com.nexus.catalog.infrastructure.persistence.CategoryMappingRequestJpaEntity;
import com.nexus.catalog.infrastructure.persistence.CategoryMappingRequestJpaRepository;
import com.nexus.catalog.infrastructure.persistence.ProductCategoryMembershipId;
import com.nexus.catalog.infrastructure.persistence.ProductCategoryMembershipJpaEntity;
import com.nexus.catalog.infrastructure.persistence.ProductCategoryMembershipJpaRepository;
import com.nexus.catalog.infrastructure.persistence.ProductJpaEntity;
import com.nexus.catalog.infrastructure.persistence.ProductJpaRepository;
import com.nexus.catalog.infrastructure.persistence.StoreCategoryGlobalMappingJpaEntity;
import com.nexus.catalog.infrastructure.persistence.StoreCategoryGlobalMappingJpaRepository;
import com.nimbusds.jose.JOSEObjectType;
import com.nimbusds.jose.JWSAlgorithm;
import com.nimbusds.jose.JWSHeader;
import com.nimbusds.jose.crypto.RSASSASigner;
import com.nimbusds.jose.jwk.JWKSet;
import com.nimbusds.jose.jwk.RSAKey;
import com.nimbusds.jwt.JWTClaimsSet;
import com.nimbusds.jwt.SignedJWT;
import com.sun.net.httpserver.HttpServer;
import java.math.BigDecimal;
import java.net.InetSocketAddress;
import java.net.http.HttpClient;
import java.nio.charset.StandardCharsets;
import java.security.KeyPair;
import java.security.KeyPairGenerator;
import java.security.interfaces.RSAPrivateKey;
import java.security.interfaces.RSAPublicKey;
import java.time.Instant;
import java.util.Date;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.client.TestRestTemplate;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.transaction.support.TransactionTemplate;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@ActiveProfiles("test")
@Testcontainers(disabledWithoutDocker = true)
class ConciergeRealHttpE2EIntegrationTest {

    private static final UUID V18_JOBS_ROOT_ID = UUID.fromString("a0000000-0000-4000-8000-000000000001");
    private static final UUID V18_REAL_ESTATE_ROOT_ID = UUID.fromString("a0000000-0000-4000-8000-000000000002");
    private static final UUID V18_PRIVATE_SALES_ROOT_ID = UUID.fromString("a0000000-0000-4000-8000-000000000003");

    private static final RSAKey TEST_SIGNING_KEY;
    private static final HttpServer JWKS_SERVER;
    private static final String JWKS_URI;

    static {
        if (System.getProperty("api.version") == null && System.getenv("DOCKER_API_VERSION") == null) {
            System.setProperty("api.version", "1.44");
        }
        try {
            KeyPairGenerator gen = KeyPairGenerator.getInstance("RSA");
            gen.initialize(2048);
            KeyPair kp = gen.generateKeyPair();
            TEST_SIGNING_KEY = new RSAKey.Builder((RSAPublicKey) kp.getPublic())
                    .privateKey((RSAPrivateKey) kp.getPrivate())
                    .keyID("concierge-test-key")
                    .build();
            byte[] jwksJson = new JWKSet(TEST_SIGNING_KEY.toPublicJWK()).toString().getBytes(StandardCharsets.UTF_8);
            JWKS_SERVER = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
            JWKS_SERVER.createContext("/.well-known/jwks.json", exchange -> {
                exchange.getResponseHeaders().add("Content-Type", "application/json");
                exchange.sendResponseHeaders(200, jwksJson.length);
                exchange.getResponseBody().write(jwksJson);
                exchange.close();
            });
            JWKS_SERVER.start();
            JWKS_URI = "http://127.0.0.1:" + JWKS_SERVER.getAddress().getPort() + "/.well-known/jwks.json";
        } catch (Exception ex) {
            throw new IllegalStateException("Failed to initialize test RS256 JWKS server", ex);
        }
    }

    @Container
    static final PostgreSQLContainer<?> POSTGRES = new PostgreSQLContainer<>("postgres:16-alpine")
            .withInitScript("db/init/catalog_search_extensions.sql");

    @DynamicPropertySource
    static void configureProperties(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url", POSTGRES::getJdbcUrl);
        registry.add("spring.datasource.username", POSTGRES::getUsername);
        registry.add("spring.datasource.password", POSTGRES::getPassword);
        registry.add("spring.flyway.create-schemas", () -> "true");
        registry.add("spring.flyway.default-schema", () -> "catalog_svc");
        registry.add("spring.flyway.schemas", () -> "catalog_svc");
        registry.add("spring.jpa.properties.hibernate.default_schema", () -> "catalog_svc");
        registry.add("spring.security.oauth2.resourceserver.jwt.jwk-set-uri", () -> JWKS_URI);
        registry.add("nexus.outbox.relay-enabled", () -> "false");
    }

    @AfterAll
    static void stopJwks() {
        JWKS_SERVER.stop(0);
    }

    @LocalServerPort
    private int port;

    @Autowired
    private TestRestTemplate restTemplate;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @Autowired
    private TransactionTemplate transactionTemplate;

    @Autowired
    private ProductJpaRepository productRepository;

    @Autowired
    private CategoryJpaRepository categoryRepository;

    @Autowired
    private CategoryMappingRequestJpaRepository mappingRequestRepository;

    @Autowired
    private StoreCategoryGlobalMappingJpaRepository mappingRepository;

    @Autowired
    private ProductCategoryMembershipJpaRepository membershipRepository;

    @BeforeEach
    void configureHttpClient() {
        restTemplate.getRestTemplate().setRequestFactory(new JdkClientHttpRequestFactory(HttpClient.newHttpClient()));
    }

    @Test
    @DisplayName("CON-01..CON-06 & Concurrency E2E over Real HTTP + Real RS256 JWKS + PostgreSQL 16")
    void conciergeEndToEndAndConcurrency() throws Exception {
        UUID seller1 = UUID.randomUUID();
        UUID seller2 = UUID.randomUUID();
        UUID buyerA = UUID.randomUUID();
        UUID buyerB = UUID.randomUUID();
        UUID admin = UUID.randomUUID();

        String seller1Jwt = signJwt(seller1, "SELLER");
        String seller2Jwt = signJwt(seller2, "SELLER");
        String buyerAJwt = signJwt(buyerA, "BUYER");
        String buyerBJwt = signJwt(buyerB, "BUYER");
        String adminJwt = signJwt(admin, "ADMIN");

        ProductJpaEntity privateSalesProduct = createApprovedProduct(seller1, V18_PRIVATE_SALES_ROOT_ID, "Diamond Watch");
        ProductJpaEntity realEstateProduct = createApprovedProduct(seller1, V18_REAL_ESTATE_ROOT_ID, "Penthouse Villa");
        ProductJpaEntity jobsProduct = createApprovedProduct(seller1, V18_JOBS_ROOT_ID, "Principal Engineer");
        ProductJpaEntity stdProduct = createStandardProduct(seller1);

        // Anonymous rejected (401)
        assertThat(exchange("/api/v1/products/" + privateSalesProduct.getId() + "/concierge-requests",
                HttpMethod.POST, null, Map.of()).getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED);

        // CON-02: PRIVATE_SALES without NDA -> 400 CAT_CONCIERGE_NDA_REQUIRED
        ResponseEntity<String> con02 = exchange(
                "/api/v1/products/" + privateSalesProduct.getId() + "/concierge-requests",
                HttpMethod.POST,
                buyerAJwt,
                Map.of(
                        "fullName", "Buyer A",
                        "phone", "+84987654321",
                        "contactMethod", "WHATSAPP_SIGNAL",
                        "budgetRange", "100K_500K_USD",
                        "ndaAccepted", false));
        assertThat(con02.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(objectMapper.readTree(con02.getBody()).at("/error/code").asText())
                .isEqualTo("CAT_CONCIERGE_NDA_REQUIRED");

        // CON-01: Valid PRIVATE_SALES with ndaAccepted=true & independent budgetRange / consultationTopic
        ResponseEntity<String> con01 = exchange(
                "/api/v1/products/" + privateSalesProduct.getId() + "/concierge-requests",
                HttpMethod.POST,
                buyerAJwt,
                Map.of(
                        "fullName", "Buyer A",
                        "phone", "+84987654321",
                        "email", "",
                        "contactMethod", "WHATSAPP_SIGNAL",
                        "consultationTopic", "BESPOKE_ACQUISITION",
                        "budgetRange", "100K_500K_USD",
                        "preferredDate", "2026-12-01",
                        "preferredWindow", "Afternoon",
                        "ndaAccepted", true,
                        "notes", "Vault inspection"));
        assertThat(con01.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        JsonNode con01Data = objectMapper.readTree(con01.getBody()).at("/data");
        UUID reqPsId = UUID.fromString(con01Data.get("id").asText());
        assertThat(con01Data.get("inquiryCode").asText()).matches("^PRV-INQ-[A-Z2-9]{10}$");
        assertThat(con01Data.get("status").asText()).isEqualTo("NEW");
        assertThat(con01Data.get("budgetRange").asText()).isEqualTo("100K_500K_USD");
        assertThat(con01Data.get("consultationTopic").asText()).isEqualTo("BESPOKE_ACQUISITION");
        assertThat(con01Data.get("contactEmail").isNull()).isTrue();

        Map<String, Object> dbRow = jdbcTemplate.queryForMap(
                "SELECT consultation_topic, budget_range, status FROM catalog_svc.private_concierge_requests WHERE id = ?",
                reqPsId);
        assertThat(dbRow.get("consultation_topic")).isEqualTo("BESPOKE_ACQUISITION");
        assertThat(dbRow.get("budget_range")).isEqualTo("100K_500K_USD");
        assertThat(dbRow.get("status")).isEqualTo("NEW");

        // CON-03: REAL_ESTATE allowed with ndaAccepted=false -> NEW + default PROPERTY_CONSULTATION
        ResponseEntity<String> con03 = exchange(
                "/api/v1/products/" + realEstateProduct.getId() + "/concierge-requests",
                HttpMethod.POST,
                buyerAJwt,
                Map.of(
                        "contactName", "Buyer A",
                        "contactPhone", "0901234567",
                        "preferredContactMethod", "PHONE",
                        "budgetRange", "20B_50B_VND",
                        "ndaAccepted", false));
        assertThat(con03.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        JsonNode con03Data = objectMapper.readTree(con03.getBody()).at("/data");
        UUID reqReId = UUID.fromString(con03Data.get("id").asText());
        assertThat(con03Data.get("consultationTopic").asText()).isEqualTo("PROPERTY_CONSULTATION");
        assertThat(con03Data.get("inquiryCode").asText()).isNotEqualTo(con01Data.get("inquiryCode").asText());

        // Self-inquiry blocked -> 400 CAT_CONCIERGE_SELF_INQUIRY_FORBIDDEN
        ResponseEntity<String> selfInq = exchange(
                "/api/v1/products/" + realEstateProduct.getId() + "/concierge-requests",
                HttpMethod.POST,
                seller1Jwt,
                Map.of("contactName", "Seller", "contactPhone", "0901234567", "preferredContactMethod", "PHONE"));
        assertThat(selfInq.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(objectMapper.readTree(selfInq.getBody()).at("/error/code").asText())
                .isEqualTo("CAT_CONCIERGE_SELF_INQUIRY_FORBIDDEN");

        // CON-04: JOBS & STANDARD rejected -> 400 CAT_PRODUCT_NOT_ELIGIBLE_FOR_CONCIERGE
        for (UUID invalidProdId : List.of(jobsProduct.getId(), stdProduct.getId())) {
            ResponseEntity<String> invalid = exchange(
                    "/api/v1/products/" + invalidProdId + "/concierge-requests",
                    HttpMethod.POST,
                    buyerAJwt,
                    Map.of("contactName", "A", "contactPhone", "0901234567", "preferredContactMethod", "PHONE"));
            assertThat(invalid.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
            assertThat(objectMapper.readTree(invalid.getBody()).at("/error/code").asText())
                    .isEqualTo("CAT_PRODUCT_NOT_ELIGIBLE_FOR_CONCIERGE");
        }

        // CON-05: Transitions NEW -> CONTACTED -> SCHEDULED (canonicalized CONSULTATION_SCHEDULED in DB!) -> CLOSED
        assertThat(exchange("/api/v1/seller/concierge-requests/" + reqPsId + "/status", HttpMethod.PATCH,
                seller1Jwt, Map.of("status", "CONTACTED")).getStatusCode()).isEqualTo(HttpStatus.OK);

        ResponseEntity<String> scheduledResp = exchange(
                "/api/v1/seller/concierge-requests/" + reqPsId + "/status", HttpMethod.PATCH,
                seller1Jwt, Map.of("status", "SCHEDULED"));
        assertThat(scheduledResp.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(objectMapper.readTree(scheduledResp.getBody()).at("/data/status").asText())
                .isEqualTo("CONSULTATION_SCHEDULED");
        assertThat(jdbcTemplate.queryForObject(
                "SELECT status FROM catalog_svc.private_concierge_requests WHERE id = ?", String.class, reqPsId))
                .isEqualTo("CONSULTATION_SCHEDULED");

        // Filter API 08 & API 11 using ?status=SCHEDULED works seamlessly
        ResponseEntity<String> filteredList = exchange(
                "/api/v1/concierge-requests/me?status=SCHEDULED&page=0&limit=10",
                HttpMethod.GET, buyerAJwt, null);
        assertThat(filteredList.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(objectMapper.readTree(filteredList.getBody()).at("/data/items").size()).isEqualTo(1);

        // Close reqPsId -> Requester cancel afterward returns 409 CAT_CONCIERGE_INVALID_STATE_TRANSITION
        assertThat(exchange("/api/v1/seller/concierge-requests/" + reqPsId + "/status", HttpMethod.PATCH,
                seller1Jwt, Map.of("status", "CLOSED")).getStatusCode()).isEqualTo(HttpStatus.OK);
        ResponseEntity<String> cancelClosed = exchange(
                "/api/v1/concierge-requests/" + reqPsId + "/cancel", HttpMethod.PATCH, buyerAJwt, null);
        assertThat(cancelClosed.getStatusCode()).isEqualTo(HttpStatus.CONFLICT);
        assertThat(objectMapper.readTree(cancelClosed.getBody()).at("/error/code").asText())
                .isEqualTo("CAT_CONCIERGE_INVALID_STATE_TRANSITION");

        // CON-06: ACLs: Buyer B blocked, Seller 2 blocked, Seller 1 & Admin permitted
        assertThat(exchange("/api/v1/concierge-requests/" + reqPsId, HttpMethod.GET, buyerBJwt, null).getStatusCode())
                .isEqualTo(HttpStatus.FORBIDDEN);
        assertThat(exchange("/api/v1/concierge-requests/" + reqPsId, HttpMethod.GET, seller2Jwt, null).getStatusCode())
                .isEqualTo(HttpStatus.FORBIDDEN);
        assertThat(exchange("/api/v1/seller/products/" + privateSalesProduct.getId() + "/concierge-requests",
                HttpMethod.GET, seller2Jwt, null).getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);
        assertThat(exchange("/api/v1/seller/products/" + privateSalesProduct.getId() + "/concierge-requests",
                HttpMethod.GET, buyerAJwt, null).getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);
        assertThat(exchange("/api/v1/concierge-requests/" + reqPsId, HttpMethod.GET, adminJwt, null).getStatusCode())
                .isEqualTo(HttpStatus.OK);

        // Concierge Concurrency: Cancel (Buyer A) vs Close (Seller 1) on reqReId -> 1 x 200 OK, 1 x 409 Conflict
        List<ResponseEntity<String>> race = runHttpConcurrently(
                () -> exchange("/api/v1/concierge-requests/" + reqReId + "/cancel", HttpMethod.PATCH, buyerAJwt, null),
                () -> exchange("/api/v1/seller/concierge-requests/" + reqReId + "/status", HttpMethod.PATCH,
                        seller1Jwt, Map.of("status", "CLOSED"))
        );
        assertThat(race.stream().filter(r -> r.getStatusCode() == HttpStatus.OK).count()).isEqualTo(1);
        assertThat(race.stream().filter(r -> r.getStatusCode() == HttpStatus.CONFLICT).count()).isEqualTo(1);
    }

    private ResponseEntity<String> exchange(String path, HttpMethod method, String jwt, Object body) {
        HttpHeaders headers = new HttpHeaders();
        if (jwt != null) {
            headers.setBearerAuth(jwt);
        }
        if (body != null) {
            headers.setContentType(MediaType.APPLICATION_JSON);
        }
        return restTemplate.exchange(
                "http://127.0.0.1:" + port + path,
                method,
                new HttpEntity<>(body, headers),
                String.class
        );
    }

    private ProductJpaEntity createApprovedProduct(UUID sellerId, UUID globalRootId, String namePrefix) {
        return transactionTemplate.execute(tx -> {
            CategoryJpaEntity storeCat = new CategoryJpaEntity();
            storeCat.setName("Store-" + UUID.randomUUID());
            storeCat.setLevel(1);
            storeCat.setScope(CategoryScope.STORE);
            storeCat.setSellerId(sellerId);
            storeCat.setStatus("ACTIVE");
            storeCat.setDomainType(ProductDomainType.STANDARD);
            CategoryJpaEntity savedStore = categoryRepository.saveAndFlush(storeCat);

            UUID requestId = UUID.randomUUID();
            Instant reqAt = Instant.now();
            Instant revAt = reqAt.plusSeconds(1);
            UUID adminId = UUID.randomUUID();
            mappingRequestRepository.saveAndFlush(CategoryMappingRequestJpaEntity.builder()
                    .id(requestId)
                    .storeCategoryId(savedStore.getId())
                    .globalCategoryId(globalRootId)
                    .status(StoreCategoryGlobalMappingStatus.APPROVED)
                    .requestedBy(sellerId)
                    .requestedAt(reqAt)
                    .reviewedBy(adminId)
                    .reviewedAt(revAt)
                    .reviewReason("Approved R5 concierge")
                    .build());

            StoreCategoryGlobalMappingJpaEntity mapping = new StoreCategoryGlobalMappingJpaEntity();
            mapping.setStoreCategoryId(savedStore.getId());
            mapping.setCurrentRequestId(requestId);
            mapping.setGlobalCategoryId(globalRootId);
            mapping.setStatus(StoreCategoryGlobalMappingStatus.APPROVED);
            mapping.setRequestedBy(sellerId);
            mapping.setRequestedAt(reqAt);
            mapping.setReviewedBy(adminId);
            mapping.setReviewedAt(revAt);
            mapping.setReviewReason("Approved R5 concierge");
            mappingRepository.saveAndFlush(mapping);

            ProductJpaEntity product = productRepository.saveAndFlush(ProductJpaEntity.builder()
                    .categoryId(savedStore.getId())
                    .sellerId(sellerId)
                    .name(namePrefix + " " + UUID.randomUUID())
                    .description("Concierge product")
                    .condition(ProductCondition.NEW)
                    .displayPrice(new BigDecimal("50000.00"))
                    .currency("VND")
                    .status(ProductStatus.ACTIVE)
                    .build());
            membershipRepository.saveAndFlush(ProductCategoryMembershipJpaEntity.builder()
                    .id(new ProductCategoryMembershipId(product.getId(), savedStore.getId()))
                    .build());
            return product;
        });
    }

    private ProductJpaEntity createStandardProduct(UUID sellerId) {
        CategoryJpaEntity stdGlobal = new CategoryJpaEntity();
        stdGlobal.setName("GlobalStd-" + UUID.randomUUID());
        stdGlobal.setLevel(1);
        stdGlobal.setScope(CategoryScope.GLOBAL);
        stdGlobal.setStatus("ACTIVE");
        stdGlobal.setDomainType(ProductDomainType.STANDARD);
        return createApprovedProduct(sellerId, categoryRepository.saveAndFlush(stdGlobal).getId(), "Standard");
    }

    private List<ResponseEntity<String>> runHttpConcurrently(
            Callable<ResponseEntity<String>> task1,
            Callable<ResponseEntity<String>> task2
    ) throws Exception {
        ExecutorService executor = Executors.newFixedThreadPool(2);
        CountDownLatch ready = new CountDownLatch(2);
        CountDownLatch go = new CountDownLatch(1);
        try {
            Callable<ResponseEntity<String>> w1 = () -> {
                ready.countDown();
                go.await(10, TimeUnit.SECONDS);
                return task1.call();
            };
            Callable<ResponseEntity<String>> w2 = () -> {
                ready.countDown();
                go.await(10, TimeUnit.SECONDS);
                return task2.call();
            };
            Future<ResponseEntity<String>> f1 = executor.submit(w1);
            Future<ResponseEntity<String>> f2 = executor.submit(w2);
            assertThat(ready.await(10, TimeUnit.SECONDS)).isTrue();
            go.countDown();
            return List.of(f1.get(15, TimeUnit.SECONDS), f2.get(15, TimeUnit.SECONDS));
        } finally {
            executor.shutdownNow();
        }
    }

    private static String signJwt(UUID userId, String role) throws Exception {
        SignedJWT jwt = new SignedJWT(
                new JWSHeader.Builder(JWSAlgorithm.RS256)
                        .type(JOSEObjectType.JWT)
                        .keyID(TEST_SIGNING_KEY.getKeyID())
                        .build(),
                new JWTClaimsSet.Builder()
                        .subject(userId.toString())
                        .claim("role", role)
                        .issueTime(new Date())
                        .expirationTime(Date.from(Instant.now().plusSeconds(600)))
                        .build()
        );
        jwt.sign(new RSASSASigner(TEST_SIGNING_KEY.toPrivateKey()));
        return jwt.serialize();
    }
}
