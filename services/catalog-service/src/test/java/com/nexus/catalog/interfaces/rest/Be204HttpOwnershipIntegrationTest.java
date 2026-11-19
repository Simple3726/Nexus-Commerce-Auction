package com.nexus.catalog.interfaces.rest;

import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.not;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.doAnswer;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.nexus.catalog.application.port.PrivateCvObjectNotFoundException;
import com.nexus.catalog.application.port.PrivateCvStorageService;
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
import java.io.ByteArrayInputStream;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.support.TransactionTemplate;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.MOCK)
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Testcontainers(disabledWithoutDocker = true)
class Be204HttpOwnershipIntegrationTest {

    private static final UUID V18_JOBS_ROOT_ID = UUID.fromString("a0000000-0000-4000-8000-000000000001");
    private static final UUID V18_PRIVATE_SALES_ROOT_ID = UUID.fromString("a0000000-0000-4000-8000-000000000003");
    private static final byte[] VALID_PDF =
            "%PDF-1.4\nConfidential Candidate Resume\n%%EOF\n".getBytes(StandardCharsets.US_ASCII);

    static {
        if (System.getProperty("api.version") == null && System.getenv("DOCKER_API_VERSION") == null) {
            System.setProperty("api.version", "1.44");
        }
    }

    @Container
    static final PostgreSQLContainer<?> postgres = new PostgreSQLContainer<>("postgres:16-alpine")
            .withInitScript("db/init/catalog_search_extensions.sql");

    @DynamicPropertySource
    static void configureProperties(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url", postgres::getJdbcUrl);
        registry.add("spring.datasource.username", postgres::getUsername);
        registry.add("spring.datasource.password", postgres::getPassword);
        registry.add("spring.flyway.create-schemas", () -> "true");
        registry.add("spring.flyway.default-schema", () -> "catalog_svc");
        registry.add("spring.flyway.schemas", () -> "catalog_svc");
        registry.add("spring.jpa.properties.hibernate.default_schema", () -> "catalog_svc");
        registry.add("nexus.outbox.relay-enabled", () -> "false");
    }

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private ProductJpaRepository productRepository;

    @Autowired
    private CategoryJpaRepository categoryRepository;

    @Autowired
    private StoreCategoryGlobalMappingJpaRepository mappingRepository;

    @Autowired
    private CategoryMappingRequestJpaRepository mappingRequestRepository;

    @Autowired
    private ProductCategoryMembershipJpaRepository membershipRepository;

    @Autowired
    private TransactionTemplate transactionTemplate;

    @MockBean
    private JwtDecoder jwtDecoder;

    @MockBean
    private PrivateCvStorageService privateCvStorage;

    private final Map<String, byte[]> fakeBucket = new ConcurrentHashMap<>();

    @BeforeEach
    void setUpFakeStorage() {
        fakeBucket.clear();
        doAnswer(inv -> {
            fakeBucket.put(inv.getArgument(0), inv.getArgument(1));
            return null;
        }).when(privateCvStorage).putPrivate(anyString(), any(byte[].class), anyString());
        when(privateCvStorage.openStream(anyString())).thenAnswer(inv -> {
            byte[] data = fakeBucket.get(inv.<String>getArgument(0));
            if (data == null) {
                throw new PrivateCvObjectNotFoundException("Not found");
            }
            return new ByteArrayInputStream(data);
        });
        doAnswer(inv -> {
            fakeBucket.remove(inv.<String>getArgument(0));
            return null;
        }).when(privateCvStorage).deleteQuietly(anyString());
    }

