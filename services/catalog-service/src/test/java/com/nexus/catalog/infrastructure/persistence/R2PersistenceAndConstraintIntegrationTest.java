package com.nexus.catalog.infrastructure.persistence;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.nexus.catalog.application.policy.EffectiveProductVisibilityPolicy;
import com.nexus.catalog.application.policy.EffectiveProductVisibilityPolicyImpl;
import com.nexus.catalog.application.policy.ProductDomainEligibilityPolicy;
import com.nexus.catalog.application.policy.ProductDomainEligibilityPolicyImpl;
import com.nexus.catalog.domain.model.CategoryScope;
import com.nexus.catalog.domain.model.ConciergeRequestStatus;
import com.nexus.catalog.domain.model.CvFileStatus;
import com.nexus.catalog.domain.model.JobApplicationStatus;
import com.nexus.catalog.domain.model.ProductCondition;
import com.nexus.catalog.domain.model.ProductDomainType;
import com.nexus.catalog.domain.model.ProductStatus;
import com.nexus.catalog.domain.model.StoreCategoryGlobalMappingStatus;
import com.nexus.catalog.infrastructure.exception.CatalogErrorCode;
import com.nexus.common.exception.BusinessException;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.jdbc.AutoConfigureTestDatabase;
import org.springframework.boot.test.autoconfigure.orm.jpa.DataJpaTest;
import org.springframework.context.annotation.Import;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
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
        PostgresConstraintViolationInspector.class,
        ProductDomainEligibilityPolicyImpl.class,
        EffectiveProductVisibilityPolicyImpl.class
})
@AutoConfigureTestDatabase(replace = AutoConfigureTestDatabase.Replace.NONE)
@Testcontainers(disabledWithoutDocker = true)
@Transactional(propagation = Propagation.NOT_SUPPORTED)
class R2PersistenceAndConstraintIntegrationTest {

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

    private static final UUID V18_JOBS_ROOT_ID = UUID.fromString("a0000000-0000-4000-8000-000000000001");
    private static final UUID V18_REAL_ESTATE_ROOT_ID = UUID.fromString("a0000000-0000-4000-8000-000000000002");
    private static final UUID V18_PRIVATE_SALES_ROOT_ID = UUID.fromString("a0000000-0000-4000-8000-000000000003");

    @Autowired
    private JobApplicationCvFileJpaRepository cvFileRepository;

    @Autowired
    private JobApplicationJpaRepository jobApplicationRepository;

    @Autowired
    private PrivateConciergeRequestJpaRepository conciergeRepository;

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
    private PostgresConstraintViolationInspector constraintInspector;

    @Autowired
    private ProductDomainEligibilityPolicy domainEligibilityPolicy;

    @Autowired
    private EffectiveProductVisibilityPolicy visibilityPolicy;

    @Autowired
    private TransactionTemplate transactionTemplate;

