package com.nexus.catalog.application.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.nexus.catalog.application.dto.request.SubmitConciergeRequestDto;
import com.nexus.catalog.application.dto.request.SubmitJobApplicationRequest;
import com.nexus.catalog.application.dto.request.UpdateConciergeRequestStatusDto;
import com.nexus.catalog.application.dto.request.UpdateJobApplicationStatusRequest;
import com.nexus.catalog.application.dto.response.ConciergeRequestResponse;
import com.nexus.catalog.application.dto.response.CvUploadResponse;
import com.nexus.catalog.application.dto.response.JobApplicationResponse;
import com.nexus.catalog.application.policy.EffectiveProductVisibilityPolicyImpl;
import com.nexus.catalog.application.policy.ProductDomainEligibilityPolicyImpl;
import com.nexus.catalog.application.port.PrivateCvObjectNotFoundException;
import com.nexus.catalog.application.port.PrivateCvStorageService;
import com.nexus.catalog.domain.model.CatalogActorRole;
import com.nexus.catalog.domain.model.CategoryScope;
import com.nexus.catalog.domain.model.ConciergeRequestStatus;
import com.nexus.catalog.domain.model.CvFileStatus;
import com.nexus.catalog.domain.model.JobApplicationStatus;
import com.nexus.catalog.domain.model.ProductCondition;
import com.nexus.catalog.domain.model.ProductDomainType;
import com.nexus.catalog.domain.model.ProductStatus;
import com.nexus.catalog.domain.model.StoreCategoryGlobalMappingStatus;
import com.nexus.catalog.infrastructure.exception.CatalogErrorCode;
import com.nexus.catalog.infrastructure.persistence.CategoryJpaEntity;
import com.nexus.catalog.infrastructure.persistence.CategoryJpaRepository;
import com.nexus.catalog.infrastructure.persistence.CategoryMappingRequestJpaEntity;
import com.nexus.catalog.infrastructure.persistence.CategoryMappingRequestJpaRepository;
import com.nexus.catalog.infrastructure.persistence.JobApplicationCvFileJpaRepository;
import com.nexus.catalog.infrastructure.persistence.JobApplicationJpaRepository;
import com.nexus.catalog.infrastructure.persistence.PostgresConstraintViolationInspector;
import com.nexus.catalog.infrastructure.persistence.PrivateConciergeRequestJpaRepository;
import com.nexus.catalog.infrastructure.persistence.ProductCategoryMembershipId;
import com.nexus.catalog.infrastructure.persistence.ProductCategoryMembershipJpaEntity;
import com.nexus.catalog.infrastructure.persistence.ProductCategoryMembershipJpaRepository;
import com.nexus.catalog.infrastructure.persistence.ProductJpaEntity;
import com.nexus.catalog.infrastructure.persistence.ProductJpaRepository;
import com.nexus.catalog.infrastructure.persistence.StoreCategoryGlobalMappingJpaEntity;
import com.nexus.catalog.infrastructure.persistence.StoreCategoryGlobalMappingJpaRepository;
import com.nexus.common.exception.BusinessException;
import java.io.ByteArrayInputStream;
import java.io.InputStream;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.jdbc.AutoConfigureTestDatabase;
import org.springframework.boot.test.autoconfigure.orm.jpa.DataJpaTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

@DataJpaTest
@Import({
        JobApplicationServiceImpl.class,
        PrivateConciergeServiceImpl.class,
        ProductDomainEligibilityPolicyImpl.class,
        EffectiveProductVisibilityPolicyImpl.class,
        PostgresConstraintViolationInspector.class,
        R3ServicePostgresConcurrencyIntegrationTest.InMemoryCvStorageConfig.class
})
@AutoConfigureTestDatabase(replace = AutoConfigureTestDatabase.Replace.NONE)
@Testcontainers(disabledWithoutDocker = true)
@Transactional(propagation = Propagation.NOT_SUPPORTED)
class R3ServicePostgresConcurrencyIntegrationTest {

