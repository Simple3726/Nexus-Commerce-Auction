package com.nexus.catalog.application.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doNothing;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.nexus.catalog.application.dto.request.SubmitJobApplicationRequest;
import com.nexus.catalog.application.dto.request.UpdateJobApplicationStatusRequest;
import com.nexus.catalog.application.dto.response.CvDownloadResource;
import com.nexus.catalog.application.dto.response.CvUploadResponse;
import com.nexus.catalog.application.dto.response.JobApplicationResponse;
import com.nexus.catalog.application.dto.response.PageResponse;
import com.nexus.catalog.application.policy.ProductDomainEligibilityPolicy;
import com.nexus.catalog.application.port.PrivateCvStorageException;
import com.nexus.catalog.application.port.PrivateCvStorageService;
import com.nexus.catalog.domain.model.CatalogActorRole;
import com.nexus.catalog.domain.model.CvDocumentType;
import com.nexus.catalog.domain.model.CvFileStatus;
import com.nexus.catalog.domain.model.JobApplicationStatus;
import com.nexus.catalog.domain.model.ProductDomainType;
import com.nexus.catalog.domain.model.ProductStatus;
import com.nexus.catalog.infrastructure.exception.CatalogErrorCode;
import com.nexus.catalog.infrastructure.persistence.JobApplicationCvFileJpaEntity;
import com.nexus.catalog.infrastructure.persistence.JobApplicationCvFileJpaRepository;
import com.nexus.catalog.infrastructure.persistence.JobApplicationJpaEntity;
import com.nexus.catalog.infrastructure.persistence.JobApplicationJpaRepository;
import com.nexus.catalog.infrastructure.persistence.PostgresConstraintViolationInspector;
import com.nexus.catalog.infrastructure.persistence.ProductJpaEntity;
import com.nexus.catalog.infrastructure.persistence.ProductJpaRepository;
import com.nexus.common.exception.BusinessException;
import java.io.ByteArrayInputStream;
import java.nio.charset.StandardCharsets;
import java.sql.SQLException;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.hibernate.exception.ConstraintViolationException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.data.domain.PageImpl;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.TransactionStatus;
import org.springframework.transaction.support.SimpleTransactionStatus;

class JobApplicationServiceImplTest {

    private static final byte[] VALID_PDF =
            "%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\n%%EOF\n".getBytes(StandardCharsets.US_ASCII);

    private ProductJpaRepository productRepository;
    private ProductDomainEligibilityPolicy domainEligibilityPolicy;
    private JobApplicationJpaRepository jobApplicationRepository;
    private JobApplicationCvFileJpaRepository cvFileRepository;
    private PrivateCvStorageService privateCvStorage;
    private PostgresConstraintViolationInspector constraintInspector;
    private JobApplicationServiceImpl service;

    private UUID sellerId;
    private UUID applicantId;
    private UUID productId;
    private ProductJpaEntity jobsProduct;

    @BeforeEach
    void setUp() {
        productRepository = mock(ProductJpaRepository.class);
        domainEligibilityPolicy = mock(ProductDomainEligibilityPolicy.class);
        jobApplicationRepository = mock(JobApplicationJpaRepository.class);
        cvFileRepository = mock(JobApplicationCvFileJpaRepository.class);
        privateCvStorage = mock(PrivateCvStorageService.class);
        constraintInspector = new PostgresConstraintViolationInspector();

        PlatformTransactionManager txManager = new PlatformTransactionManager() {
            @Override
            public TransactionStatus getTransaction(TransactionDefinition definition) {
                return new SimpleTransactionStatus();
            }

            @Override
            public void commit(TransactionStatus status) {
            }

            @Override
            public void rollback(TransactionStatus status) {
            }
        };

        service = new JobApplicationServiceImpl(
                productRepository,
                domainEligibilityPolicy,
                jobApplicationRepository,
                cvFileRepository,
                privateCvStorage,
                constraintInspector,
                txManager
        );

        sellerId = UUID.randomUUID();
        applicantId = UUID.randomUUID();
        productId = UUID.randomUUID();
        jobsProduct = ProductJpaEntity.builder()
                .id(productId)
                .sellerId(sellerId)
                .name("Senior Backend Engineer")
                .status(ProductStatus.ACTIVE)
                .build();
    }