    @Test
    @DisplayName("CV File atomic state transitions (markAttachedIfUploaded / markDeletedIfUnattached) enforce race safety")
    void cvFileAtomicTransitionsAndOwnership() {
        UUID applicantA = UUID.randomUUID();
        UUID applicantB = UUID.randomUUID();
        UUID sellerId = UUID.randomUUID();
        ProductJpaEntity jobProduct = createProduct(sellerId, V18_JOBS_ROOT_ID, "Backend Engineer");

        JobApplicationCvFileJpaEntity cvFile = cvFileRepository.saveAndFlush(JobApplicationCvFileJpaEntity.builder()
                .applicantId(applicantA)
                .objectKey("job-applications/cvs/" + UUID.randomUUID() + ".pdf")
                .originalFilename("resume.pdf")
                .contentType("application/pdf")
                .fileSize(4096L)
                .sha256Checksum("a".repeat(64))
                .status(CvFileStatus.UPLOADED)
                .build());

        assertThat(cvFileRepository.findByIdAndApplicantId(cvFile.getId(), applicantA)).isPresent();
        assertThat(cvFileRepository.findByIdAndApplicantId(cvFile.getId(), applicantB)).isEmpty();

        // Wrong applicant cannot attach
        int wrongOwnerAttach = transactionTemplate.execute(
                status -> cvFileRepository.markAttachedIfUploaded(cvFile.getId(), applicantB));
        assertThat(wrongOwnerAttach).isZero();

        // First attach succeeds
        int attached = transactionTemplate.execute(
                status -> cvFileRepository.markAttachedIfUploaded(cvFile.getId(), applicantA));
        assertThat(attached).isEqualTo(1);
        assertThat(cvFileRepository.findById(cvFile.getId()).orElseThrow().getStatus())
                .isEqualTo(CvFileStatus.ATTACHED);

        // Concurrent second attach or delete on ATTACHED fails (returns 0)
        int secondAttach = transactionTemplate.execute(
                status -> cvFileRepository.markAttachedIfUploaded(cvFile.getId(), applicantA));
        int deleteAttached = transactionTemplate.execute(
                status -> cvFileRepository.markDeletedIfUnattached(cvFile.getId()));
        assertThat(secondAttach).isZero();
        assertThat(deleteAttached).isZero();

        // Link application and verify seller CV authorization query
        jobApplicationRepository.saveAndFlush(JobApplicationJpaEntity.builder()
                .productId(jobProduct.getId())
                .applicantId(applicantA)
                .fullName("Nguyen Van A")
                .email("a@nexus.vn")
                .phone("0909123456")
                .cvUrl("/api/v1/jobs/cv-files/" + cvFile.getId() + "/content")
                .cvFileId(cvFile.getId())
                .cvFileName("resume.pdf")
                .status(JobApplicationStatus.PENDING)
                .build());

        assertThat(jobApplicationRepository.existsByCvFileIdAndProductSellerId(cvFile.getId(), sellerId)).isTrue();
        assertThat(jobApplicationRepository.existsByCvFileIdAndProductSellerId(cvFile.getId(), UUID.randomUUID()))
                .isFalse();

        // Separate UPLOADED file can be marked DELETED cleanly
        JobApplicationCvFileJpaEntity orphanCv = cvFileRepository.saveAndFlush(JobApplicationCvFileJpaEntity.builder()
                .applicantId(applicantA)
                .objectKey("job-applications/cvs/" + UUID.randomUUID() + ".pdf")
                .originalFilename("orphan.pdf")
                .contentType("application/pdf")
                .fileSize(1024L)
                .sha256Checksum("b".repeat(64))
                .build());
        int deletedOrphan = transactionTemplate.execute(
                status -> cvFileRepository.markDeletedIfUnattached(orphanCv.getId()));
        assertThat(deletedOrphan).isEqualTo(1);
        assertThat(cvFileRepository.findById(orphanCv.getId()).orElseThrow().getStatus())
                .isEqualTo(CvFileStatus.DELETED);
    }

