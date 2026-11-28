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
import com.nexus.catalog.infrastructure.persistence.JobApplicationCvFileJpaRepository;
import com.nexus.catalog.infrastructure.persistence.JobApplicationJpaRepository;
import com.nexus.catalog.infrastructure.persistence.ProductCategoryMembershipId;
import com.nexus.catalog.infrastructure.persistence.ProductCategoryMembershipJpaEntity;
import com.nexus.catalog.infrastructure.persistence.ProductCategoryMembershipJpaRepository;
import com.nexus.catalog.infrastructure.persistence.ProductHideStateJpaEntity;
import com.nexus.catalog.infrastructure.persistence.ProductHideStateJpaRepository;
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
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.math.BigDecimal;
import java.net.InetSocketAddress;
import java.net.Socket;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.security.KeyPair;
import java.security.KeyPairGenerator;
import java.security.MessageDigest;
import java.security.interfaces.RSAPrivateKey;
import java.security.interfaces.RSAPublicKey;
import java.time.Instant;
import java.util.Date;
import java.util.HexFormat;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.zip.ZipEntry;
import java.util.zip.ZipOutputStream;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.client.TestRestTemplate;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.core.io.ByteArrayResource;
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
import org.springframework.util.LinkedMultiValueMap;
import org.springframework.util.MultiValueMap;
import org.testcontainers.containers.GenericContainer;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.containers.wait.strategy.Wait;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.utility.DockerImageName;
import software.amazon.awssdk.auth.credentials.AwsBasicCredentials;
import software.amazon.awssdk.auth.credentials.StaticCredentialsProvider;
import software.amazon.awssdk.regions.Region;
import software.amazon.awssdk.services.s3.S3Client;
import software.amazon.awssdk.services.s3.S3Configuration;
import software.amazon.awssdk.services.s3.model.HeadObjectRequest;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@ActiveProfiles("test")
@Testcontainers(disabledWithoutDocker = true)
class JobAndCvRealHttpE2EIntegrationTest {

    private static final UUID V18_JOBS_ROOT_ID = UUID.fromString("a0000000-0000-4000-8000-000000000001");
    private static final UUID V18_REAL_ESTATE_ROOT_ID = UUID.fromString("a0000000-0000-4000-8000-000000000002");
    private static final UUID V18_PRIVATE_SALES_ROOT_ID = UUID.fromString("a0000000-0000-4000-8000-000000000003");
    private static final String MINIO_ACCESS_KEY = "minioadmin";
    private static final String MINIO_SECRET_KEY = "minioadminsecret123";
    private static final String CV_BUCKET = "nexus-private-cvs";

    private static final RSAKey TEST_SIGNING_KEY;
    private static final RSAKey ROGUE_SIGNING_KEY;
    private static final HttpServer JWKS_SERVER;
    private static final String JWKS_URI;