    @Test
    @DisplayName("uploadCv stores validated PDF privately, cleans stale uploads, and compensates S3 on DB failure")
    void uploadCvSuccessStaleCleanupAndCompensation() {
        JobApplicationCvFileJpaEntity staleCv = JobApplicationCvFileJpaEntity.builder()
                .id(UUID.randomUUID())
                .applicantId(applicantId)
                .objectKey("cv/old/stale.pdf")
                .status(CvFileStatus.UPLOADED)
                .createdAt(Instant.now().minusSeconds(48 * 3600))
                .build();
        when(cvFileRepository.findByStatusAndCreatedAtBefore(eq(CvFileStatus.UPLOADED), any()))
                .thenReturn(List.of(staleCv));
        when(cvFileRepository.markDeletedIfUnattached(staleCv.getId())).thenReturn(1);

        UUID savedCvId = UUID.randomUUID();
        when(cvFileRepository.saveAndFlush(any(JobApplicationCvFileJpaEntity.class)))
                .thenAnswer(inv -> {
                    JobApplicationCvFileJpaEntity entity = inv.getArgument(0);
                    entity.setId(savedCvId);
                    entity.setCreatedAt(Instant.now());
                    return entity;
                });

        MockMultipartFile multipart = new MockMultipartFile(
                "file", "../../my resume.pdf", "application/pdf", VALID_PDF);
        CvUploadResponse response = service.uploadCv(applicantId, multipart);

        assertThat(response.cvFileId()).isEqualTo(savedCvId);
        assertThat(response.fileName()).isEqualTo("my_resume.pdf");
        assertThat(response.contentType()).isEqualTo("application/pdf");
        assertThat(response.size()).isEqualTo(VALID_PDF.length);
        assertThat(response.sha256Checksum()).hasSize(64);
        verify(privateCvStorage).deleteQuietly("cv/old/stale.pdf");
        verify(privateCvStorage).putPrivate(anyString(), eq(VALID_PDF), eq("application/pdf"));

        // DB failure after storage upload triggers compensation deleteQuietly
        when(cvFileRepository.findByStatusAndCreatedAtBefore(eq(CvFileStatus.UPLOADED), any()))
                .thenReturn(List.of());
        doThrow(new DataIntegrityViolationException("simulated db error"))
                .when(cvFileRepository).saveAndFlush(any(JobApplicationCvFileJpaEntity.class));
        assertThatThrownBy(() -> service.uploadCv(applicantId, "cv.pdf", "application/pdf", VALID_PDF))
                .isInstanceOf(DataIntegrityViolationException.class);
        verify(privateCvStorage, org.mockito.Mockito.times(2)).deleteQuietly(anyString());
    }

    @Test
    @DisplayName("uploadCv rejects empty/oversized/invalid CV and translates S3 failure without calling DB")
    void uploadCvValidationAndStorageErrors() {
        MockMultipartFile emptyFile = new MockMultipartFile("file", "cv.pdf", "application/pdf", new byte[0]);
        assertErrorCode(() -> service.uploadCv(applicantId, emptyFile), CatalogErrorCode.CV_FILE_REQUIRED);

        byte[] oversized = new byte[(int) CvDocumentType.MAX_FILE_SIZE_BYTES + 1];
        MockMultipartFile bigFile = new MockMultipartFile("file", "cv.pdf", "application/pdf", oversized);
        assertErrorCode(() -> service.uploadCv(applicantId, bigFile), CatalogErrorCode.CV_FILE_TOO_LARGE);

        byte[] badBytes = "not a pdf".getBytes(StandardCharsets.US_ASCII);
        assertErrorCode(() -> service.uploadCv(applicantId, "cv.pdf", "application/pdf", badBytes),
                CatalogErrorCode.CV_UNSUPPORTED_FORMAT);

        doThrow(new PrivateCvStorageException("MinIO down"))
                .when(privateCvStorage).putPrivate(anyString(), any(), anyString());
        assertErrorCode(() -> service.uploadCv(applicantId, "cv.pdf", "application/pdf", VALID_PDF),
                CatalogErrorCode.MEDIA_STORAGE_UNAVAILABLE);
        verify(cvFileRepository, never()).saveAndFlush(any());
    }