    @Test
    @DisplayName("PostgreSQL 16 V18 partial unique indexes, re-apply semantics, and constraint inspector accuracy")
    void postgresConstraintInspectorAndPartialUniqueIndexes() {
        UUID sellerId = UUID.randomUUID();
        UUID applicantId = UUID.randomUUID();
        ProductJpaEntity product = createProduct(sellerId, V18_JOBS_ROOT_ID, "Lead Architect");

        JobApplicationCvFileJpaEntity cv1 = createUploadedCv(applicantId);
        JobApplicationCvFileJpaEntity cv2 = createUploadedCv(applicantId);

        JobApplicationJpaEntity activeApp = jobApplicationRepository.saveAndFlush(JobApplicationJpaEntity.builder()
                .productId(product.getId())
                .applicantId(applicantId)
                .fullName("Applicant One")
                .email("one@nexus.vn")
                .phone("0901112222")
                .cvUrl("/api/v1/jobs/cv-files/" + cv1.getId() + "/content")
                .cvFileId(cv1.getId())
                .cvFileName("cv1.pdf")
                .status(JobApplicationStatus.PENDING)
                .build());

        // 1. Duplicate active (product_id, applicant_id) triggers uq_job_applications_active_product_applicant
        try {
            jobApplicationRepository.saveAndFlush(JobApplicationJpaEntity.builder()
                    .productId(product.getId())
                    .applicantId(applicantId)
                    .fullName("Applicant One")
                    .email("one@nexus.vn")
                    .phone("0901112222")
                    .cvUrl("/api/v1/jobs/cv-files/" + cv2.getId() + "/content")
                    .cvFileId(cv2.getId())
                    .cvFileName("cv2.pdf")
                    .status(JobApplicationStatus.PENDING)
                    .build());
            throw new AssertionError("Expected DataIntegrityViolationException for duplicate active job application");
        } catch (DataIntegrityViolationException ex) {
            assertThat(constraintInspector.isUniqueViolation(ex)).isTrue();
            assertThat(constraintInspector.isConstraintViolation(
                    ex, PostgresConstraintViolationInspector.UQ_JOB_APPLICATIONS_ACTIVE_PRODUCT_APPLICANT)).isTrue();
            assertThat(constraintInspector.isConstraintViolation(
                    ex, PostgresConstraintViolationInspector.UQ_JOB_APPLICATIONS_CV_FILE_ID)).isFalse();
        }

        // 2. Duplicate cv_file_id (even from another applicant) triggers uq_job_applications_cv_file_id
        try {
            jobApplicationRepository.saveAndFlush(JobApplicationJpaEntity.builder()
                    .productId(product.getId())
                    .applicantId(UUID.randomUUID())
                    .fullName("Applicant Two")
                    .email("two@nexus.vn")
                    .phone("0903334444")
                    .cvUrl("/api/v1/jobs/cv-files/" + cv1.getId() + "/content")
                    .cvFileId(cv1.getId())
                    .cvFileName("cv1.pdf")
                    .status(JobApplicationStatus.PENDING)
                    .build());
            throw new AssertionError("Expected DataIntegrityViolationException for duplicate cv_file_id");
        } catch (DataIntegrityViolationException ex) {
            assertThat(constraintInspector.isUniqueViolation(ex)).isTrue();
            assertThat(constraintInspector.isConstraintViolation(
                    ex, PostgresConstraintViolationInspector.UQ_JOB_APPLICATIONS_CV_FILE_ID)).isTrue();
            assertThat(constraintInspector.isConstraintViolation(
                    ex, PostgresConstraintViolationInspector.UQ_JOB_APPLICATIONS_ACTIVE_PRODUCT_APPLICANT)).isFalse();
        }

        // 3. Re-apply is allowed once previous application becomes WITHDRAWN
        transactionTemplate.executeWithoutResult(status -> {
            JobApplicationJpaEntity locked = jobApplicationRepository.findByIdForUpdate(activeApp.getId()).orElseThrow();
            locked.setStatus(JobApplicationStatus.WITHDRAWN);
            jobApplicationRepository.saveAndFlush(locked);
        });
        JobApplicationJpaEntity reapplied = jobApplicationRepository.saveAndFlush(JobApplicationJpaEntity.builder()
                .productId(product.getId())
                .applicantId(applicantId)
                .fullName("Applicant One")
                .email("one@nexus.vn")
                .phone("0901112222")
                .cvUrl("/api/v1/jobs/cv-files/" + cv2.getId() + "/content")
                .cvFileId(cv2.getId())
                .cvFileName("cv2.pdf")
                .status(JobApplicationStatus.PENDING)
                .build());
        assertThat(reapplied.getId()).isNotNull();

        Page<JobApplicationJpaEntity> applicantPending = jobApplicationRepository.findApplicantApplications(
                applicantId, product.getId(), JobApplicationStatus.PENDING, PageRequest.of(0, 10));
        assertThat(applicantPending.getTotalElements()).isEqualTo(1);
        assertThat(jobApplicationRepository.existsByProductIdAndApplicantIdAndStatusIn(
                product.getId(), applicantId, JobApplicationStatus.ACTIVE_STATUSES)).isTrue();

        // 4. Concierge entity persistence & duplicate inquiry_code -> uq_concierge_requests_inquiry_code
        String code = "PRV-INQ-" + Math.abs(UUID.randomUUID().hashCode() % 900000 + 100000);
        PrivateConciergeRequestJpaEntity savedConcierge = conciergeRepository.saveAndFlush(
                PrivateConciergeRequestJpaEntity.builder()
                        .inquiryCode(code)
                        .productId(product.getId())
                        .requesterId(applicantId)
                        .contactName("VIP Buyer")
                        .contactPhone("0908889999")
                        .contactEmail("vip@nexus.vn")
                        .preferredContactMethod("PHONE")
                        .consultationTopic("PRIVATE_VIEWING")
                        .appointmentWindow("Next Friday 14:00")
                        .budgetRange("$2M - $5M")
                        .ndaAccepted(true)
                        .message("Request private tour")
                        .status(ConciergeRequestStatus.CONSULTATION_SCHEDULED)
                        .build());
        assertThat(savedConcierge.getStatus()).isEqualTo(ConciergeRequestStatus.CONSULTATION_SCHEDULED);
        assertThat(conciergeRepository.existsByInquiryCode(code)).isTrue();
        transactionTemplate.executeWithoutResult(status ->
                assertThat(conciergeRepository.findByIdForUpdate(savedConcierge.getId())).isPresent());
        assertThat(conciergeRepository.findRequesterRequests(
                applicantId, null, ConciergeRequestStatus.CONSULTATION_SCHEDULED, PageRequest.of(0, 10))
                .getTotalElements()).isGreaterThanOrEqualTo(1);

        try {
            conciergeRepository.saveAndFlush(PrivateConciergeRequestJpaEntity.builder()
                    .inquiryCode(code)
                    .productId(product.getId())
                    .requesterId(UUID.randomUUID())
                    .ndaAccepted(true)
                    .status(ConciergeRequestStatus.NEW)
                    .build());
            throw new AssertionError("Expected DataIntegrityViolationException for duplicate inquiry_code");
        } catch (DataIntegrityViolationException ex) {
            assertThat(constraintInspector.isUniqueViolation(ex)).isTrue();
            assertThat(constraintInspector.isConstraintViolation(
                    ex, PostgresConstraintViolationInspector.UQ_CONCIERGE_REQUESTS_INQUIRY_CODE)).isTrue();
        }

        // 5. Duplicate object_key in CV table -> uq_job_application_cv_files_object_key
        try {
            cvFileRepository.saveAndFlush(JobApplicationCvFileJpaEntity.builder()
                    .applicantId(applicantId)
                    .objectKey(cv1.getObjectKey())
                    .originalFilename("dup.pdf")
                    .contentType("application/pdf")
                    .fileSize(512L)
                    .sha256Checksum("c".repeat(64))
                    .build());
            throw new AssertionError("Expected DataIntegrityViolationException for duplicate object_key");
        } catch (DataIntegrityViolationException ex) {
            assertThat(constraintInspector.isUniqueViolation(ex)).isTrue();
            assertThat(constraintInspector.isConstraintViolation(
                    ex, PostgresConstraintViolationInspector.UQ_JOB_APPLICATION_CV_FILES_OBJECT_KEY)).isTrue();
        }

        // 6. Non-unique constraint error (real PostgreSQL CHECK violation 23514) returns isUniqueViolation = false
        try {
            jobApplicationRepository.saveAndFlush(JobApplicationJpaEntity.builder()
                    .productId(product.getId())
                    .applicantId(UUID.randomUUID())
                    .fullName("Valid Name")
                    .email("   ")
                    .phone("0905556666")
                    .cvUrl("https://private/cv")
                    .status(JobApplicationStatus.PENDING)
                    .build());
            throw new AssertionError("Expected DataIntegrityViolationException for blank email CHECK constraint");
        } catch (DataIntegrityViolationException ex) {
            assertThat(constraintInspector.isUniqueViolation(ex)).isFalse();
            assertThat(constraintInspector.extractSqlState(ex)).isEqualTo("23514");
            assertThat(constraintInspector.isConstraintViolation(
                    ex, PostgresConstraintViolationInspector.UQ_JOB_APPLICATIONS_ACTIVE_PRODUCT_APPLICANT))
                    .isFalse();
        }
    }

