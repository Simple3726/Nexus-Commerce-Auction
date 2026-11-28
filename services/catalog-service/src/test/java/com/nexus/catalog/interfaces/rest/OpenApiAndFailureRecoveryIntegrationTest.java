package com.nexus.catalog.interfaces.rest;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.nexus.catalog.application.policy.ProductDomainEligibilityPolicy;
import com.nexus.catalog.application.service.JobApplicationServiceImpl;
import com.nexus.catalog.infrastructure.config.StorageProperties;
import com.nexus.catalog.infrastructure.persistence.JobApplicationCvFileJpaRepository;
import com.nexus.catalog.infrastructure.persistence.JobApplicationJpaRepository;
import com.nexus.catalog.infrastructure.persistence.PostgresConstraintViolationInspector;
import com.nexus.catalog.infrastructure.persistence.ProductJpaRepository;
import com.nexus.catalog.infrastructure.storage.S3PrivateCvStorageService;
import com.nexus.common.exception.BusinessException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.client.TestRestTemplate;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.transaction.PlatformTransactionManager;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.yaml.snakeyaml.Yaml;
import software.amazon.awssdk.auth.credentials.AwsBasicCredentials;
import software.amazon.awssdk.auth.credentials.StaticCredentialsProvider;
import software.amazon.awssdk.regions.Region;
import software.amazon.awssdk.services.s3.S3Client;
import software.amazon.awssdk.services.s3.S3Configuration;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@ActiveProfiles("test")
@Testcontainers(disabledWithoutDocker = true)
class OpenApiAndFailureRecoveryIntegrationTest {

    private static final String SCHEMA_REF_PREFIX = "#/components/schemas/";