    @Test
    @DisplayName("submitApplication succeeds on JOBS product, attaches CV, and rejects non-JOBS / invisible / self-apply")
    void submitApplicationHappyPathAndProductGuards() {
        UUID cvFileId = UUID.randomUUID();
        JobApplicationCvFileJpaEntity uploadedCv = JobApplicationCvFileJpaEntity.builder()
                .id(cvFileId)
                .applicantId(applicantId)
                .objectKey("cv/test.pdf")
                .originalFilename("resume.pdf")
                .contentType("application/pdf")
                .fileSize(VALID_PDF.length)
                .sha256Checksum("a".repeat(64))
                .status(CvFileStatus.UPLOADED)
                .build();

        when(productRepository.findByIdAndDeletedAtIsNull(productId)).thenReturn(Optional.of(jobsProduct));
        when(domainEligibilityPolicy.requireEligibleForJobApplication(jobsProduct)).thenReturn(ProductDomainType.JOBS);
        when(jobApplicationRepository.existsByProductIdAndApplicantIdAndStatusIn(
                productId, applicantId, JobApplicationStatus.ACTIVE_STATUSES)).thenReturn(false);
        when(cvFileRepository.findById(cvFileId)).thenReturn(Optional.of(uploadedCv));
        when(cvFileRepository.markAttachedIfUploaded(cvFileId, applicantId)).thenReturn(1);

        UUID appId = UUID.randomUUID();
        when(jobApplicationRepository.saveAndFlush(any(JobApplicationJpaEntity.class))).thenAnswer(inv -> {
            JobApplicationJpaEntity e = inv.getArgument(0);
            e.setId(appId);
            e.setCreatedAt(Instant.now());
            e.setUpdatedAt(Instant.now());
            return e;
        });

        SubmitJobApplicationRequest req = new SubmitJobApplicationRequest(
                "Nguyen Van A", "a@nexus.vn", "+84901234567", cvFileId, "Interested!");
        JobApplicationResponse resp = service.submitApplication(productId, applicantId, req);

        assertThat(resp.id()).isEqualTo(appId);
        assertThat(resp.status()).isEqualTo(JobApplicationStatus.PENDING);
        assertThat(resp.cvDownloadUrl()).isEqualTo("/api/v1/job-applications/" + appId + "/cv");
        assertThat(resp.cvFileName()).isEqualTo("resume.pdf");

        // Self-apply rejected
        assertErrorCode(() -> service.submitApplication(productId, sellerId, req),
                CatalogErrorCode.JOB_SELF_APPLICATION_FORBIDDEN);

        // Non-JOBS product rejected
        when(domainEligibilityPolicy.requireEligibleForJobApplication(jobsProduct))
                .thenThrow(new BusinessException(CatalogErrorCode.PRODUCT_NOT_ELIGIBLE_FOR_JOB_APPLICATION));
        assertErrorCode(() -> service.submitApplication(productId, applicantId, req),
                CatalogErrorCode.PRODUCT_NOT_ELIGIBLE_FOR_JOB_APPLICATION);

        // Unavailable product rejected
        when(productRepository.findByIdAndDeletedAtIsNull(productId)).thenReturn(Optional.empty());
        assertErrorCode(() -> service.submitApplication(productId, applicantId, req),
                CatalogErrorCode.PRODUCT_NOT_FOUND);
    }