    @Test
    @DisplayName("ProductDomainEligibilityPolicy resolves V18 seeded root lineage inheritance and conflicts on PostgreSQL 16")
    void domainEligibilityWithRealV18Lineage() {
        UUID sellerId = UUID.randomUUID();

        // Global child category inheriting JOBS from V18 root a0000000-...-0001
        CategoryJpaEntity jobsChild = createGlobalChild(V18_JOBS_ROOT_ID, "Engineering-" + UUID.randomUUID(), ProductDomainType.STANDARD);
        CategoryJpaEntity realEstateChild = createGlobalChild(V18_REAL_ESTATE_ROOT_ID, "Villas-" + UUID.randomUUID(), ProductDomainType.STANDARD);
        CategoryJpaEntity privateSalesChild = createGlobalChild(V18_PRIVATE_SALES_ROOT_ID, "Watches-" + UUID.randomUUID(), ProductDomainType.STANDARD);
        CategoryJpaEntity standardRoot = createGlobalRoot("Standard-" + UUID.randomUUID(), ProductDomainType.STANDARD);

        // Product 1: Store -> APPROVED -> jobsChild
        CategoryJpaEntity storeJobs = createApprovedStoreCategory(sellerId, jobsChild.getId(), "Jobs Store Cat");
        ProductJpaEntity jobProduct = createProduct(sellerId, storeJobs.getId(), "Senior Java Engineer");
        linkProductCategory(jobProduct.getId(), storeJobs.getId());
        assertThat(domainEligibilityPolicy.requireEligibleForJobApplication(jobProduct)).isEqualTo(ProductDomainType.JOBS);
        assertThatThrownBy(() -> domainEligibilityPolicy.requireEligibleForConcierge(jobProduct))
                .isInstanceOf(BusinessException.class)
                .satisfies(ex -> assertThat(((BusinessException) ex).getErrorCode())
                        .isEqualTo(CatalogErrorCode.PRODUCT_NOT_ELIGIBLE_FOR_CONCIERGE));

        // Product 2: Store -> APPROVED -> realEstateChild
        CategoryJpaEntity storeRe = createApprovedStoreCategory(sellerId, realEstateChild.getId(), "RE Store Cat");
        ProductJpaEntity villaProduct = createProduct(sellerId, storeRe.getId(), "Penthouse Residence");
        linkProductCategory(villaProduct.getId(), storeRe.getId());
        assertThat(domainEligibilityPolicy.requireEligibleForConcierge(villaProduct))
                .isEqualTo(ProductDomainType.REAL_ESTATE);

        // Product 3: Store -> APPROVED -> privateSalesChild
        CategoryJpaEntity storePs = createApprovedStoreCategory(sellerId, privateSalesChild.getId(), "PS Store Cat");
        ProductJpaEntity watchProduct = createProduct(sellerId, storePs.getId(), "Tourbillon Watch");
        linkProductCategory(watchProduct.getId(), storePs.getId());
        assertThat(domainEligibilityPolicy.requireEligibleForConcierge(watchProduct))
                .isEqualTo(ProductDomainType.PRIVATE_SALES);

        // Product 4: Conflicting APPROVED memberships (JOBS + STANDARD) -> fail closed with PRODUCT_DOMAIN_CONFLICT
        CategoryJpaEntity storeStd = createApprovedStoreCategory(sellerId, standardRoot.getId(), "Std Store Cat");
        ProductJpaEntity conflictProduct = createProduct(sellerId, storeJobs.getId(), "Conflicting Listing");
        linkProductCategory(conflictProduct.getId(), storeJobs.getId());
        linkProductCategory(conflictProduct.getId(), storeStd.getId());
        assertThat(domainEligibilityPolicy.resolveSingleEligibleDomain(conflictProduct)).isEmpty();
        assertThatThrownBy(() -> domainEligibilityPolicy.requireEligibleForJobApplication(conflictProduct))
                .isInstanceOf(BusinessException.class)
                .satisfies(ex -> assertThat(((BusinessException) ex).getErrorCode())
                        .isEqualTo(CatalogErrorCode.PRODUCT_DOMAIN_CONFLICT));
    }