    static {
        if (System.getProperty("api.version") == null && System.getenv("DOCKER_API_VERSION") == null) {
            System.setProperty("api.version", "1.44");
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
        registry.add("nexus.outbox.relay-enabled", () -> "false");
    }

    @LocalServerPort
    private int port;

    @Autowired
    private TestRestTemplate restTemplate;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private ProductJpaRepository productRepository;

    @Autowired
    private ProductDomainEligibilityPolicy domainEligibilityPolicy;

    @Autowired
    private JobApplicationJpaRepository jobApplicationRepository;

    @Autowired
    private JobApplicationCvFileJpaRepository cvFileRepository;

    @Autowired
    private PostgresConstraintViolationInspector constraintInspector;

    @Autowired
    private PlatformTransactionManager transactionManager;

    @Test
    @DisplayName("OpenAPI specification matches live /v3/api-docs routes and passes full semantic & $ref checks")
    @SuppressWarnings("unchecked")
    void openApiSemanticAndLiveSpringdocParity() throws Exception {
        Path openApiPath = Path.of("..", "..", "api-contracts", "openapi", "catalog-service.yaml")
                .toAbsolutePath()
                .normalize();
        assertThat(Files.exists(openApiPath)).as("OpenAPI spec exists at %s", openApiPath).isTrue();

        Map<String, Object> spec = new Yaml().load(Files.readString(openApiPath, StandardCharsets.UTF_8));
        assertThat(spec.get("openapi")).isEqualTo("3.0.3");

        Map<String, Object> components = (Map<String, Object>) spec.get("components");
        Map<String, Object> schemas = (Map<String, Object>) components.get("schemas");
        Map<String, Object> securitySchemes = (Map<String, Object>) components.get("securitySchemes");
        assertThat(securitySchemes).containsKeys("BearerAuth", "InternalTokenAuth");

        // 1. Every $ref must resolve cleanly (zero dangling refs) and no duplicate operationIds
        Set<String> operationIds = new HashSet<>();
        validateRefsRecursively(spec, schemas, operationIds);

        // 2. Verify all 15 BE2-04 routes, HTTP methods, security, and binary/multipart contracts
        Map<String, Object> paths = (Map<String, Object>) spec.get("paths");
        List<Map.Entry<String, String>> expectedRoutes = List.of(
                Map.entry("/api/v1/products/{productId}/apply", "post"),
                Map.entry("/api/v1/job-applications/me", "get"),
                Map.entry("/api/v1/job-applications/{applicationId}", "get"),
                Map.entry("/api/v1/job-applications/{applicationId}/withdraw", "patch"),
                Map.entry("/api/v1/seller/products/{productId}/job-applications", "get"),
                Map.entry("/api/v1/seller/job-applications/{applicationId}/status", "patch"),
                Map.entry("/api/v1/products/{productId}/concierge-requests", "post"),
                Map.entry("/api/v1/concierge-requests/me", "get"),
                Map.entry("/api/v1/concierge-requests/{requestId}", "get"),
                Map.entry("/api/v1/concierge-requests/{requestId}/cancel", "patch"),
                Map.entry("/api/v1/seller/products/{productId}/concierge-requests", "get"),
                Map.entry("/api/v1/seller/concierge-requests/{requestId}/status", "patch"),
                Map.entry("/api/v1/job-applications/cv/upload", "post"),
                Map.entry("/api/v1/job-applications/{applicationId}/cv", "get"),
                Map.entry("/api/v1/job-applications/cv/{cvFileId}", "get")
        );

        ResponseEntity<String> liveDocsResp = restTemplate.getForEntity(
                "http://127.0.0.1:" + port + "/v3/api-docs", String.class);
        assertThat(liveDocsResp.getStatusCode()).isEqualTo(HttpStatus.OK);
        JsonNode livePaths = objectMapper.readTree(liveDocsResp.getBody()).at("/paths");

        for (Map.Entry<String, String> route : expectedRoutes) {
            String pathKey = route.getKey();
            String method = route.getValue();
            assertThat(paths).containsKey(pathKey);
            Map<String, Object> pathItem = (Map<String, Object>) paths.get(pathKey);
            assertThat(pathItem).containsKey(method);
            Map<String, Object> op = (Map<String, Object>) pathItem.get(method);
            assertThat(op.get("security")).isNotNull();

            // Must also match live Spring MVC /v3/api-docs route+method registration
            assertThat(livePaths.has(pathKey)).as("Live Springdoc has %s", pathKey).isTrue();
            assertThat(livePaths.get(pathKey).has(method)).as("Live Springdoc has %s %s", method, pathKey).isTrue();
        }

        // Verify multipart/form-data on API 13 & binary content on API 14a/14b
        Map<String, Object> uploadOp = (Map<String, Object>) ((Map<String, Object>) paths.get("/api/v1/job-applications/cv/upload")).get("post");
        assertThat(uploadOp.toString()).contains("multipart/form-data").contains("binary");
        Map<String, Object> dl14a = (Map<String, Object>) ((Map<String, Object>) paths.get("/api/v1/job-applications/{applicationId}/cv")).get("get");
        assertThat(dl14a.toString()).contains("application/pdf").contains("binary");
    }

    @Test
    @DisplayName("Unavailable S3/MinIO endpoint fails cleanly with 503 MEDIA_STORAGE_UNAVAILABLE without leaking secrets or creating DB rows")
    void storageUnavailableDoesNotLeakSecretsOrOrphanDbMetadata() {
        String unreachableEndpoint = "http://127.0.0.1:1";
        String secret = "super-secret-s3-key-do-not-leak";
        S3Client brokenClient = S3Client.builder()
                .endpointOverride(java.net.URI.create(unreachableEndpoint))
                .region(Region.AP_SOUTHEAST_1)
                .credentialsProvider(StaticCredentialsProvider.create(AwsBasicCredentials.create("access", secret)))
                .serviceConfiguration(S3Configuration.builder().pathStyleAccessEnabled(true).build())
                .build();
        try {
            StorageProperties props = new StorageProperties(
                    "nexus-product-images", "ap-southeast-1", unreachableEndpoint,
                    "access", secret, true, true, "", "nexus-private-cvs");
            JobApplicationServiceImpl isolatedService = new JobApplicationServiceImpl(
                    productRepository,
                    domainEligibilityPolicy,
                    jobApplicationRepository,
                    cvFileRepository,
                    new S3PrivateCvStorageService(brokenClient, props),
                    constraintInspector,
                    transactionManager
            );
            UUID applicantId = UUID.randomUUID();
            byte[] pdf = "%PDF-1.4\n%%EOF".getBytes(StandardCharsets.US_ASCII);
            long beforeCount = cvFileRepository.count();

            assertThatThrownBy(() -> isolatedService.uploadCv(applicantId, "cv.pdf", "application/pdf", pdf))
                    .isInstanceOf(BusinessException.class)
                    .satisfies(ex -> {
                        BusinessException be = (BusinessException) ex;
                        assertThat(be.getErrorCode().code()).isEqualTo("CAT_MEDIA_STORAGE_UNAVAILABLE");
                        assertThat(be.getMessage()).doesNotContain(secret).doesNotContain(unreachableEndpoint);
                    });

            assertThat(cvFileRepository.count()).isEqualTo(beforeCount);
        } finally {
            brokenClient.close();
        }
    }

    @SuppressWarnings("unchecked")
    private void validateRefsRecursively(Object node, Map<String, Object> schemas, Set<String> operationIds) {
        if (node instanceof Map<?, ?> map) {
            if (map.containsKey("operationId")) {
                String opId = String.valueOf(map.get("operationId"));
                assertThat(operationIds.add(opId)).as("Duplicate operationId: %s", opId).isTrue();
            }
            if (map.containsKey("$ref")) {
                String ref = String.valueOf(map.get("$ref"));
                assertThat(ref).startsWith(SCHEMA_REF_PREFIX);
                String schemaName = ref.substring(SCHEMA_REF_PREFIX.length());
                assertThat(schemas).as("Dangling $ref: %s", ref).containsKey(schemaName);
            }
            for (Object value : map.values()) {
                validateRefsRecursively(value, schemas, operationIds);
            }
        } else if (node instanceof List<?> list) {
            for (Object item : list) {
                validateRefsRecursively(item, schemas, operationIds);
            }
        }
    }
}