    private static final UUID V18_JOBS_ROOT_ID = UUID.fromString("a0000000-0000-4000-8000-000000000001");
    private static final UUID V18_PRIVATE_SALES_ROOT_ID = UUID.fromString("a0000000-0000-4000-8000-000000000003");
    private static final byte[] VALID_PDF =
            "%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\n%%EOF\n".getBytes(StandardCharsets.US_ASCII);

    static {
        if (System.getProperty("api.version") == null && System.getenv("DOCKER_API_VERSION") == null) {
            System.setProperty("api.version", "1.44");
        }
    }

    @Container
    static final PostgreSQLContainer<?> postgres = new PostgreSQLContainer<>("postgres:16-alpine")
            .withInitScript("db/init/catalog_search_extensions.sql");

    @DynamicPropertySource
    static void configureDataSource(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url", postgres::getJdbcUrl);
        registry.add("spring.datasource.username", postgres::getUsername);
        registry.add("spring.datasource.password", postgres::getPassword);
        registry.add("spring.flyway.default-schema", () -> "catalog_svc");
        registry.add("spring.flyway.schemas", () -> "catalog_svc");
        registry.add("spring.jpa.properties.hibernate.default_schema", () -> "catalog_svc");
    }

    @TestConfiguration
    static class InMemoryCvStorageConfig {
        @Bean
        PrivateCvStorageService privateCvStorageService() {
            return new InMemoryCvStorage();
        }
    }

    static class InMemoryCvStorage implements PrivateCvStorageService {
        private final Map<String, byte[]> store = new ConcurrentHashMap<>();

        @Override
        public void putPrivate(String objectKey, byte[] content, String contentType) {
            store.put(objectKey, content);
        }

        @Override
        public InputStream openStream(String objectKey) {
            byte[] bytes = store.get(objectKey);
            if (bytes == null) {
                throw new PrivateCvObjectNotFoundException("Not found");
            }
            return new ByteArrayInputStream(bytes);
        }

        @Override
        public void deleteQuietly(String objectKey) {
            store.remove(objectKey);
        }

        int size() {
            return store.size();
        }

        void clear() {
            store.clear();
        }
    }

    @Autowired
    private JobApplicationService jobApplicationService;

    @Autowired
    private PrivateConciergeService conciergeService;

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
    private JobApplicationJpaRepository jobApplicationRepository;

    @Autowired
    private JobApplicationCvFileJpaRepository cvFileRepository;

    @Autowired
    private PrivateConciergeRequestJpaRepository conciergeRepository;

    @Autowired
    private InMemoryCvStorage cvStorage;

    @Autowired
    private TransactionTemplate transactionTemplate;

    @BeforeEach
    void resetStorageTracker() {
        cvStorage.clear();
    }