    @Test
    @DisplayName("Cases A..J + STANDARD: Domain eligibility aligns 100% with EffectiveProductVisibilityPolicy on PostgreSQL 16")
    void domainEligibilityCasesAtoJAndVisibilityAlignmentOnPostgres() {
        UUID sellerA = UUID.randomUUID();
        UUID sellerB = UUID.randomUUID();

        CategoryJpaEntity standardRoot = createGlobalRoot("Std-Root-" + UUID.randomUUID(), ProductDomainType.STANDARD);
        CategoryJpaEntity jobsChild = createGlobalChild(V18_JOBS_ROOT_ID, "Jobs-Sub-" + UUID.randomUUID(), ProductDomainType.STANDARD);
        CategoryJpaEntity reChild = createGlobalChild(V18_REAL_ESTATE_ROOT_ID, "RE-Sub-" + UUID.randomUUID(), ProductDomainType.STANDARD);

        CategoryJpaEntity storeJobsActive = createApprovedStoreCategory(sellerA, jobsChild.getId(), "Store Jobs Active");
        CategoryJpaEntity storeStdValid = createApprovedStoreCategory(sellerA, standardRoot.getId(), "Store Std Active");

        // Valid STANDARD product -> visible, resolves Optional.of(STANDARD), rejected on vertical APIs
        ProductJpaEntity standardProduct = createProduct(sellerA, storeStdValid.getId(), "Luxury Vase");
        linkProductCategory(standardProduct.getId(), storeStdValid.getId());
        assertThat(visibilityPolicy.evaluate(standardProduct).publiclyVisible()).isTrue();
        assertThat(domainEligibilityPolicy.resolveSingleEligibleDomain(standardProduct))
                .contains(ProductDomainType.STANDARD);
        assertThatThrownBy(() -> domainEligibilityPolicy.requireEligibleForJobApplication(standardProduct))
                .isInstanceOf(BusinessException.class)
                .satisfies(ex -> assertThat(((BusinessException) ex).getErrorCode())
                        .isEqualTo(CatalogErrorCode.PRODUCT_NOT_ELIGIBLE_FOR_JOB_APPLICATION));

        // Case B: ACTIVE own-STORE (JOBS) + INACTIVE own-STORE (REAL_ESTATE) -> visible & resolves JOBS
        CategoryJpaEntity storeReInactive = createApprovedStoreCategory(sellerA, reChild.getId(), "Store RE Inactive");
        storeReInactive.setStatus("INACTIVE");
        categoryRepository.saveAndFlush(storeReInactive);
        ProductJpaEntity caseBProduct = createProduct(sellerA, storeJobsActive.getId(), "Case B Job");
        linkProductCategory(caseBProduct.getId(), storeJobsActive.getId());
        linkProductCategory(caseBProduct.getId(), storeReInactive.getId());
        assertThat(visibilityPolicy.evaluate(caseBProduct).publiclyVisible()).isTrue();
        assertThat(domainEligibilityPolicy.resolveSingleEligibleDomain(caseBProduct)).contains(ProductDomainType.JOBS);
        assertThat(domainEligibilityPolicy.requireEligibleForJobApplication(caseBProduct)).isEqualTo(ProductDomainType.JOBS);

        // Case C: ACTIVE own-STORE (JOBS) + soft-deleted own-STORE (STANDARD) -> visible & resolves JOBS
        CategoryJpaEntity storeStdDeleted = createApprovedStoreCategory(sellerA, standardRoot.getId(), "Store Std Deleted");
        storeStdDeleted.setDeletedAt(Instant.now());
        categoryRepository.saveAndFlush(storeStdDeleted);
        ProductJpaEntity caseCProduct = createProduct(sellerA, storeJobsActive.getId(), "Case C Job");
        linkProductCategory(caseCProduct.getId(), storeJobsActive.getId());
        linkProductCategory(caseCProduct.getId(), storeStdDeleted.getId());
        assertThat(visibilityPolicy.evaluate(caseCProduct).publiclyVisible()).isTrue();
        assertThat(domainEligibilityPolicy.resolveSingleEligibleDomain(caseCProduct)).contains(ProductDomainType.JOBS);

        // Case D: ACTIVE own-STORE (JOBS) + ACTIVE child own-STORE under INACTIVE parent STORE -> visible & resolves JOBS
        CategoryJpaEntity storeParentInactive = createApprovedStoreCategory(sellerA, V18_REAL_ESTATE_ROOT_ID, "Store Parent");
        CategoryJpaEntity storeChildUnderInactive = createApprovedStoreChild(
                sellerA, storeParentInactive.getId(), reChild.getId(), "Store Child Under Inactive");
        storeParentInactive.setStatus("INACTIVE");
        categoryRepository.saveAndFlush(storeParentInactive);
        ProductJpaEntity caseDProduct = createProduct(sellerA, storeJobsActive.getId(), "Case D Job");
        linkProductCategory(caseDProduct.getId(), storeJobsActive.getId());
        linkProductCategory(caseDProduct.getId(), storeChildUnderInactive.getId());
        assertThat(visibilityPolicy.evaluate(caseDProduct).publiclyVisible()).isTrue();
        assertThat(domainEligibilityPolicy.resolveSingleEligibleDomain(caseDProduct)).contains(ProductDomainType.JOBS);

        // Case E & F: ACTIVE own-STORE (JOBS) + foreign seller STORE + legacy direct GLOBAL -> visible & resolves JOBS
        CategoryJpaEntity foreignStoreRe = createApprovedStoreCategory(sellerB, reChild.getId(), "Foreign Store RE");
        ProductJpaEntity caseEFProduct = createProduct(sellerA, storeJobsActive.getId(), "Case EF Job");
        linkProductCategory(caseEFProduct.getId(), storeJobsActive.getId());
        linkProductCategory(caseEFProduct.getId(), foreignStoreRe.getId());
        linkProductCategory(caseEFProduct.getId(), standardRoot.getId());
        assertThat(visibilityPolicy.evaluate(caseEFProduct).publiclyVisible()).isTrue();
        assertThat(domainEligibilityPolicy.resolveSingleEligibleDomain(caseEFProduct)).contains(ProductDomainType.JOBS);

        // Case G: Direct GLOBAL membership only (zero own-STORE) -> hidden & fail closed
        ProductJpaEntity caseGProduct = createProduct(sellerA, V18_JOBS_ROOT_ID, "Case G Direct Global");
        linkProductCategory(caseGProduct.getId(), V18_JOBS_ROOT_ID);
        assertThat(visibilityPolicy.evaluate(caseGProduct).publiclyVisible()).isFalse();
        assertThat(domainEligibilityPolicy.resolveSingleEligibleDomain(caseGProduct)).isEmpty();
        assertThatThrownBy(() -> domainEligibilityPolicy.requireEligibleForJobApplication(caseGProduct))
                .isInstanceOf(BusinessException.class)
                .satisfies(ex -> assertThat(((BusinessException) ex).getErrorCode())
                        .isEqualTo(CatalogErrorCode.PRODUCT_NOT_FOUND));

        // Case H: Multiple valid ACTIVE own-STORE with conflicting domains (JOBS + REAL_ESTATE) -> CONFLICT
        CategoryJpaEntity storeReActive = createApprovedStoreCategory(sellerA, reChild.getId(), "Store RE Active");
        ProductJpaEntity caseHProduct = createProduct(sellerA, storeJobsActive.getId(), "Case H Conflict");
        linkProductCategory(caseHProduct.getId(), storeJobsActive.getId());
        linkProductCategory(caseHProduct.getId(), storeReActive.getId());
        assertThat(visibilityPolicy.evaluate(caseHProduct).publiclyVisible()).isTrue();
        assertThat(domainEligibilityPolicy.resolveSingleEligibleDomain(caseHProduct)).isEmpty();
        assertThatThrownBy(() -> domainEligibilityPolicy.requireEligibleForConcierge(caseHProduct))
                .isInstanceOf(BusinessException.class)
                .satisfies(ex -> assertThat(((BusinessException) ex).getErrorCode())
                        .isEqualTo(CatalogErrorCode.PRODUCT_DOMAIN_CONFLICT));

        // Case I: Only INACTIVE own-STORE -> hidden & fail closed
        ProductJpaEntity caseIProduct = createProduct(sellerA, storeReInactive.getId(), "Case I Inactive Only");
        linkProductCategory(caseIProduct.getId(), storeReInactive.getId());
        assertThat(visibilityPolicy.evaluate(caseIProduct).publiclyVisible()).isFalse();
        assertThat(domainEligibilityPolicy.resolveSingleEligibleDomain(caseIProduct)).isEmpty();

        // Case J: GLOBAL ancestor INACTIVE vetoes visibility and domain eligibility
        CategoryJpaEntity globalAncestorToDisable = createGlobalRoot("RE-Temp-" + UUID.randomUUID(), ProductDomainType.REAL_ESTATE);
        CategoryJpaEntity globalLeafActive = createGlobalChild(globalAncestorToDisable.getId(), "RE-Leaf-" + UUID.randomUUID(), ProductDomainType.STANDARD);
        CategoryJpaEntity storeJ = createApprovedStoreCategory(sellerA, globalLeafActive.getId(), "Store J");
        ProductJpaEntity caseJProduct = createProduct(sellerA, storeJobsActive.getId(), "Case J Global Veto");
        linkProductCategory(caseJProduct.getId(), storeJobsActive.getId());
        linkProductCategory(caseJProduct.getId(), storeJ.getId());
        globalAncestorToDisable.setStatus("INACTIVE");
        categoryRepository.saveAndFlush(globalAncestorToDisable);
        assertThat(visibilityPolicy.evaluate(caseJProduct).publiclyVisible()).isFalse();
        assertThat(domainEligibilityPolicy.resolveSingleEligibleDomain(caseJProduct)).isEmpty();
        assertThatThrownBy(() -> domainEligibilityPolicy.requireEligibleForJobApplication(caseJProduct))
                .isInstanceOf(BusinessException.class)
                .satisfies(ex -> assertThat(((BusinessException) ex).getErrorCode())
                        .isEqualTo(CatalogErrorCode.PRODUCT_NOT_FOUND));
    }