    @Test
    @DisplayName("Full HTTP -> SecurityConfig -> CatalogActorResolver -> R3 Service -> PostgreSQL 16 ownership & public product preservation")
    void endToEndHttpSecurityAndRealOwnership() throws Exception {
        UUID seller1 = UUID.randomUUID();
        UUID seller2 = UUID.randomUUID();
        UUID buyerA = UUID.randomUUID();
        UUID buyerB = UUID.randomUUID();
        UUID admin = UUID.randomUUID();

        when(jwtDecoder.decode("seller1")).thenReturn(jwt(seller1, "SELLER"));
        when(jwtDecoder.decode("seller2")).thenReturn(jwt(seller2, "SELLER"));
        when(jwtDecoder.decode("buyerA")).thenReturn(jwt(buyerA, "BUYER"));
        when(jwtDecoder.decode("buyerB")).thenReturn(jwt(buyerB, "BUYER"));
        when(jwtDecoder.decode("admin")).thenReturn(jwt(admin, "ADMIN"));

        ProductJpaEntity jobProduct = createVerticalProduct(seller1, V18_JOBS_ROOT_ID, "Staff Java Architect");
        ProductJpaEntity conciergeProduct = createVerticalProduct(seller1, V18_PRIVATE_SALES_ROOT_ID, "Rare Tourbillon");

        // 1. Public GET /api/v1/products/{id} MUST still be accessible anonymously after SecurityConfig changes
        mockMvc.perform(get("/api/v1/products/{id}", jobProduct.getId()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true));

        // 2. Anonymous POST to BE2-04 product sub-routes MUST return 401 (never shadowed by public GET matcher)
        mockMvc.perform(post("/api/v1/products/{id}/apply", jobProduct.getId())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(post("/api/v1/products/{id}/concierge-requests", conciergeProduct.getId())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isUnauthorized());

        // 3. Buyer A uploads two CVs (1 attached, 1 left UPLOADED)
        String uploadJson1 = mockMvc.perform(multipart("/api/v1/job-applications/cv/upload")
                        .file(new MockMultipartFile("file", "cv-a1.pdf", "application/pdf", VALID_PDF))
                        .header("Authorization", "Bearer buyerA"))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        UUID cv1Id = UUID.fromString(objectMapper.readTree(uploadJson1).at("/data/cvFileId").asText());

        String uploadJson2 = mockMvc.perform(multipart("/api/v1/job-applications/cv/upload")
                        .file(new MockMultipartFile("file", "cv-a2.pdf", "application/pdf", VALID_PDF))
                        .header("Authorization", "Bearer buyerA"))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        UUID unattachedCvId = UUID.fromString(objectMapper.readTree(uploadJson2).at("/data/cvFileId").asText());

        // Seller 1 CANNOT read Buyer A's unattached UPLOADED CV via API 14b (403 CAT_CV_ACCESS_DENIED)
        mockMvc.perform(get("/api/v1/job-applications/cv/{cvFileId}", unattachedCvId)
                        .header("Authorization", "Bearer seller1"))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.error.code").value("CAT_CV_ACCESS_DENIED"));

        // 4. Buyer A submits application with cv1Id
        String applyPayload = """
                {
                  "fullName": "Buyer A",
                  "email": "buyera@nexus.vn",
                  "phone": "+84901234567",
                  "cvFileId": "%s",
                  "coverLetter": "Excited to join!"
                }
                """.formatted(cv1Id);
        String appJson = mockMvc.perform(post("/api/v1/products/{id}/apply", jobProduct.getId())
                        .header("Authorization", "Bearer buyerA")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(applyPayload))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.data.status").value("PENDING"))
                .andReturn().getResponse().getContentAsString();
        JsonNode appNode = objectMapper.readTree(appJson).at("/data");
        UUID appId = UUID.fromString(appNode.get("id").asText());

        // 5. Real DB-backed ownership checks: Buyer B & unrelated Seller 2 are blocked (403)
        mockMvc.perform(get("/api/v1/job-applications/{id}", appId)
                        .header("Authorization", "Bearer buyerB"))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.error.code").value("CAT_JOB_APPLICATION_ACCESS_DENIED"));

        mockMvc.perform(get("/api/v1/job-applications/{id}", appId)
                        .header("Authorization", "Bearer seller2"))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.error.code").value("CAT_JOB_APPLICATION_ACCESS_DENIED"));

        mockMvc.perform(get("/api/v1/seller/products/{id}/job-applications", jobProduct.getId())
                        .header("Authorization", "Bearer seller2"))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.error.code").value("CAT_UNAUTHORIZED_ACCESS"));

        mockMvc.perform(get("/api/v1/job-applications/{id}/cv", appId)
                        .header("Authorization", "Bearer seller2"))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.error.code").value("CAT_CV_ACCESS_DENIED"));

        mockMvc.perform(get("/api/v1/job-applications/cv/{cvFileId}", cv1Id)
                        .header("Authorization", "Bearer seller2"))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.error.code").value("CAT_CV_ACCESS_DENIED"));

        // Seller 1 Owner & Admin CAN view application and stream attached CV with hardened headers
        mockMvc.perform(get("/api/v1/seller/products/{id}/job-applications", jobProduct.getId())
                        .header("Authorization", "Bearer seller1"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.items[0].id").value(appId.toString()));

        mockMvc.perform(get("/api/v1/job-applications/{id}/cv", appId)
                        .header("Authorization", "Bearer seller1"))
                .andExpect(status().isOk())
                .andExpect(header().string("X-Content-Type-Options", "nosniff"))
                .andExpect(header().string("Content-Security-Policy", "default-src 'none'; sandbox"))
                .andExpect(header().string("Content-Disposition", containsString("attachment")))
                .andExpect(header().string("Content-Disposition", not(containsString("cv/"))))
                .andExpect(content().bytes(VALID_PDF));

        mockMvc.perform(get("/api/v1/job-applications/{id}", appId)
                        .header("Authorization", "Bearer admin"))
                .andExpect(status().isOk());

        // 6. Private Concierge E2E ownership & PRIVATE_SALES NDA check
        String conciergePayload = """
                {
                  "fullName": "Buyer A",
                  "phone": "+84908887777",
                  "email": "buyera@nexus.vn",
                  "contactMethod": "WHATSAPP_SIGNAL",
                  "budgetRange": "500K_1M_USD",
                  "ndaAccepted": true,
                  "notes": "Vault inquiry"
                }
                """;
        String conciergeJson = mockMvc.perform(post("/api/v1/products/{id}/concierge-requests", conciergeProduct.getId())
                        .header("Authorization", "Bearer buyerA")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(conciergePayload))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.data.status").value("NEW"))
                .andReturn().getResponse().getContentAsString();
        UUID reqId = UUID.fromString(objectMapper.readTree(conciergeJson).at("/data/id").asText());

        mockMvc.perform(get("/api/v1/concierge-requests/{id}", reqId)
                        .header("Authorization", "Bearer buyerB"))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.error.code").value("CAT_CONCIERGE_REQUEST_ACCESS_DENIED"));
        mockMvc.perform(get("/api/v1/concierge-requests/{id}", reqId)
                        .header("Authorization", "Bearer seller2"))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.error.code").value("CAT_CONCIERGE_REQUEST_ACCESS_DENIED"));
        mockMvc.perform(get("/api/v1/concierge-requests/{id}", reqId)
                        .header("Authorization", "Bearer seller1"))
                .andExpect(status().isOk());
    }

    private ProductJpaEntity createVerticalProduct(UUID sellerId, UUID globalRootId, String namePrefix) {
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
                    .reviewReason("Approved R4 integration test")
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
            mapping.setReviewReason("Approved R4 integration test");
            mappingRepository.saveAndFlush(mapping);

            ProductJpaEntity product = productRepository.saveAndFlush(ProductJpaEntity.builder()
                    .categoryId(savedStore.getId())
                    .sellerId(sellerId)
                    .name(namePrefix + " " + UUID.randomUUID())
                    .description("Vertical listing")
                    .condition(ProductCondition.NEW)
                    .displayPrice(new BigDecimal("10000.00"))
                    .currency("VND")
                    .status(ProductStatus.ACTIVE)
                    .build());

            membershipRepository.saveAndFlush(ProductCategoryMembershipJpaEntity.builder()
                    .id(new ProductCategoryMembershipId(product.getId(), savedStore.getId()))
                    .build());

            return product;
        });
    }

    private static Jwt jwt(UUID userId, String role) {
        Instant now = Instant.now();
        return Jwt.withTokenValue("mock-jwt-token")
                .header("alg", "RS256")
                .claim("sub", userId.toString())
                .claim("role", role)
                .issuedAt(now)
                .expiresAt(now.plusSeconds(3600))
                .build();
    }
}