    @Test
    @DisplayName("submitApplication handles duplicate active constraints, CV attach race, and foreign CV ownership")
    void submitApplicationConstraintAndCvGuards() {
        UUID cvFileId = UUID.randomUUID();
        SubmitJobApplicationRequest req = new SubmitJobApplicationRequest(
                "Applicant", "a@nexus.vn", "0901234567", cvFileId, null);

        when(productRepository.findByIdAndDeletedAtIsNull(productId)).thenReturn(Optional.of(jobsProduct));
        when(domainEligibilityPolicy.requireEligibleForJobApplication(jobsProduct)).thenReturn(ProductDomainType.JOBS);

        // Fast-path duplicate
        when(jobApplicationRepository.existsByProductIdAndApplicantIdAndStatusIn(
                productId, applicantId, JobApplicationStatus.ACTIVE_STATUSES)).thenReturn(true);
        assertErrorCode(() -> service.submitApplication(productId, applicantId, req),
                CatalogErrorCode.JOB_APPLICATION_DUPLICATE);

        // Foreign CV rejected
        when(jobApplicationRepository.existsByProductIdAndApplicantIdAndStatusIn(
                productId, applicantId, JobApplicationStatus.ACTIVE_STATUSES)).thenReturn(false);
        when(cvFileRepository.findById(cvFileId)).thenReturn(Optional.of(JobApplicationCvFileJpaEntity.builder()
                .id(cvFileId)
                .applicantId(UUID.randomUUID())
                .status(CvFileStatus.UPLOADED)
                .build()));
        assertErrorCode(() -> service.submitApplication(productId, applicantId, req),
                CatalogErrorCode.CV_FILE_INVALID);

        // Concurrent CV already attached (markAttachedIfUploaded returns 0)
        when(cvFileRepository.findById(cvFileId)).thenReturn(Optional.of(JobApplicationCvFileJpaEntity.builder()
                .id(cvFileId)
                .applicantId(applicantId)
                .status(CvFileStatus.UPLOADED)
                .build()));
        when(cvFileRepository.markAttachedIfUploaded(cvFileId, applicantId)).thenReturn(0);
        assertErrorCode(() -> service.submitApplication(productId, applicantId, req),
                CatalogErrorCode.CV_FILE_ALREADY_ATTACHED);

        // Constraint violation translation on race condition
        when(cvFileRepository.markAttachedIfUploaded(cvFileId, applicantId)).thenReturn(1);
        DataIntegrityViolationException dupActiveEx = new DataIntegrityViolationException(
                "dup",
                new ConstraintViolationException("dup", new SQLException("23505", "23505"),
                        PostgresConstraintViolationInspector.UQ_JOB_APPLICATIONS_ACTIVE_PRODUCT_APPLICANT));
        doThrow(dupActiveEx).when(jobApplicationRepository).saveAndFlush(any());
        assertErrorCode(() -> service.submitApplication(productId, applicantId, req),
                CatalogErrorCode.JOB_APPLICATION_DUPLICATE);

        DataIntegrityViolationException dupCvEx = new DataIntegrityViolationException(
                "dup_cv",
                new ConstraintViolationException("dup_cv", new SQLException("23505", "23505"),
                        PostgresConstraintViolationInspector.UQ_JOB_APPLICATIONS_CV_FILE_ID));
        doThrow(dupCvEx).when(jobApplicationRepository).saveAndFlush(any());
        assertErrorCode(() -> service.submitApplication(productId, applicantId, req),
                CatalogErrorCode.CV_FILE_ALREADY_ATTACHED);

        // Non-matching DB error is NOT masked as 409
        DataIntegrityViolationException otherDbEx = new DataIntegrityViolationException(
                "fk",
                new ConstraintViolationException("fk", new SQLException("23503", "23503"),
                        "fk_job_applications_product"));
        doThrow(otherDbEx).when(jobApplicationRepository).saveAndFlush(any());
        assertThatThrownBy(() -> service.submitApplication(productId, applicantId, req))
                .isSameAs(otherDbEx);

        // Forged external cvUrl rejected
        SubmitJobApplicationRequest forgedReq = new SubmitJobApplicationRequest(
                "Applicant", "a@nexus.vn", "0901234567", cvFileId, null, "https://evil.example/cv.pdf");
        assertErrorCode(() -> service.submitApplication(productId, applicantId, forgedReq),
                CatalogErrorCode.CV_FILE_INVALID);
    }