    private ProductJpaEntity createProduct(UUID sellerId, UUID categoryId, String name) {
        return productRepository.saveAndFlush(ProductJpaEntity.builder()
                .categoryId(categoryId)
                .sellerId(sellerId)
                .name(name + " " + UUID.randomUUID())
                .description("Test description")
                .condition(ProductCondition.NEW)
                .displayPrice(new BigDecimal("1000.00"))
                .currency("VND")
                .status(ProductStatus.ACTIVE)
                .build());
    }

    private JobApplicationCvFileJpaEntity createUploadedCv(UUID applicantId) {
        return cvFileRepository.saveAndFlush(JobApplicationCvFileJpaEntity.builder()
                .applicantId(applicantId)
                .objectKey("job-applications/cvs/" + UUID.randomUUID() + ".pdf")
                .originalFilename("cv.pdf")
                .contentType("application/pdf")
                .fileSize(2048L)
                .sha256Checksum(UUID.randomUUID().toString().replace("-", "") + "0".repeat(32))
                .status(CvFileStatus.UPLOADED)
                .build());
    }

    private CategoryJpaEntity createGlobalRoot(String name, ProductDomainType domainType) {
        CategoryJpaEntity entity = new CategoryJpaEntity();
        entity.setName(name);
        entity.setLevel(1);
        entity.setScope(CategoryScope.GLOBAL);
        entity.setStatus("ACTIVE");
        entity.setDomainType(domainType);
        return categoryRepository.saveAndFlush(entity);
    }