    static {
        if (System.getProperty("api.version") == null && System.getenv("DOCKER_API_VERSION") == null) {
            System.setProperty("api.version", "1.44");
        }
        try {
            TEST_SIGNING_KEY = generateRsaKey("test-key-1");
            ROGUE_SIGNING_KEY = generateRsaKey("rogue-key");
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

    @Container
    static final GenericContainer<?> MINIO = new GenericContainer<>(DockerImageName.parse("elestio/minio:latest"))
            .withExposedPorts(9000)
            .withEnv("MINIO_ROOT_USER", MINIO_ACCESS_KEY)
            .withEnv("MINIO_ROOT_PASSWORD", MINIO_SECRET_KEY)
            .withCommand("server", "/data")
            .waitingFor(Wait.forHttp("/minio/health/live").forPort(9000));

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
        registry.add("storage.s3.endpoint", () -> "http://" + MINIO.getHost() + ":" + MINIO.getMappedPort(9000));
        registry.add("storage.s3.access-key", () -> MINIO_ACCESS_KEY);
        registry.add("storage.s3.secret-key", () -> MINIO_SECRET_KEY);
        registry.add("storage.s3.path-style-access", () -> "true");
        registry.add("storage.s3.auto-create-bucket", () -> "true");
        registry.add("storage.s3.cv-bucket-name", () -> CV_BUCKET);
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

    private TestRestTemplate patchRestTemplate;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @Autowired
    private TransactionTemplate transactionTemplate;

    @Autowired
    private ProductJpaRepository productRepository;

    @Autowired
    private ProductHideStateJpaRepository hideStateRepository;

    @Autowired
    private CategoryJpaRepository categoryRepository;

    @Autowired
    private CategoryMappingRequestJpaRepository mappingRequestRepository;

    @Autowired
    private StoreCategoryGlobalMappingJpaRepository mappingRepository;

    @Autowired
    private ProductCategoryMembershipJpaRepository membershipRepository;

    @Autowired
    private JobApplicationJpaRepository jobApplicationRepository;

    @Autowired
    private JobApplicationCvFileJpaRepository cvFileRepository;

    @BeforeEach
    void configurePatchCapableHttpFactory() {
        patchRestTemplate = new TestRestTemplate();
        patchRestTemplate.getRestTemplate().setRequestFactory(
                new JdkClientHttpRequestFactory(HttpClient.newHttpClient()));
    }

    @Test
    @DisplayName("Real JWT RS256/JWKS verification rejects expired, rogue-signed, malformed, non-UUID sub, and forged headers")
    void realJwtCryptographicVerification() throws Exception {
        UUID realBuyer = UUID.randomUUID();
        UUID spoofedOther = UUID.randomUUID();
        String validBuyerJwt = signJwt(realBuyer.toString(), "BUYER", Instant.now().plusSeconds(600), TEST_SIGNING_KEY);
        String expiredJwt = signJwt(realBuyer.toString(), "BUYER", Instant.now().minusSeconds(60), TEST_SIGNING_KEY);
        String rogueJwt = signJwt(realBuyer.toString(), "BUYER", Instant.now().plusSeconds(600), ROGUE_SIGNING_KEY);
        String nonUuidSubJwt = signJwt("not-a-uuid", "BUYER", Instant.now().plusSeconds(600), TEST_SIGNING_KEY);
        String missingRoleJwt = signJwt(realBuyer.toString(), null, Instant.now().plusSeconds(600), TEST_SIGNING_KEY);

        assertThat(exchange("/api/v1/job-applications/me", HttpMethod.GET, null, null, String.class).getStatusCode())
                .isEqualTo(HttpStatus.UNAUTHORIZED);
        assertThat(exchange("/api/v1/job-applications/me", HttpMethod.GET, expiredJwt, null, String.class).getStatusCode())
                .isEqualTo(HttpStatus.UNAUTHORIZED);
        assertThat(exchange("/api/v1/job-applications/me", HttpMethod.GET, rogueJwt, null, String.class).getStatusCode())
                .isEqualTo(HttpStatus.UNAUTHORIZED);
        assertThat(exchange("/api/v1/job-applications/me", HttpMethod.GET, "not.a.jwt", null, String.class).getStatusCode())
                .isEqualTo(HttpStatus.UNAUTHORIZED);
        assertThat(exchange("/api/v1/job-applications/me", HttpMethod.GET, nonUuidSubJwt, null, String.class).getStatusCode())
                .isEqualTo(HttpStatus.UNAUTHORIZED);
        assertThat(exchange("/api/v1/job-applications/me", HttpMethod.GET, missingRoleJwt, null, String.class).getStatusCode())
                .isEqualTo(HttpStatus.FORBIDDEN);

        // Spoofed X-User-Id & X-Role headers alongside valid BUYER token cannot elevate to SELLER/ADMIN
        HttpHeaders spoofHeaders = new HttpHeaders();
        spoofHeaders.setBearerAuth(validBuyerJwt);
        spoofHeaders.add("X-User-Id", spoofedOther.toString());
        spoofHeaders.add("X-Role", "ADMIN");
        ResponseEntity<String> sellerCheck = restTemplate.exchange(
                url("/api/v1/seller/products/" + UUID.randomUUID() + "/job-applications"),
                HttpMethod.GET,
                new HttpEntity<>(spoofHeaders),
                String.class
        );
        assertThat(sellerCheck.getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);
        assertThat(objectMapper.readTree(sellerCheck.getBody()).at("/error/code").asText())
                .isEqualTo("CAT_UNAUTHORIZED_ACCESS");

        // Buyer valid request works over real JWKS verification
        ResponseEntity<String> buyerList = exchange("/api/v1/job-applications/me", HttpMethod.GET, validBuyerJwt, null, String.class);
        assertThat(buyerList.getStatusCode()).isEqualTo(HttpStatus.OK);
    }

    @Test
    @DisplayName("CV-01..CV-07 E2E over Real HTTP + Real MinIO private bucket (upload, attach, download, ACLs, security headers)")
    void cvLifecycleRealHttpAndRealMinioE2E() throws Exception {
        UUID seller1 = UUID.randomUUID();
        UUID seller2 = UUID.randomUUID();
        UUID buyerA = UUID.randomUUID();
        UUID buyerB = UUID.randomUUID();
        UUID admin = UUID.randomUUID();

        String seller1Jwt = signJwt(seller1.toString(), "SELLER", Instant.now().plusSeconds(600), TEST_SIGNING_KEY);
        String seller2Jwt = signJwt(seller2.toString(), "SELLER", Instant.now().plusSeconds(600), TEST_SIGNING_KEY);
        String buyerAJwt = signJwt(buyerA.toString(), "BUYER", Instant.now().plusSeconds(600), TEST_SIGNING_KEY);
        String buyerBJwt = signJwt(buyerB.toString(), "BUYER", Instant.now().plusSeconds(600), TEST_SIGNING_KEY);
        String adminJwt = signJwt(admin.toString(), "ADMIN", Instant.now().plusSeconds(600), TEST_SIGNING_KEY);

        ProductJpaEntity jobProduct = createProductWithMapping(
                seller1, V18_JOBS_ROOT_ID, ProductStatus.ACTIVE, StoreCategoryGlobalMappingStatus.APPROVED, "Java Engineer");

        byte[] pdfBytes = "%PDF-1.7\n1 0 obj\n<< /Type /Catalog >>\nendobj\n%%EOF\n".getBytes(StandardCharsets.US_ASCII);
        byte[] docxBytes = createMinimalDocx(false);
        byte[] macroDocxBytes = createMinimalDocx(true);

        // CV-01: Valid PDF upload -> 201, stored in MinIO nexus-private-cvs, DB status UPLOADED, anonymous MinIO GET -> 403
        ResponseEntity<String> cv01 = uploadMultipart(
                "/api/v1/job-applications/cv/upload", buyerAJwt, "cv-a.pdf", "application/pdf", pdfBytes);
        assertThat(cv01.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        JsonNode cv01Json = objectMapper.readTree(cv01.getBody());
        UUID pdfCvId = UUID.fromString(cv01Json.at("/data/cvFileId").asText());
        assertThat(cv01Json.at("/data/contentType").asText()).isEqualTo("application/pdf");
        assertThat(cv01Json.at("/data/sha256Checksum").asText()).isEqualTo(sha256Hex(pdfBytes));
        assertThat(cv01.getBody()).doesNotContain("nexus-private-cvs").doesNotContain("objectKey");

        String storedObjectKey = jdbcTemplate.queryForObject(
                "SELECT object_key FROM catalog_svc.job_application_cv_files WHERE id = ?",
                String.class, pdfCvId);
        assertObjectExistsInMinio(storedObjectKey);
        assertAnonymousMinioGetForbidden(storedObjectKey);

        // CV-02: Valid DOCX upload -> 201 + exact bytes preserved
        ResponseEntity<String> cv02 = uploadMultipart(
                "/api/v1/job-applications/cv/upload",
                buyerAJwt,
                "cv-a.docx",
                "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
                docxBytes);
        assertThat(cv02.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        UUID docxCvId = UUID.fromString(objectMapper.readTree(cv02.getBody()).at("/data/cvFileId").asText());

        // Seller cannot inspect UPLOADED CV via API 14b (403 CAT_CV_ACCESS_DENIED)
        ResponseEntity<String> unattachedSellerRead = exchange(
                "/api/v1/job-applications/cv/" + docxCvId, HttpMethod.GET, seller1Jwt, null, String.class);
        assertThat(unattachedSellerRead.getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);
        assertThat(objectMapper.readTree(unattachedSellerRead.getBody()).at("/error/code").asText())
                .isEqualTo("CAT_CV_ACCESS_DENIED");

        // Owner CAN read own UPLOADED DOCX via API 14b -> exact byte-for-byte match
        ResponseEntity<byte[]> ownerDocxDownload = exchange(
                "/api/v1/job-applications/cv/" + docxCvId, HttpMethod.GET, buyerAJwt, null, byte[].class);
        assertThat(ownerDocxDownload.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(ownerDocxDownload.getBody()).isEqualTo(docxBytes);

        // CV-03: Spoofed .exe -> .pdf & spoofed ZIP -> .docx -> 415 CAT_CV_UNSUPPORTED_FORMAT
        ResponseEntity<String> cv03Exe = uploadMultipart(
                "/api/v1/job-applications/cv/upload", buyerAJwt, "evil.pdf", "application/pdf",
                new byte[]{0x4D, 0x5A, (byte) 0x90, 0x00, 0x03, 0x00});
        assertThat(cv03Exe.getStatusCode()).isEqualTo(HttpStatus.UNSUPPORTED_MEDIA_TYPE);
        assertThat(objectMapper.readTree(cv03Exe.getBody()).at("/error/code").asText())
                .isEqualTo("CAT_CV_UNSUPPORTED_FORMAT");

        // CV-04: Macro DOCX (vbaProject.bin) -> 415 CAT_CV_UNSUPPORTED_FORMAT
        ResponseEntity<String> cv04Macro = uploadMultipart(
                "/api/v1/job-applications/cv/upload", buyerAJwt, "macro.docx",
                "application/vnd.openxmlformats-officedocument.wordprocessingml.document", macroDocxBytes);
        assertThat(cv04Macro.getStatusCode()).isEqualTo(HttpStatus.UNSUPPORTED_MEDIA_TYPE);
        assertThat(objectMapper.readTree(cv04Macro.getBody()).at("/error/code").asText())
                .isEqualTo("CAT_CV_UNSUPPORTED_FORMAT");

        // CV-05: 0-byte empty file -> 400 CAT_CV_FILE_REQUIRED; >10MB file -> 413 CAT_CV_FILE_TOO_LARGE
        ResponseEntity<String> cv05Empty = uploadMultipart(
                "/api/v1/job-applications/cv/upload", buyerAJwt, "empty.pdf", "application/pdf", new byte[0]);
        assertThat(cv05Empty.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(objectMapper.readTree(cv05Empty.getBody()).at("/error/code").asText())
                .isEqualTo("CAT_CV_FILE_REQUIRED");

        byte[] oversizedPdf = new byte[10 * 1024 * 1024 + 200_000];
        System.arraycopy("%PDF-1.7\n".getBytes(StandardCharsets.US_ASCII), 0, oversizedPdf, 0, 9);
        ResponseEntity<String> cv05Big = uploadOversizedMultipartRawHttp(
                "/api/v1/job-applications/cv/upload", buyerAJwt, "file", "big.pdf", "application/pdf", oversizedPdf);
        assertThat(cv05Big.getStatusCode()).isEqualTo(HttpStatus.PAYLOAD_TOO_LARGE);
        assertThat(objectMapper.readTree(cv05Big.getBody()).at("/error/code").asText())
                .isEqualTo("CAT_CV_FILE_TOO_LARGE");

        // Ensure 6MB image is rejected with 413 CAT_MEDIA_FILE_TOO_LARGE while CV upload still allows up to 10MB
        byte[] sixMbJpeg = new byte[6 * 1024 * 1024];
        byte[] jpegHeader = new byte[]{(byte) 0xFF, (byte) 0xD8, (byte) 0xFF, (byte) 0xE0, 0, 0x10, 'J', 'F', 'I', 'F', 0, 1};
        System.arraycopy(jpegHeader, 0, sixMbJpeg, 0, jpegHeader.length);
        ResponseEntity<String> mediaSixMb = uploadOversizedMultipartRawHttp(
                "/api/v1/media/images", seller1Jwt, "files", "size-6mb.jpg", "image/jpeg", sixMbJpeg);
        assertThat(mediaSixMb.getStatusCode()).isEqualTo(HttpStatus.PAYLOAD_TOO_LARGE);
        assertThat(objectMapper.readTree(mediaSixMb.getBody()).at("/error/code").asText())
                .isEqualTo("CAT_MEDIA_FILE_TOO_LARGE");

        // Ensure MediaExceptionHandler preserved CAT_MEDIA_FILE_TOO_LARGE for /api/v1/media/images!
        ResponseEntity<String> mediaBig = uploadOversizedMultipartRawHttp(
                "/api/v1/media/images", seller1Jwt, "files", "big.jpg", "image/jpeg", oversizedPdf);
        assertThat(mediaBig.getStatusCode()).isEqualTo(HttpStatus.PAYLOAD_TOO_LARGE);
        assertThat(objectMapper.readTree(mediaBig.getBody()).at("/error/code").asText())
                .isEqualTo("CAT_MEDIA_FILE_TOO_LARGE");

        // Buyer B cannot hijack Buyer A's cvFileId -> 400 CAT_CV_FILE_INVALID (and pdfCvId remains UPLOADED)
        ResponseEntity<String> hijackResp = postJson(
                "/api/v1/products/" + jobProduct.getId() + "/apply",
                buyerBJwt,
                Map.of("fullName", "Hijack", "email", "b@nexus.vn", "phone", "0901234567", "cvFileId", pdfCvId));
        assertThat(hijackResp.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(objectMapper.readTree(hijackResp.getBody()).at("/error/code").asText())
                .isEqualTo("CAT_CV_FILE_INVALID");
        assertThat(cvFileRepository.findById(pdfCvId).orElseThrow().getStatus().name()).isEqualTo("UPLOADED");

        // Buyer A submits application attaching pdfCvId
        ResponseEntity<String> submitResp = postJson(
                "/api/v1/products/" + jobProduct.getId() + "/apply",
                buyerAJwt,
                Map.of("fullName", "Buyer A", "email", "a@nexus.vn", "phone", "+84901234567", "cvFileId", pdfCvId));
        assertThat(submitResp.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        UUID appId = UUID.fromString(objectMapper.readTree(submitResp.getBody()).at("/data/id").asText());

        // CV-06 & CV-07: Applicant, Seller Owner, Admin download exact PDF bytes + hardened headers; Buyer B & Seller 2 -> 403
        for (String authorizedToken : List.of(buyerAJwt, seller1Jwt, adminJwt)) {
            ResponseEntity<byte[]> dl = exchange(
                    "/api/v1/job-applications/" + appId + "/cv", HttpMethod.GET, authorizedToken, null, byte[].class);
            assertThat(dl.getStatusCode()).isEqualTo(HttpStatus.OK);
            assertThat(dl.getBody()).isEqualTo(pdfBytes);
            assertThat(dl.getHeaders().getFirst("Content-Type")).isEqualTo("application/pdf");
            assertThat(dl.getHeaders().getFirst("Content-Disposition")).contains("attachment").contains("cv-a.pdf");
            assertThat(dl.getHeaders().getFirst("X-Content-Type-Options")).isEqualTo("nosniff");
            assertThat(dl.getHeaders().getFirst("Cache-Control")).contains("no-store");
            assertThat(dl.getHeaders().getFirst("Pragma")).isEqualTo("no-cache");
            assertThat(dl.getHeaders().getFirst("Content-Security-Policy")).isEqualTo("default-src 'none'; sandbox");
        }
        // Seller1 can now also read ATTACHED pdfCvId via API 14b, whereas Seller 2 & Buyer B are blocked on both 14a & 14b
        assertThat(exchange("/api/v1/job-applications/cv/" + pdfCvId, HttpMethod.GET, seller1Jwt, null, byte[].class)
                .getStatusCode()).isEqualTo(HttpStatus.OK);
        for (String unauthorizedToken : List.of(buyerBJwt, seller2Jwt)) {
            ResponseEntity<String> r14a = exchange(
                    "/api/v1/job-applications/" + appId + "/cv", HttpMethod.GET, unauthorizedToken, null, String.class);
            assertThat(r14a.getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);
            assertThat(objectMapper.readTree(r14a.getBody()).at("/error/code").asText()).isEqualTo("CAT_CV_ACCESS_DENIED");

            ResponseEntity<String> r14b = exchange(
                    "/api/v1/job-applications/cv/" + pdfCvId, HttpMethod.GET, unauthorizedToken, null, String.class);
            assertThat(r14b.getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);
            assertThat(objectMapper.readTree(r14b.getBody()).at("/error/code").asText()).isEqualTo("CAT_CV_ACCESS_DENIED");
        }
    }

    @Test
    @DisplayName("JOB-01..JOB-08 & CC-01..CC-05 E2E over Real HTTP + PostgreSQL 16 + Real MinIO")
    void jobApplicationsLifecycleAndHttpConcurrencyE2E() throws Exception {
        UUID seller1 = UUID.randomUUID();
        UUID seller2 = UUID.randomUUID();
        UUID buyerA = UUID.randomUUID();
        UUID buyerB = UUID.randomUUID();
        UUID buyerC = UUID.randomUUID();
        UUID buyerD = UUID.randomUUID();

        String seller1Jwt = signJwt(seller1.toString(), "SELLER", Instant.now().plusSeconds(600), TEST_SIGNING_KEY);
        String seller2Jwt = signJwt(seller2.toString(), "SELLER", Instant.now().plusSeconds(600), TEST_SIGNING_KEY);
        String buyerAJwt = signJwt(buyerA.toString(), "BUYER", Instant.now().plusSeconds(600), TEST_SIGNING_KEY);
        String buyerBJwt = signJwt(buyerB.toString(), "BUYER", Instant.now().plusSeconds(600), TEST_SIGNING_KEY);
        String buyerCJwt = signJwt(buyerC.toString(), "BUYER", Instant.now().plusSeconds(600), TEST_SIGNING_KEY);
        String buyerDJwt = signJwt(buyerD.toString(), "BUYER", Instant.now().plusSeconds(600), TEST_SIGNING_KEY);

        ProductJpaEntity jobProduct = createProductWithMapping(
                seller1, V18_JOBS_ROOT_ID, ProductStatus.ACTIVE, StoreCategoryGlobalMappingStatus.APPROVED, "Cloud Lead");
        ProductJpaEntity secondJob = createProductWithMapping(
                seller1, V18_JOBS_ROOT_ID, ProductStatus.ACTIVE, StoreCategoryGlobalMappingStatus.APPROVED, "Platform Lead");
        ProductJpaEntity realEstateProduct = createProductWithMapping(
                seller1, V18_REAL_ESTATE_ROOT_ID, ProductStatus.ACTIVE, StoreCategoryGlobalMappingStatus.APPROVED, "Villa");
        ProductJpaEntity privateSalesProduct = createProductWithMapping(
                seller1, V18_PRIVATE_SALES_ROOT_ID, ProductStatus.ACTIVE, StoreCategoryGlobalMappingStatus.APPROVED, "Art");
        ProductJpaEntity standardProduct = createStandardProduct(seller1);
        ProductJpaEntity draftProduct = createProductWithMapping(
                seller1, V18_JOBS_ROOT_ID, ProductStatus.DRAFT, StoreCategoryGlobalMappingStatus.APPROVED, "Draft Job");
        ProductJpaEntity unapprovedProduct = createProductWithMapping(
                seller1, V18_JOBS_ROOT_ID, ProductStatus.ACTIVE, StoreCategoryGlobalMappingStatus.PENDING, "Pending Map Job");
        ProductJpaEntity hiddenProduct = createProductWithMapping(
                seller1, V18_JOBS_ROOT_ID, ProductStatus.ACTIVE, StoreCategoryGlobalMappingStatus.APPROVED, "Hidden Job");
        hideStateRepository.saveAndFlush(ProductHideStateJpaEntity.hidden(hiddenProduct.getId(), UUID.randomUUID(), "Policy"));

        // Verify public GET /api/v1/products/{id} still works anonymously!
        assertThat(exchange("/api/v1/products/" + jobProduct.getId(), HttpMethod.GET, null, null, String.class)
                .getStatusCode()).isEqualTo(HttpStatus.OK);

        byte[] pdfBytes = "%PDF-1.4\nResume Payload\n%%EOF\n".getBytes(StandardCharsets.US_ASCII);
        UUID cvA1 = uploadValidPdf(buyerAJwt, pdfBytes);
        UUID cvA2 = uploadValidPdf(buyerAJwt, pdfBytes);
        UUID cvB1 = uploadValidPdf(buyerBJwt, pdfBytes);
        UUID cvC1 = uploadValidPdf(buyerCJwt, pdfBytes);
        UUID cvD1 = uploadValidPdf(buyerDJwt, pdfBytes);
        UUID cvSeller = uploadValidPdf(seller1Jwt, pdfBytes);

        // Self-apply rejected (400 CAT_JOB_SELF_APPLICATION_FORBIDDEN)
        ResponseEntity<String> selfApply = postJson(
                "/api/v1/products/" + jobProduct.getId() + "/apply",
                seller1Jwt,
                Map.of("fullName", "Owner", "email", "s@nexus.vn", "phone", "0901234567", "cvFileId", cvSeller));
        assertThat(selfApply.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(objectMapper.readTree(selfApply.getBody()).at("/error/code").asText())
                .isEqualTo("CAT_JOB_SELF_APPLICATION_FORBIDDEN");

        // JOB-06: Reject STANDARD, REAL_ESTATE, PRIVATE_SALES -> 400 CAT_PRODUCT_NOT_ELIGIBLE_FOR_JOB_APPLICATION
        for (UUID ineligibleId : List.of(standardProduct.getId(), realEstateProduct.getId(), privateSalesProduct.getId())) {
            ResponseEntity<String> r = postJson(
                    "/api/v1/products/" + ineligibleId + "/apply",
                    buyerAJwt,
                    Map.of("fullName", "A", "email", "a@nexus.vn", "phone", "0901234567", "cvFileId", cvA1));
            assertThat(r.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
            assertThat(objectMapper.readTree(r.getBody()).at("/error/code").asText())
                    .isEqualTo("CAT_PRODUCT_NOT_ELIGIBLE_FOR_JOB_APPLICATION");
        }

        // JOB-07: Reject DRAFT, HIDDEN, PENDING mapping -> 404 CAT_PRODUCT_NOT_FOUND
        for (UUID invisibleId : List.of(draftProduct.getId(), hiddenProduct.getId(), unapprovedProduct.getId())) {
            ResponseEntity<String> r = postJson(
                    "/api/v1/products/" + invisibleId + "/apply",
                    buyerAJwt,
                    Map.of("fullName", "A", "email", "a@nexus.vn", "phone", "0901234567", "cvFileId", cvA1));
            assertThat(r.getStatusCode()).isEqualTo(HttpStatus.NOT_FOUND);
            assertThat(objectMapper.readTree(r.getBody()).at("/error/code").asText())
                    .isEqualTo("CAT_PRODUCT_NOT_FOUND");
        }

        // CC-01 / JOB-03: 2 concurrent HTTP requests by SAME buyerA for SAME job -> 1 x 201, 1 x 409 CAT_JOB_APPLICATION_DUPLICATE
        List<ResponseEntity<String>> cc01 = runHttpConcurrently(
                () -> postJson("/api/v1/products/" + jobProduct.getId() + "/apply", buyerAJwt,
                        Map.of("fullName", "A", "email", "a@nexus.vn", "phone", "0901234567", "cvFileId", cvA1)),
                () -> postJson("/api/v1/products/" + jobProduct.getId() + "/apply", buyerAJwt,
                        Map.of("fullName", "A", "email", "a@nexus.vn", "phone", "0901234567", "cvFileId", cvA2))
        );
        assertThat(cc01.stream().filter(r -> r.getStatusCode() == HttpStatus.CREATED).count()).isEqualTo(1);
        assertThat(cc01.stream().filter(r -> r.getStatusCode() == HttpStatus.CONFLICT).count()).isEqualTo(1);
        UUID appAId = UUID.fromString(objectMapper.readTree(cc01.stream()
                .filter(r -> r.getStatusCode() == HttpStatus.CREATED).findFirst().orElseThrow().getBody())
                .at("/data/id").asText());

        // JOB-02: Subsequent duplicate submit while PENDING -> 409 CAT_JOB_APPLICATION_DUPLICATE
        UUID cvA3 = uploadValidPdf(buyerAJwt, pdfBytes);
        ResponseEntity<String> job02 = postJson("/api/v1/products/" + jobProduct.getId() + "/apply", buyerAJwt,
                Map.of("fullName", "A", "email", "a@nexus.vn", "phone", "0901234567", "cvFileId", cvA3));
        assertThat(job02.getStatusCode()).isEqualTo(HttpStatus.CONFLICT);
        assertThat(objectMapper.readTree(job02.getBody()).at("/error/code").asText())
                .isEqualTo("CAT_JOB_APPLICATION_DUPLICATE");

        // CC-02: Two different buyers B & C submit concurrently -> both 201 Created!
        List<ResponseEntity<String>> cc02 = runHttpConcurrently(
                () -> postJson("/api/v1/products/" + jobProduct.getId() + "/apply", buyerBJwt,
                        Map.of("fullName", "B", "email", "b@nexus.vn", "phone", "0902222222", "cvFileId", cvB1)),
                () -> postJson("/api/v1/products/" + jobProduct.getId() + "/apply", buyerCJwt,
                        Map.of("fullName", "C", "email", "c@nexus.vn", "phone", "0903333333", "cvFileId", cvC1))
        );
        assertThat(cc02).allMatch(r -> r.getStatusCode() == HttpStatus.CREATED);
        UUID appBId = UUID.fromString(objectMapper.readTree(cc02.get(0).getBody()).at("/data/id").asText());
        UUID appCId = UUID.fromString(objectMapper.readTree(cc02.get(1).getBody()).at("/data/id").asText());

        // JOB-04 & CC-04: Buyer B withdraws (API 04), then re-applies with new CV -> 201 with new ID (2 historical DB rows)
        assertThat(exchange("/api/v1/job-applications/" + appBId + "/withdraw", HttpMethod.PATCH, buyerBJwt, null, String.class)
                .getStatusCode()).isEqualTo(HttpStatus.OK);
        UUID cvB2 = uploadValidPdf(buyerBJwt, pdfBytes);
        ResponseEntity<String> reapplyAfterWithdraw = postJson("/api/v1/products/" + jobProduct.getId() + "/apply", buyerBJwt,
                Map.of("fullName", "B2", "email", "b@nexus.vn", "phone", "0902222222", "cvFileId", cvB2));
        assertThat(reapplyAfterWithdraw.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        assertThat(jobApplicationRepository.findById(appBId).orElseThrow().getStatus().name()).isEqualTo("WITHDRAWN");

        // JOB-05: Seller rejects Buyer C (API 06 -> REJECTED), Buyer C re-applies -> 201 Created
        assertThat(exchange("/api/v1/seller/job-applications/" + appCId + "/status", HttpMethod.PATCH, seller1Jwt,
                Map.of("status", "REJECTED"), String.class).getStatusCode()).isEqualTo(HttpStatus.OK);
        UUID cvC2 = uploadValidPdf(buyerCJwt, pdfBytes);
        ResponseEntity<String> reapplyAfterReject = postJson("/api/v1/products/" + jobProduct.getId() + "/apply", buyerCJwt,
                Map.of("fullName", "C2", "email", "c@nexus.vn", "phone", "0903333333", "cvFileId", cvC2));
        assertThat(reapplyAfterReject.getStatusCode()).isEqualTo(HttpStatus.CREATED);

        // JOB-08 & CC-03 & CC-05: State machine + Seller Accept vs Buyer Withdraw race
        // Seller cannot jump PENDING -> ACCEPTED (409)
        ResponseEntity<String> illegalJump = exchange(
                "/api/v1/seller/job-applications/" + appAId + "/status", HttpMethod.PATCH, seller1Jwt,
                Map.of("status", "ACCEPTED"), String.class);
        assertThat(illegalJump.getStatusCode()).isEqualTo(HttpStatus.CONFLICT);
        assertThat(objectMapper.readTree(illegalJump.getBody()).at("/error/code").asText())
                .isEqualTo("CAT_JOB_APPLICATION_INVALID_STATE_TRANSITION");

        // Move Buyer A: PENDING -> REVIEWING -> SHORTLISTED
        assertThat(exchange("/api/v1/seller/job-applications/" + appAId + "/status", HttpMethod.PATCH, seller1Jwt,
                Map.of("status", "REVIEWING"), String.class).getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(exchange("/api/v1/seller/job-applications/" + appAId + "/status", HttpMethod.PATCH, seller1Jwt,
                Map.of("status", "SHORTLISTED"), String.class).getStatusCode()).isEqualTo(HttpStatus.OK);

        // CC-03: Concurrent Withdraw vs Seller Accept on SHORTLISTED -> 1 x 200 OK, 1 x 409 INVALID_STATE_TRANSITION
        List<ResponseEntity<String>> cc03 = runHttpConcurrently(
                () -> exchange("/api/v1/job-applications/" + appAId + "/withdraw", HttpMethod.PATCH, buyerAJwt, null, String.class),
                () -> exchange("/api/v1/seller/job-applications/" + appAId + "/status", HttpMethod.PATCH, seller1Jwt,
                        Map.of("status", "ACCEPTED"), String.class)
        );
        assertThat(cc03.stream().filter(r -> r.getStatusCode() == HttpStatus.OK).count()).isEqualTo(1);
        assertThat(cc03.stream().filter(r -> r.getStatusCode() == HttpStatus.CONFLICT).count()).isEqualTo(1);

        // CC-05: Buyer D goes SHORTLISTED -> ACCEPTED concurrent with Buyer D trying re-apply -> re-apply always gets 409!
        ResponseEntity<String> appDResp = postJson("/api/v1/products/" + secondJob.getId() + "/apply", buyerDJwt,
                Map.of("fullName", "D", "email", "d@nexus.vn", "phone", "0904444444", "cvFileId", cvD1));
        UUID appDId = UUID.fromString(objectMapper.readTree(appDResp.getBody()).at("/data/id").asText());
        assertThat(exchange("/api/v1/seller/job-applications/" + appDId + "/status", HttpMethod.PATCH, seller1Jwt,
                Map.of("status", "SHORTLISTED"), String.class).getStatusCode()).isEqualTo(HttpStatus.OK);
        UUID cvD2 = uploadValidPdf(buyerDJwt, pdfBytes);
        List<ResponseEntity<String>> cc05 = runHttpConcurrently(
                () -> exchange("/api/v1/seller/job-applications/" + appDId + "/status", HttpMethod.PATCH, seller1Jwt,
                        Map.of("status", "ACCEPTED"), String.class),
                () -> postJson("/api/v1/products/" + secondJob.getId() + "/apply", buyerDJwt,
                        Map.of("fullName", "D", "email", "d@nexus.vn", "phone", "0904444444", "cvFileId", cvD2))
        );
        ResponseEntity<String> acceptResp = cc05.get(0);
        ResponseEntity<String> blockedReapplyResp = cc05.get(1);
        assertThat(acceptResp.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(blockedReapplyResp.getStatusCode()).isEqualTo(HttpStatus.CONFLICT);
        assertThat(objectMapper.readTree(blockedReapplyResp.getBody()).at("/error/code").asText())
                .isEqualTo("CAT_JOB_APPLICATION_DUPLICATE");

        // Pagination & ACL checks: Buyer A sees own applications, Seller 2 blocked from Seller 1's list
        ResponseEntity<String> myAppsPage = exchange(
                "/api/v1/job-applications/me?page=0&limit=10", HttpMethod.GET, buyerAJwt, null, String.class);
        assertThat(myAppsPage.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(objectMapper.readTree(myAppsPage.getBody()).at("/data/items").size()).isGreaterThanOrEqualTo(1);

        ResponseEntity<String> sellerList = exchange(
                "/api/v1/seller/products/" + jobProduct.getId() + "/job-applications?page=0&limit=2",
                HttpMethod.GET, seller1Jwt, null, String.class);
        assertThat(sellerList.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(objectMapper.readTree(sellerList.getBody()).at("/data/items").size()).isEqualTo(2);

        ResponseEntity<String> otherSellerBlocked = exchange(
                "/api/v1/seller/products/" + jobProduct.getId() + "/job-applications",
                HttpMethod.GET, seller2Jwt, null, String.class);
        assertThat(otherSellerBlocked.getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);
    }

    private UUID uploadValidPdf(String jwt, byte[] pdfBytes) throws Exception {
        ResponseEntity<String> resp = uploadMultipart(
                "/api/v1/job-applications/cv/upload", jwt, "cv.pdf", "application/pdf", pdfBytes);
        assertThat(resp.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        return UUID.fromString(objectMapper.readTree(resp.getBody()).at("/data/cvFileId").asText());
    }

    private ResponseEntity<String> uploadMultipart(
            String path, String jwt, String filename, String contentType, byte[] bytes
    ) {
        return uploadMultipartNamedField(path, jwt, "file", filename, contentType, bytes);
    }

    private ResponseEntity<String> uploadMultipartNamedField(
            String path, String jwt, String fieldName, String filename, String contentType, byte[] bytes
    ) {
        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(MediaType.MULTIPART_FORM_DATA);
        if (jwt != null) {
            headers.setBearerAuth(jwt);
        }
        HttpHeaders partHeaders = new HttpHeaders();
        partHeaders.setContentType(MediaType.parseMediaType(contentType));
        ByteArrayResource resource = new ByteArrayResource(bytes) {
            @Override
            public String getFilename() {
                return filename;
            }
        };
        MultiValueMap<String, Object> body = new LinkedMultiValueMap<>();
        body.add(fieldName, new HttpEntity<>(resource, partHeaders));
        return restTemplate.postForEntity(url(path), new HttpEntity<>(body, headers), String.class);
    }

    /**
     * Tomcat rejects >10MB multipart streams with HTTP 413 as soon as FileSizeLimitExceededException
     * fires and closes the socket early; JDK HttpURLConnection treats early socket closure mid-write as
     * IOException before reading the 413 payload. Sending over a real TCP socket lets us observe Tomcat's
     * genuine HTTP 413 JSON response cleanly.
     */
    private ResponseEntity<String> uploadOversizedMultipartRawHttp(
            String path, String jwt, String fieldName, String filename, String contentType, byte[] bytes
    ) throws IOException {
        String boundary = "----NexusOversizeBoundary98765";
        byte[] preamble = ("--" + boundary + "\r\n"
                + "Content-Disposition: form-data; name=\"" + fieldName + "\"; filename=\"" + filename + "\"\r\n"
                + "Content-Type: " + contentType + "\r\n\r\n").getBytes(StandardCharsets.ISO_8859_1);
        byte[] epilogue = ("\r\n--" + boundary + "--\r\n").getBytes(StandardCharsets.ISO_8859_1);
        long contentLength = (long) preamble.length + bytes.length + epilogue.length;
        String requestHead = "POST " + path + " HTTP/1.1\r\n"
                + "Host: 127.0.0.1:" + port + "\r\n"
                + "Authorization: Bearer " + jwt + "\r\n"
                + "Content-Type: multipart/form-data; boundary=" + boundary + "\r\n"
                + "Content-Length: " + contentLength + "\r\n"
                + "Connection: close\r\n\r\n";

        ByteArrayOutputStream rawResponse = new ByteArrayOutputStream();
        try (Socket socket = new Socket()) {
            socket.connect(new InetSocketAddress("127.0.0.1", port), 5000);
            socket.setSoTimeout(5000);
            OutputStream out = socket.getOutputStream();
            try {
                out.write(requestHead.getBytes(StandardCharsets.ISO_8859_1));
                out.write(preamble);
                int offset = 0;
                int chunk = 65_536;
                while (offset < bytes.length) {
                    int len = Math.min(chunk, bytes.length - offset);
                    out.write(bytes, offset, len);
                    offset += len;
                }
                out.write(epilogue);
                out.flush();
            } catch (IOException ignoredOnEarlyServer413Close) {
                // Expected when Tomcat aborts reading an oversized stream after writing HTTP 413
            }

            InputStream in = socket.getInputStream();
            byte[] buf = new byte[8192];
            try {
                int n;
                while ((n = in.read(buf)) != -1) {
                    rawResponse.write(buf, 0, n);
                }
            } catch (IOException ignoredIfResetAfterCompleteBody) {
                if (rawResponse.size() == 0) {
                    throw ignoredIfResetAfterCompleteBody;
                }
            }
        }

        String raw = rawResponse.toString(StandardCharsets.UTF_8);
        int headerEnd = raw.indexOf("\r\n\r\n");
        assertThat(headerEnd).as("HTTP response headers must be present: %s", raw).isPositive();
        String headSection = raw.substring(0, headerEnd);
        String bodySection = raw.substring(headerEnd + 4);
        String statusLine = headSection.split("\r\n")[0];
        int statusCode = Integer.parseInt(statusLine.split(" ")[1]);
        if (headSection.toLowerCase().contains("transfer-encoding: chunked")) {
            bodySection = decodeChunkedBody(bodySection);
        }
        return ResponseEntity.status(statusCode).body(bodySection);
    }

    private static String decodeChunkedBody(String chunked) {
        StringBuilder decoded = new StringBuilder();
        int idx = 0;
        while (idx < chunked.length()) {
            int lineEnd = chunked.indexOf("\r\n", idx);
            if (lineEnd < 0) {
                break;
            }
            String hexLen = chunked.substring(idx, lineEnd).split(";")[0].trim();
            if (hexLen.isEmpty()) {
                idx = lineEnd + 2;
                continue;
            }
            int size = Integer.parseInt(hexLen, 16);
            if (size == 0) {
                break;
            }
            int dataStart = lineEnd + 2;
            int dataEnd = Math.min(dataStart + size, chunked.length());
            decoded.append(chunked, dataStart, dataEnd);
            idx = dataEnd + 2;
        }
        return decoded.toString();
    }

    private ResponseEntity<String> postJson(String path, String jwt, Object body) {
        return exchange(path, HttpMethod.POST, jwt, body, String.class);
    }

    private <T> ResponseEntity<T> exchange(
            String path, HttpMethod method, String jwt, Object body, Class<T> responseType
    ) {
        HttpHeaders headers = new HttpHeaders();
        if (jwt != null) {
            headers.setBearerAuth(jwt);
        }
        if (body != null) {
            headers.setContentType(MediaType.APPLICATION_JSON);
        }
        TestRestTemplate client = (method == HttpMethod.PATCH) ? patchRestTemplate : restTemplate;
        return client.exchange(url(path), method, new HttpEntity<>(body, headers), responseType);
    }

    private String url(String path) {
        return "http://127.0.0.1:" + port + path;
    }

    private void assertObjectExistsInMinio(String objectKey) {
        String minioUrl = "http://" + MINIO.getHost() + ":" + MINIO.getMappedPort(9000);
        try (S3Client s3 = S3Client.builder()
                .endpointOverride(URI.create(minioUrl))
                .region(Region.AP_SOUTHEAST_1)
                .credentialsProvider(StaticCredentialsProvider.create(
                        AwsBasicCredentials.create(MINIO_ACCESS_KEY, MINIO_SECRET_KEY)))
                .serviceConfiguration(S3Configuration.builder().pathStyleAccessEnabled(true).build())
                .build()) {
            var head = s3.headObject(HeadObjectRequest.builder().bucket(CV_BUCKET).key(objectKey).build());
            assertThat(head.contentLength()).isPositive();
        }
    }

    private void assertAnonymousMinioGetForbidden(String objectKey) throws Exception {
        String minioUrl = "http://" + MINIO.getHost() + ":" + MINIO.getMappedPort(9000);
        HttpClient client = HttpClient.newHttpClient();
        HttpResponse<byte[]> resp = client.send(
                HttpRequest.newBuilder().uri(URI.create(minioUrl + "/" + CV_BUCKET + "/" + objectKey)).GET().build(),
                HttpResponse.BodyHandlers.ofByteArray());
        assertThat(resp.statusCode()).isEqualTo(403);
    }

    private ProductJpaEntity createProductWithMapping(
            UUID sellerId,
            UUID globalRootId,
            ProductStatus status,
            StoreCategoryGlobalMappingStatus mappingStatus,
            String namePrefix
    ) {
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
            var reqBuilder = CategoryMappingRequestJpaEntity.builder()
                    .id(requestId)
                    .storeCategoryId(savedStore.getId())
                    .globalCategoryId(globalRootId)
                    .status(mappingStatus)
                    .requestedBy(sellerId)
                    .requestedAt(reqAt);
            if (mappingStatus == StoreCategoryGlobalMappingStatus.APPROVED) {
                reqBuilder.reviewedBy(adminId).reviewedAt(revAt).reviewReason("Approved R5");
            }
            mappingRequestRepository.saveAndFlush(reqBuilder.build());

            StoreCategoryGlobalMappingJpaEntity mapping = new StoreCategoryGlobalMappingJpaEntity();
            mapping.setStoreCategoryId(savedStore.getId());
            mapping.setCurrentRequestId(requestId);
            mapping.setGlobalCategoryId(globalRootId);
            mapping.setStatus(mappingStatus);
            mapping.setRequestedBy(sellerId);
            mapping.setRequestedAt(reqAt);
            if (mappingStatus == StoreCategoryGlobalMappingStatus.APPROVED) {
                mapping.setReviewedBy(adminId);
                mapping.setReviewedAt(revAt);
                mapping.setReviewReason("Approved R5");
            }
            mappingRepository.saveAndFlush(mapping);

            ProductJpaEntity product = productRepository.saveAndFlush(ProductJpaEntity.builder()
                    .categoryId(savedStore.getId())
                    .sellerId(sellerId)
                    .name(namePrefix + " " + UUID.randomUUID())
                    .description("E2E product")
                    .condition(ProductCondition.NEW)
                    .displayPrice(new BigDecimal("15000.00"))
                    .currency("VND")
                    .status(status)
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
        CategoryJpaEntity savedStd = categoryRepository.saveAndFlush(stdGlobal);
        return createProductWithMapping(
                sellerId, savedStd.getId(), ProductStatus.ACTIVE, StoreCategoryGlobalMappingStatus.APPROVED, "Std Item");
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

    private static RSAKey generateRsaKey(String kid) throws Exception {
        KeyPairGenerator gen = KeyPairGenerator.getInstance("RSA");
        gen.initialize(2048);
        KeyPair kp = gen.generateKeyPair();
        return new RSAKey.Builder((RSAPublicKey) kp.getPublic())
                .privateKey((RSAPrivateKey) kp.getPrivate())
                .keyID(kid)
                .build();
    }

    private static String signJwt(String subject, String role, Instant expiresAt, RSAKey signingKey) throws Exception {
        JWTClaimsSet.Builder claims = new JWTClaimsSet.Builder()
                .subject(subject)
                .issuer("https://test-auth.nexus.local")
                .issueTime(new Date())
                .expirationTime(Date.from(expiresAt));
        if (role != null) {
            claims.claim("role", role);
        }
        SignedJWT jwt = new SignedJWT(
                new JWSHeader.Builder(JWSAlgorithm.RS256)
                        .type(JOSEObjectType.JWT)
                        .keyID(signingKey.getKeyID())
                        .build(),
                claims.build()
        );
        jwt.sign(new RSASSASigner(signingKey.toPrivateKey()));
        return jwt.serialize();
    }

    private static byte[] createMinimalDocx(boolean includeMacro) throws IOException {
        String contentTypes = """
                <?xml version="1.0" encoding="UTF-8"?>
                <Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
                  <Default Extension="xml" ContentType="application/xml"/>
                  <Override PartName="/word/document.xml"
                            ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
                </Types>
                """;
        String documentXml = """
                <?xml version="1.0" encoding="UTF-8"?>
                <w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
                  <w:body><w:p><w:r><w:t>E2E DOCX CV</w:t></w:r></w:p></w:body>
                </w:document>
                """;
        ByteArrayOutputStream baos = new ByteArrayOutputStream();
        try (ZipOutputStream zos = new ZipOutputStream(baos, StandardCharsets.UTF_8)) {
            zos.putNextEntry(new ZipEntry("[Content_Types].xml"));
            zos.write(contentTypes.getBytes(StandardCharsets.UTF_8));
            zos.closeEntry();
            zos.putNextEntry(new ZipEntry("word/document.xml"));
            zos.write(documentXml.getBytes(StandardCharsets.UTF_8));
            zos.closeEntry();
            if (includeMacro) {
                zos.putNextEntry(new ZipEntry("word/vbaProject.bin"));
                zos.write(new byte[]{1, 2, 3, 4});
                zos.closeEntry();
            }
        }
        return baos.toByteArray();
    }

    private static String sha256Hex(byte[] bytes) throws Exception {
        return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(bytes));
    }
}