    @Test
    @DisplayName("Withdraw and seller status updates enforce ownership and JobApplicationStatus state machine")
    void withdrawAndSellerStatusTransitions() {
        UUID appId = UUID.randomUUID();
        JobApplicationJpaEntity entity = JobApplicationJpaEntity.builder()
                .id(appId)
                .productId(productId)
                .applicantId(applicantId)
                .fullName("Applicant")
                .email("a@nexus.vn")
                .phone("0901234567")
                .cvUrl("/api/v1/job-applications/cv/" + UUID.randomUUID())
                .cvFileId(UUID.randomUUID())
                .cvFileName("cv.pdf")
                .status(JobApplicationStatus.PENDING)
                .build();

        when(jobApplicationRepository.findByIdForUpdate(appId)).thenReturn(Optional.of(entity));
        when(productRepository.findById(productId)).thenReturn(Optional.of(jobsProduct));
        when(jobApplicationRepository.saveAndFlush(any())).thenAnswer(inv -> inv.getArgument(0));

        // Seller cannot jump PENDING -> ACCEPTED
        assertErrorCode(() -> service.updateApplicationStatus(
                        appId, sellerId, CatalogActorRole.SELLER,
                        new UpdateJobApplicationStatusRequest(JobApplicationStatus.ACCEPTED)),
                CatalogErrorCode.JOB_APPLICATION_INVALID_STATE_TRANSITION);

        // Unrelated seller blocked
        assertErrorCode(() -> service.updateApplicationStatus(
                        appId, UUID.randomUUID(), CatalogActorRole.SELLER,
                        new UpdateJobApplicationStatusRequest(JobApplicationStatus.REVIEWING)),
                CatalogErrorCode.JOB_APPLICATION_ACCESS_DENIED);

        // Seller moves PENDING -> REVIEWING -> ACCEPTED
        JobApplicationResponse reviewing = service.updateApplicationStatus(
                appId, sellerId, CatalogActorRole.SELLER,
                new UpdateJobApplicationStatusRequest(JobApplicationStatus.REVIEWING));
        assertThat(reviewing.status()).isEqualTo(JobApplicationStatus.REVIEWING);

        JobApplicationResponse accepted = service.updateApplicationStatus(
                appId, sellerId, CatalogActorRole.SELLER,
                new UpdateJobApplicationStatusRequest(JobApplicationStatus.ACCEPTED));
        assertThat(accepted.status()).isEqualTo(JobApplicationStatus.ACCEPTED);

        // Cannot withdraw after ACCEPTED
        assertErrorCode(() -> service.withdrawApplication(appId, applicantId),
                CatalogErrorCode.JOB_APPLICATION_INVALID_STATE_TRANSITION);

        // Other user cannot withdraw PENDING application
        entity.setStatus(JobApplicationStatus.PENDING);
        assertErrorCode(() -> service.withdrawApplication(appId, UUID.randomUUID()),
                CatalogErrorCode.JOB_APPLICATION_ACCESS_DENIED);
        assertThat(service.withdrawApplication(appId, applicantId).status())
                .isEqualTo(JobApplicationStatus.WITHDRAWN);
    }

    @Test
    @DisplayName("API 14a/14b CV retrieval enforces strict owner, seller association, admin, and legacy null guards")
    void cvRetrievalAuthorizationRules() {
        UUID cvFileId = UUID.randomUUID();
        UUID appId = UUID.randomUUID();
        UUID otherUser = UUID.randomUUID();
        UUID adminId = UUID.randomUUID();

        JobApplicationJpaEntity app = JobApplicationJpaEntity.builder()
                .id(appId)
                .productId(productId)
                .applicantId(applicantId)
                .cvFileId(cvFileId)
                .cvFileName("resume.pdf")
                .status(JobApplicationStatus.PENDING)
                .build();
        JobApplicationCvFileJpaEntity cvFile = JobApplicationCvFileJpaEntity.builder()
                .id(cvFileId)
                .applicantId(applicantId)
                .objectKey("cv/secret/key.pdf")
                .originalFilename("resume.pdf")
                .contentType("application/pdf")
                .fileSize(VALID_PDF.length)
                .status(CvFileStatus.UPLOADED)
                .build();

        when(jobApplicationRepository.findById(appId)).thenReturn(Optional.of(app));
        when(productRepository.findById(productId)).thenReturn(Optional.of(jobsProduct));
        when(cvFileRepository.findById(cvFileId)).thenReturn(Optional.of(cvFile));
        when(privateCvStorage.openStream("cv/secret/key.pdf"))
                .thenAnswer(inv -> new ByteArrayInputStream(VALID_PDF));

        // API 14b when UPLOADED: owner & admin allowed; ANY seller blocked!
        assertErrorCode(() -> service.downloadCvByFileId(cvFileId, sellerId, CatalogActorRole.SELLER),
                CatalogErrorCode.CV_ACCESS_DENIED);
        CvDownloadResource ownerDownload = service.downloadCvByFileId(cvFileId, applicantId, CatalogActorRole.BUYER);
        assertThat(ownerDownload.contentType()).isEqualTo("application/pdf");
        assertThat(ownerDownload.fileName()).isEqualTo("resume.pdf");

        // API 14b when ATTACHED: seller only allowed if existsByCvFileIdAndProductSellerId == true
        cvFile.setStatus(CvFileStatus.ATTACHED);
        when(jobApplicationRepository.existsByCvFileIdAndProductSellerId(cvFileId, sellerId)).thenReturn(true);
        when(jobApplicationRepository.existsByCvFileIdAndProductSellerId(cvFileId, otherUser)).thenReturn(false);

        assertThat(service.downloadCvByFileId(cvFileId, sellerId, CatalogActorRole.SELLER).fileSize())
                .isEqualTo(VALID_PDF.length);
        assertErrorCode(() -> service.downloadCvByFileId(cvFileId, otherUser, CatalogActorRole.SELLER),
                CatalogErrorCode.CV_ACCESS_DENIED);
        assertThat(service.downloadCvByFileId(cvFileId, adminId, CatalogActorRole.ADMIN).fileName())
                .isEqualTo("resume.pdf");

        // API 14a: seller owner allowed, other seller/buyer denied, legacy null cvFileId -> 404
        assertThat(service.downloadApplicationCv(appId, sellerId, CatalogActorRole.SELLER).fileName())
                .isEqualTo("resume.pdf");
        assertErrorCode(() -> service.downloadApplicationCv(appId, otherUser, CatalogActorRole.SELLER),
                CatalogErrorCode.CV_ACCESS_DENIED);

        app.setCvFileId(null);
        assertErrorCode(() -> service.downloadApplicationCv(appId, applicantId, CatalogActorRole.BUYER),
                CatalogErrorCode.CV_FILE_NOT_FOUND);
    }