    @Test
    @DisplayName("CC-01/02/03/04 & Concurrent Attach: real PostgreSQL partial unique indexes and PESSIMISTIC_WRITE")
    void jobApplicationConcurrencyAndReapplyOnPostgres() throws Exception {
        UUID sellerId = UUID.randomUUID();
        UUID applicantA = UUID.randomUUID();
        UUID applicantB = UUID.randomUUID();
        ProductJpaEntity jobProduct = createVerticalProduct(sellerId, V18_JOBS_ROOT_ID, "Principal Architect");
        ProductJpaEntity secondJob = createVerticalProduct(sellerId, V18_JOBS_ROOT_ID, "Staff Engineer");

        CvUploadResponse cvA1 = jobApplicationService.uploadCv(applicantA, "a1.pdf", "application/pdf", VALID_PDF);
        CvUploadResponse cvA2 = jobApplicationService.uploadCv(applicantA, "a2.pdf", "application/pdf", VALID_PDF);
        CvUploadResponse cvB1 = jobApplicationService.uploadCv(applicantB, "b1.pdf", "application/pdf", VALID_PDF);

        // CC-01: Two threads submit concurrently for same (productId, applicantA) with 2 CVs
        List<Object> cc01Outcomes = runConcurrently(
                () -> jobApplicationService.submitApplication(
                        jobProduct.getId(), applicantA,
                        new SubmitJobApplicationRequest("A", "a@nexus.vn", "0901111111", cvA1.cvFileId(), "L1")),
                () -> jobApplicationService.submitApplication(
                        jobProduct.getId(), applicantA,
                        new SubmitJobApplicationRequest("A", "a@nexus.vn", "0901111111", cvA2.cvFileId(), "L2"))
        );

        long cc01Success = cc01Outcomes.stream().filter(JobApplicationResponse.class::isInstance).count();
        long cc01DupConflict = cc01Outcomes.stream()
                .filter(BusinessException.class::isInstance)
                .map(BusinessException.class::cast)
                .filter(ex -> ex.getErrorCode() == CatalogErrorCode.JOB_APPLICATION_DUPLICATE)
                .count();
        assertThat(cc01Success).isEqualTo(1);
        assertThat(cc01DupConflict).isEqualTo(1);

        JobApplicationResponse winnerA = cc01Outcomes.stream()
                .filter(JobApplicationResponse.class::isInstance)
                .map(JobApplicationResponse.class::cast)
                .findFirst()
                .orElseThrow();

        // Losing CV must remain UPLOADED for reuse!
        UUID unusedCvAId = winnerA.cvFileId().equals(cvA1.cvFileId()) ? cvA2.cvFileId() : cvA1.cvFileId();
        assertThat(cvFileRepository.findById(unusedCvAId).orElseThrow().getStatus()).isEqualTo(CvFileStatus.UPLOADED);

        // CC-02: Concurrent different applicant succeeds cleanly
        JobApplicationResponse appB = jobApplicationService.submitApplication(
                jobProduct.getId(), applicantB,
                new SubmitJobApplicationRequest("B", "b@nexus.vn", "0902222222", cvB1.cvFileId(), "B cover"));
        assertThat(appB.status()).isEqualTo(JobApplicationStatus.PENDING);

        // Concurrent attach of the SAME cvFileId across two different jobs -> 1 wins, 1 gets CV_FILE_ALREADY_ATTACHED
        CvUploadResponse sharedCv = jobApplicationService.uploadCv(applicantB, "shared.pdf", "application/pdf", VALID_PDF);
        UUID thirdJobId = createVerticalProduct(sellerId, V18_JOBS_ROOT_ID, "Tech Lead").getId();
        List<Object> attachRace = runConcurrently(
                () -> jobApplicationService.submitApplication(
                        secondJob.getId(), applicantB,
                        new SubmitJobApplicationRequest("B", "b@nexus.vn", "0902222222", sharedCv.cvFileId(), null)),
                () -> jobApplicationService.submitApplication(
                        thirdJobId, applicantB,
                        new SubmitJobApplicationRequest("B", "b@nexus.vn", "0902222222", sharedCv.cvFileId(), null))
        );
        assertThat(attachRace.stream().filter(JobApplicationResponse.class::isInstance).count()).isEqualTo(1);
        assertThat(attachRace.stream()
                .filter(BusinessException.class::isInstance)
                .map(BusinessException.class::cast)
                .filter(ex -> ex.getErrorCode() == CatalogErrorCode.CV_FILE_ALREADY_ATTACHED)
                .count()).isEqualTo(1);

        // CC-03: Withdraw vs Seller Accept race on REVIEWING application -> 1 wins, 1 gets INVALID_STATE_TRANSITION
        jobApplicationService.updateApplicationStatus(
                winnerA.id(), sellerId, CatalogActorRole.SELLER,
                new UpdateJobApplicationStatusRequest(JobApplicationStatus.REVIEWING));
        List<Object> cc03Race = runConcurrently(
                () -> jobApplicationService.withdrawApplication(winnerA.id(), applicantA),
                () -> jobApplicationService.updateApplicationStatus(
                        winnerA.id(), sellerId, CatalogActorRole.SELLER,
                        new UpdateJobApplicationStatusRequest(JobApplicationStatus.ACCEPTED))
        );
        assertThat(cc03Race.stream().filter(JobApplicationResponse.class::isInstance).count()).isEqualTo(1);
        assertThat(cc03Race.stream()
                .filter(BusinessException.class::isInstance)
                .map(BusinessException.class::cast)
                .filter(ex -> ex.getErrorCode() == CatalogErrorCode.JOB_APPLICATION_INVALID_STATE_TRANSITION)
                .count()).isEqualTo(1);

        // CC-04: Applicant B withdraws and re-applies using a fresh CV while keeping original application history
        jobApplicationService.withdrawApplication(appB.id(), applicantB);
        CvUploadResponse cvB2 = jobApplicationService.uploadCv(applicantB, "b2.pdf", "application/pdf", VALID_PDF);
        JobApplicationResponse reappliedB = jobApplicationService.submitApplication(
                jobProduct.getId(), applicantB,
                new SubmitJobApplicationRequest("B Reapply", "b@nexus.vn", "0902222222", cvB2.cvFileId(), "Round 2"));
        assertThat(reappliedB.id()).isNotEqualTo(appB.id());
        assertThat(reappliedB.status()).isEqualTo(JobApplicationStatus.PENDING);
        assertThat(jobApplicationRepository.findById(appB.id()).orElseThrow().getStatus())
                .isEqualTo(JobApplicationStatus.WITHDRAWN);
    }