    private CategoryJpaEntity createGlobalChild(UUID parentId, String name, ProductDomainType domainType) {
        CategoryJpaEntity entity = new CategoryJpaEntity();
        entity.setParentId(parentId);
        entity.setName(name);
        entity.setLevel(2);
        entity.setScope(CategoryScope.GLOBAL);
        entity.setStatus("ACTIVE");
        entity.setDomainType(domainType);
        return categoryRepository.saveAndFlush(entity);
    }

    private CategoryJpaEntity createApprovedStoreCategory(UUID sellerId, UUID globalCategoryId, String namePrefix) {
        return createApprovedStoreCategory(sellerId, null, 1, globalCategoryId, namePrefix);
    }

    private CategoryJpaEntity createApprovedStoreChild(
            UUID sellerId,
            UUID parentStoreId,
            UUID globalCategoryId,
            String namePrefix
    ) {
        return createApprovedStoreCategory(sellerId, parentStoreId, 2, globalCategoryId, namePrefix);
    }

    private CategoryJpaEntity createApprovedStoreCategory(
            UUID sellerId,
            UUID parentId,
            int level,
            UUID globalCategoryId,
            String namePrefix
    ) {
        return transactionTemplate.execute(status -> {
            CategoryJpaEntity storeCat = new CategoryJpaEntity();
            storeCat.setName(namePrefix + " " + UUID.randomUUID());
            storeCat.setParentId(parentId);
            storeCat.setLevel(level);
            storeCat.setScope(CategoryScope.STORE);
            storeCat.setSellerId(sellerId);
            storeCat.setStatus("ACTIVE");
            storeCat.setDomainType(ProductDomainType.STANDARD);
            CategoryJpaEntity savedStoreCat = categoryRepository.saveAndFlush(storeCat);

            UUID adminId = UUID.randomUUID();
            Instant requestedAt = Instant.now();
            Instant reviewedAt = requestedAt.plusSeconds(1);
            UUID requestId = UUID.randomUUID();
            mappingRequestRepository.saveAndFlush(CategoryMappingRequestJpaEntity.builder()
                    .id(requestId)
                    .storeCategoryId(savedStoreCat.getId())
                    .globalCategoryId(globalCategoryId)
                    .status(StoreCategoryGlobalMappingStatus.APPROVED)
                    .requestedBy(sellerId)
                    .requestedAt(requestedAt)
                    .reviewedBy(adminId)
                    .reviewedAt(reviewedAt)
                    .reviewReason("Approved for integration test")
                    .build());

            StoreCategoryGlobalMappingJpaEntity mapping = new StoreCategoryGlobalMappingJpaEntity();
            mapping.setStoreCategoryId(savedStoreCat.getId());
            mapping.setCurrentRequestId(requestId);
            mapping.setGlobalCategoryId(globalCategoryId);
            mapping.setStatus(StoreCategoryGlobalMappingStatus.APPROVED);
            mapping.setRequestedBy(sellerId);
            mapping.setRequestedAt(requestedAt);
            mapping.setReviewedBy(adminId);
            mapping.setReviewedAt(reviewedAt);
            mapping.setReviewReason("Approved for integration test");
            mappingRepository.saveAndFlush(mapping);
            return savedStoreCat;
        });
    }

    private void linkProductCategory(UUID productId, UUID categoryId) {
        membershipRepository.saveAndFlush(ProductCategoryMembershipJpaEntity.builder()
                .id(new ProductCategoryMembershipId(productId, categoryId))
                .build());
    }
}