    @Test
    @DisplayName("API 02, 03, 05 list and detail queries enforce ACLs and pagination")
    void listAndDetailAccessControl() {
        UUID appId = UUID.randomUUID();
        JobApplicationJpaEntity entity = JobApplicationJpaEntity.builder()
                .id(appId)
                .productId(productId)
                .applicantId(applicantId)
                .fullName("A")
                .email("a@nexus.vn")
                .phone("0901234567")
                .cvFileId(UUID.randomUUID())
                .status(JobApplicationStatus.PENDING)
                .build();

        when(jobApplicationRepository.findApplicantApplications(eq(applicantId), eq(productId), eq(null), any()))
                .thenReturn(new PageImpl<>(List.of(entity)));
        when(productRepository.findAllById(any())).thenReturn(List.of(jobsProduct));
        PageResponse<JobApplicationResponse> myPage = service.listMyApplications(
                applicantId, null, productId, 0, 20);
        assertThat(myPage.items()).hasSize(1);
        assertThat(myPage.items().getFirst().productName()).isEqualTo("Senior Backend Engineer");

        when(jobApplicationRepository.findById(appId)).thenReturn(Optional.of(entity));
        when(productRepository.findById(productId)).thenReturn(Optional.of(jobsProduct));
        assertThat(service.getApplicationDetail(appId, sellerId, CatalogActorRole.SELLER).id()).isEqualTo(appId);
        assertErrorCode(() -> service.getApplicationDetail(appId, UUID.randomUUID(), CatalogActorRole.BUYER),
                CatalogErrorCode.JOB_APPLICATION_ACCESS_DENIED);

        when(productRepository.findByIdAndDeletedAtIsNull(productId)).thenReturn(Optional.of(jobsProduct));
        when(jobApplicationRepository.findProductApplications(eq(productId), eq(null), any()))
                .thenReturn(new PageImpl<>(List.of(entity)));
        assertThat(service.listSellerProductApplications(
                productId, sellerId, CatalogActorRole.SELLER, null, 0, 20).items()).hasSize(1);
        assertErrorCode(() -> service.listSellerProductApplications(
                        productId, applicantId, CatalogActorRole.BUYER, null, 0, 20),
                CatalogErrorCode.UNAUTHORIZED_PRODUCT_ACCESS);
        assertErrorCode(() -> service.listSellerProductApplications(
                        productId, UUID.randomUUID(), CatalogActorRole.SELLER, null, 0, 20),
                CatalogErrorCode.UNAUTHORIZED_PRODUCT_ACCESS);
    }

    private static void assertErrorCode(
            org.assertj.core.api.ThrowableAssert.ThrowingCallable action,
            CatalogErrorCode expectedCode
    ) {
        assertThatThrownBy(action)
                .isInstanceOf(BusinessException.class)
                .satisfies(ex -> assertThat(((BusinessException) ex).getErrorCode()).isEqualTo(expectedCode));
    }
}