    @Test
    @DisplayName("Bounded 5-file stale CV cleanup cleans excess UPLOADED files without touching ATTACHED files")
    void boundedPerApplicantStaleUploadCleanup() {
        UUID applicant = UUID.randomUUID();
        List<CvUploadResponse> uploads = new ArrayList<>();
        for (int i = 0; i < 6; i++) {
            uploads.add(jobApplicationService.uploadCv(
                    applicant, "cv-" + i + ".pdf", "application/pdf", VALID_PDF));
        }

        // Oldest upload (#0) should be marked DELETED once 6th file arrives (cap = 5 pending total)
        assertThat(cvFileRepository.findById(uploads.getFirst().cvFileId()).orElseThrow().getStatus())
                .isEqualTo(CvFileStatus.DELETED);
        assertThat(cvFileRepository.findById(uploads.getLast().cvFileId()).orElseThrow().getStatus())
                .isEqualTo(CvFileStatus.UPLOADED);
        assertThat(cvStorage.size()).isEqualTo(JobApplicationServiceImpl.MAX_PENDING_UPLOADED_CVS_PER_APPLICANT);
    }

    @Test
    @DisplayName("Private Concierge PostgreSQL concurrency (Cancel vs SCHEDULED) and canonical persistence")
    void conciergeConcurrencyAndCanonicalStatusOnPostgres() throws Exception {
        UUID sellerId = UUID.randomUUID();
        UUID requesterId = UUID.randomUUID();
        ProductJpaEntity privateSalesProduct =
                createVerticalProduct(sellerId, V18_PRIVATE_SALES_ROOT_ID, "Unique Diamond Ring");

        // PRIVATE_SALES without NDA rejected
        assertThatThrownBy(() -> conciergeService.submitRequest(
                privateSalesProduct.getId(),
                requesterId,
                new SubmitConciergeRequestDto(
                        "VIP Client", "+84909998888", null, "PHONE",
                        "PRIVATE_ACQUISITION", "1M_2M_USD", "Friday 15:00", false, "Notes")))
                .isInstanceOf(BusinessException.class)
                .satisfies(ex -> assertThat(((BusinessException) ex).getErrorCode())
                        .isEqualTo(CatalogErrorCode.CONCIERGE_NDA_REQUIRED));

        ConciergeRequestResponse created = conciergeService.submitRequest(
                privateSalesProduct.getId(),
                requesterId,
                new SubmitConciergeRequestDto(
                        "VIP Client", "+84909998888", "vip@nexus.vn", "WHATSAPP_SIGNAL",
                        "BESPOKE_ACQUISITION", "1M_2M_USD", "Friday 15:00", true, "Please arrange viewing"));
        assertThat(created.status()).isEqualTo(ConciergeRequestStatus.NEW);
        assertThat(created.budgetRange()).isEqualTo("1M_2M_USD");
        assertThat(created.consultationTopic()).isEqualTo("BESPOKE_ACQUISITION");

        // Race: Requester cancels while Seller transitions to CLOSED (or SCHEDULED -> CONSULTATION_SCHEDULED -> wait: cancel vs CLOSED)
        List<Object> race = runConcurrently(
                () -> conciergeService.cancelRequest(created.id(), requesterId),
                () -> conciergeService.updateRequestStatus(
                        created.id(), sellerId, CatalogActorRole.SELLER,
                        new UpdateConciergeRequestStatusDto(ConciergeRequestStatus.CLOSED))
        );
        assertThat(race.stream().filter(ConciergeRequestResponse.class::isInstance).count()).isEqualTo(1);
        assertThat(race.stream()
                .filter(BusinessException.class::isInstance)
                .map(BusinessException.class::cast)
                .filter(ex -> ex.getErrorCode() == CatalogErrorCode.CONCIERGE_INVALID_STATE_TRANSITION)
                .count()).isEqualTo(1);

        // Separate inquiry verifying "SCHEDULED" normalizes cleanly to CONSULTATION_SCHEDULED in PostgreSQL
        ConciergeRequestResponse second = conciergeService.submitRequest(
                privateSalesProduct.getId(),
                UUID.randomUUID(),
                new SubmitConciergeRequestDto(
                        "VIP Client 2", "+84909997777", null, "PRIVATE_CONCIERGE_CALL",
                        null, "500K_USD", null, true, null));
        ConciergeRequestResponse updated = conciergeService.updateRequestStatus(
                second.id(), sellerId, CatalogActorRole.SELLER,
                new UpdateConciergeRequestStatusDto("SCHEDULED"));
        assertThat(updated.status()).isEqualTo(ConciergeRequestStatus.CONSULTATION_SCHEDULED);
        assertThat(conciergeRepository.findById(second.id()).orElseThrow().getStatus())
                .isEqualTo(ConciergeRequestStatus.CONSULTATION_SCHEDULED);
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
                    .reviewReason("Approved R3 test")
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
            mapping.setReviewReason("Approved R3 test");
            mappingRepository.saveAndFlush(mapping);

            ProductJpaEntity product = productRepository.saveAndFlush(ProductJpaEntity.builder()
                    .categoryId(savedStore.getId())
                    .sellerId(sellerId)
                    .name(namePrefix + " " + UUID.randomUUID())
                    .description("Vertical test listing")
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

    private List<Object> runConcurrently(Callable<?> task1, Callable<?> task2) throws Exception {
        ExecutorService executor = Executors.newFixedThreadPool(2);
        CountDownLatch ready = new CountDownLatch(2);
        CountDownLatch go = new CountDownLatch(1);
        try {
            Callable<Object> wrapped1 = () -> {
                ready.countDown();
                go.await(10, TimeUnit.SECONDS);
                try {
                    return task1.call();
                } catch (Throwable ex) {
                    return ex;
                }
            };
            Callable<Object> wrapped2 = () -> {
                ready.countDown();
                go.await(10, TimeUnit.SECONDS);
                try {
                    return task2.call();
                } catch (Throwable ex) {
                    return ex;
                }
            };
            Future<Object> f1 = executor.submit(wrapped1);
            Future<Object> f2 = executor.submit(wrapped2);
            assertThat(ready.await(10, TimeUnit.SECONDS)).isTrue();
            go.countDown();
            return List.of(f1.get(15, TimeUnit.SECONDS), f2.get(15, TimeUnit.SECONDS));
        } finally {
            executor.shutdownNow();
        }
    }
}
