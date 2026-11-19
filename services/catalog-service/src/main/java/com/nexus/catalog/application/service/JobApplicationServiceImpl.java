package com.nexus.catalog.application.service;

import com.nexus.catalog.application.dto.request.SubmitJobApplicationRequest;
import com.nexus.catalog.application.dto.request.UpdateJobApplicationStatusRequest;
import com.nexus.catalog.application.dto.response.CvDownloadResource;
import com.nexus.catalog.application.dto.response.CvUploadResponse;
import com.nexus.catalog.application.dto.response.JobApplicationResponse;
import com.nexus.catalog.application.dto.response.PageResponse;
import com.nexus.catalog.application.policy.ProductDomainEligibilityPolicy;
import com.nexus.catalog.application.port.PrivateCvObjectNotFoundException;
import com.nexus.catalog.application.port.PrivateCvStorageException;
import com.nexus.catalog.application.port.PrivateCvStorageService;
import com.nexus.catalog.domain.model.CatalogActorRole;
import com.nexus.catalog.domain.model.CvDocumentType;
import com.nexus.catalog.domain.model.CvFileStatus;
import com.nexus.catalog.domain.model.JobApplicationStatus;
import com.nexus.catalog.infrastructure.exception.CatalogErrorCode;
import com.nexus.catalog.infrastructure.persistence.JobApplicationCvFileJpaEntity;
import com.nexus.catalog.infrastructure.persistence.JobApplicationCvFileJpaRepository;
import com.nexus.catalog.infrastructure.persistence.JobApplicationJpaEntity;
import com.nexus.catalog.infrastructure.persistence.JobApplicationJpaRepository;
import com.nexus.catalog.infrastructure.persistence.PostgresConstraintViolationInspector;
import com.nexus.catalog.infrastructure.persistence.ProductJpaEntity;
import com.nexus.catalog.infrastructure.persistence.ProductJpaRepository;
import com.nexus.common.exception.BusinessException;
import jakarta.persistence.EntityManager;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;
import java.time.ZonedDateTime;
import java.util.HashMap;
import java.util.HexFormat;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.lang.Nullable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.multipart.MultipartFile;

/**
 * Application service implementation for BE2-04 Job Applications and Private CV workflows.
 *
 * <p>Transaction & concurrency design:
 * <ul>
 *   <li>{@link #uploadCv} avoids wrapping S3/MinIO I/O in an active DB transaction, commits via
 *   {@link TransactionTemplate} and invokes {@link PrivateCvStorageService#deleteQuietly} in catch
 *   if DB insert or commit fails.</li>
 *   <li>{@link #submitApplication} reads {@code products} without row-level locking so unrelated
 *   applicants never serialize on hot job listings, attaches the CV via conditional atomic update,
 *   and translates V18 partial unique indexes accurately via {@link PostgresConstraintViolationInspector}.</li>
 *   <li>{@link #withdrawApplication} and {@link #updateApplicationStatus} acquire
 *   {@code PESSIMISTIC_WRITE} locks via {@code findByIdForUpdate}.</li>
 * </ul>
 */
@Service
public class JobApplicationServiceImpl implements JobApplicationService {

    static final int MAX_PENDING_UPLOADED_CVS_PER_APPLICANT = 5;
    static final Duration STALE_UPLOAD_TTL = Duration.ofHours(24);
    private static final int DEFAULT_PAGE_SIZE = 20;
    private static final int MAX_PAGE_SIZE = 100;
    private static final String APPLICATION_RESOURCE_PREFIX = "/api/v1/job-applications/";
    private static final String CV_CANONICAL_PREFIX = "/api/v1/job-applications/cv/";

    private final ProductJpaRepository productRepository;
    private final ProductDomainEligibilityPolicy domainEligibilityPolicy;
    private final JobApplicationJpaRepository jobApplicationRepository;
    private final JobApplicationCvFileJpaRepository cvFileRepository;
    private final PrivateCvStorageService privateCvStorage;
    private final PostgresConstraintViolationInspector constraintInspector;
    private final TransactionTemplate transactionTemplate;
    private final TransactionTemplate readOnlyTemplate;
    @Nullable
    private final EntityManager entityManager;

    @Autowired
    public JobApplicationServiceImpl(
            ProductJpaRepository productRepository,
            ProductDomainEligibilityPolicy domainEligibilityPolicy,
            JobApplicationJpaRepository jobApplicationRepository,
            JobApplicationCvFileJpaRepository cvFileRepository,
            PrivateCvStorageService privateCvStorage,
            PostgresConstraintViolationInspector constraintInspector,
            PlatformTransactionManager transactionManager,
            @Nullable EntityManager entityManager
    ) {
        this.productRepository = productRepository;
        this.domainEligibilityPolicy = domainEligibilityPolicy;
        this.jobApplicationRepository = jobApplicationRepository;
        this.cvFileRepository = cvFileRepository;
        this.privateCvStorage = privateCvStorage;
        this.constraintInspector = constraintInspector;
        this.entityManager = entityManager;
        this.transactionTemplate = new TransactionTemplate(transactionManager);
        TransactionTemplate readOnly = new TransactionTemplate(transactionManager);
        readOnly.setReadOnly(true);
        readOnly.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRED);
        this.readOnlyTemplate = readOnly;
    }

    public JobApplicationServiceImpl(
            ProductJpaRepository productRepository,
            ProductDomainEligibilityPolicy domainEligibilityPolicy,
            JobApplicationJpaRepository jobApplicationRepository,
            JobApplicationCvFileJpaRepository cvFileRepository,
            PrivateCvStorageService privateCvStorage,
            PostgresConstraintViolationInspector constraintInspector,
            PlatformTransactionManager transactionManager
    ) {
        this(
                productRepository,
                domainEligibilityPolicy,
                jobApplicationRepository,
                cvFileRepository,
                privateCvStorage,
                constraintInspector,
                transactionManager,
                null
        );
    }

    @Override
    public CvUploadResponse uploadCv(UUID applicantId, MultipartFile file) {
        requireAuthenticatedActor(applicantId);
        if (file == null || file.isEmpty() || file.getSize() <= 0) {
            throw new BusinessException(CatalogErrorCode.CV_FILE_REQUIRED);
        }
        if (file.getSize() > CvDocumentType.MAX_FILE_SIZE_BYTES) {
            throw new BusinessException(CatalogErrorCode.CV_FILE_TOO_LARGE);
        }
        byte[] content;
        try {
            content = file.getBytes();
        } catch (IOException ex) {
            throw new BusinessException(CatalogErrorCode.CV_FILE_INVALID);
        }
        return uploadCv(applicantId, file.getOriginalFilename(), file.getContentType(), content);
    }

    @Override
    public CvUploadResponse uploadCv(
            UUID applicantId,
            String originalFilename,
            String declaredContentType,
            byte[] content
    ) {
        requireAuthenticatedActor(applicantId);

        CvDocumentType documentType = CvDocumentType.validateAndDetect(
                content,
                originalFilename,
                declaredContentType
        );
        String safeFilename = CvDocumentType.sanitizeOriginalFilename(originalFilename, documentType);
        String sha256Checksum = computeSha256Hex(content);
        Instant now = Instant.now();

        cleanupStalePendingUploads(applicantId, now);

        UUID keyToken = UUID.randomUUID();
        String objectKey = buildDeterministicObjectKey(applicantId, keyToken, documentType, now);

        try {
            privateCvStorage.putPrivate(objectKey, content, documentType.mediaType());
        } catch (PrivateCvStorageException ex) {
            throw new BusinessException(CatalogErrorCode.MEDIA_STORAGE_UNAVAILABLE);
        }

        try {
            CvUploadResponse response = transactionTemplate.execute(status -> {
                JobApplicationCvFileJpaEntity saved = cvFileRepository.saveAndFlush(
                        JobApplicationCvFileJpaEntity.builder()
                                .applicantId(applicantId)
                                .objectKey(objectKey)
                                .originalFilename(safeFilename)
                                .contentType(documentType.mediaType())
                                .fileSize(content.length)
                                .sha256Checksum(sha256Checksum)
                                .status(CvFileStatus.UPLOADED)
                                .build()
                );
                return new CvUploadResponse(
                        saved.getId(),
                        saved.getOriginalFilename(),
                        saved.getContentType(),
                        saved.getFileSize(),
                        saved.getSha256Checksum(),
                        saved.getCreatedAt()
                );
            });
            if (response == null) {
                privateCvStorage.deleteQuietly(objectKey);
                throw new BusinessException(CatalogErrorCode.CATALOG_DATA_INVALID);
            }
            return response;
        } catch (RuntimeException ex) {
            privateCvStorage.deleteQuietly(objectKey);
            throw ex;
        }
    }

    @Override
    public JobApplicationResponse submitApplication(
            UUID productId,
            UUID applicantId,
            SubmitJobApplicationRequest request
    ) {
        requireAuthenticatedActor(applicantId);
        if (productId == null || request == null || request.cvFileId() == null) {
            throw new BusinessException(CatalogErrorCode.INVALID_REQUEST);
        }
        validateCanonicalCvUrlIfPresent(request.cvUrl(), request.cvFileId());

        String normalizedFullName = requireNonBlankTrimmed(request.fullName(), 150);
        String normalizedEmail = requireNonBlankTrimmed(request.email(), 150);
        String normalizedPhone = requireNonBlankTrimmed(request.phone(), 30);
        String normalizedCoverLetter = trimToNull(request.coverLetter());

        try {
            return Objects.requireNonNull(transactionTemplate.execute(status -> {
                ProductJpaEntity product = productRepository.findByIdAndDeletedAtIsNull(productId)
                        .orElseThrow(() -> new BusinessException(CatalogErrorCode.PRODUCT_NOT_FOUND));

                domainEligibilityPolicy.requireEligibleForJobApplication(product);

                if (applicantId.equals(product.getSellerId())) {
                    throw new BusinessException(CatalogErrorCode.JOB_SELF_APPLICATION_FORBIDDEN);
                }

                if (jobApplicationRepository.existsByProductIdAndApplicantIdAndStatusIn(
                        productId, applicantId, JobApplicationStatus.ACTIVE_STATUSES)) {
                    throw new BusinessException(CatalogErrorCode.JOB_APPLICATION_DUPLICATE);
                }

                JobApplicationCvFileJpaEntity cvFile = cvFileRepository.findById(request.cvFileId())
                        .orElseThrow(() -> new BusinessException(CatalogErrorCode.CV_FILE_INVALID));

                if (!applicantId.equals(cvFile.getApplicantId())
                        || cvFile.getStatus() == CvFileStatus.DELETED) {
                    throw new BusinessException(CatalogErrorCode.CV_FILE_INVALID);
                }
                if (cvFile.getStatus() == CvFileStatus.ATTACHED) {
                    throw new BusinessException(CatalogErrorCode.CV_FILE_ALREADY_ATTACHED);
                }

                int updatedCount = cvFileRepository.markAttachedIfUploaded(cvFile.getId(), applicantId);
                if (updatedCount == 0) {
                    throw new BusinessException(CatalogErrorCode.CV_FILE_ALREADY_ATTACHED);
                }

                String canonicalCvUrl = CV_CANONICAL_PREFIX + cvFile.getId();
                JobApplicationJpaEntity saved = jobApplicationRepository.saveAndFlush(
                        JobApplicationJpaEntity.builder()
                                .productId(productId)
                                .applicantId(applicantId)
                                .fullName(normalizedFullName)
                                .email(normalizedEmail)
                                .phone(normalizedPhone)
                                .cvUrl(canonicalCvUrl)
                                .cvFileId(cvFile.getId())
                                .cvFileName(cvFile.getOriginalFilename())
                                .coverLetter(normalizedCoverLetter)
                                .status(JobApplicationStatus.PENDING)
                                .build()
                );

                return toResponse(saved, product.getName());
            }));
        } catch (DataIntegrityViolationException ex) {
            throw translateSubmitConstraintViolation(ex);
        }
    }

    @Override
    public PageResponse<JobApplicationResponse> listMyApplications(
            UUID applicantId,
            JobApplicationStatus status,
            UUID productId,
            int page,
            int limit
    ) {
        requireAuthenticatedActor(applicantId);
        Pageable pageable = createPageable(page, limit);
        return Objects.requireNonNull(readOnlyTemplate.execute(tx -> {
            Page<JobApplicationJpaEntity> entities =
                    jobApplicationRepository.findApplicantApplications(applicantId, productId, status, pageable);
            return mapPageWithProductNames(entities);
        }));
    }

    @Override
    public JobApplicationResponse getApplicationDetail(
            UUID applicationId,
            UUID actorId,
            CatalogActorRole role
    ) {
        requireAuthenticatedActor(actorId);
        if (applicationId == null) {
            throw new BusinessException(CatalogErrorCode.INVALID_REQUEST);
        }
        return Objects.requireNonNull(readOnlyTemplate.execute(tx -> {
            JobApplicationJpaEntity application = jobApplicationRepository.findById(applicationId)
                    .orElseThrow(() -> new BusinessException(CatalogErrorCode.JOB_APPLICATION_NOT_FOUND));
            ProductJpaEntity product = productRepository.findById(application.getProductId()).orElse(null);

            if (!canAccessApplication(application, product, actorId, role)) {
                throw new BusinessException(CatalogErrorCode.JOB_APPLICATION_ACCESS_DENIED);
            }
            return toResponse(application, product != null ? product.getName() : null);
        }));
    }

    @Override
    public JobApplicationResponse withdrawApplication(UUID applicationId, UUID applicantId) {
        requireAuthenticatedActor(applicantId);
        if (applicationId == null) {
            throw new BusinessException(CatalogErrorCode.INVALID_REQUEST);
        }
        return Objects.requireNonNull(transactionTemplate.execute(tx -> {
            JobApplicationJpaEntity application = jobApplicationRepository.findByIdForUpdate(applicationId)
                    .orElseThrow(() -> new BusinessException(CatalogErrorCode.JOB_APPLICATION_NOT_FOUND));

            if (!applicantId.equals(application.getApplicantId())) {
                throw new BusinessException(CatalogErrorCode.JOB_APPLICATION_ACCESS_DENIED);
            }
            if (!application.getStatus().canTransitionTo(JobApplicationStatus.WITHDRAWN, true)) {
                throw new BusinessException(CatalogErrorCode.JOB_APPLICATION_INVALID_STATE_TRANSITION);
            }

            application.setStatus(JobApplicationStatus.WITHDRAWN);
            JobApplicationJpaEntity saved = jobApplicationRepository.saveAndFlush(application);
            String productName = productRepository.findById(saved.getProductId())
                    .map(ProductJpaEntity::getName)
                    .orElse(null);
            return toResponse(saved, productName);
        }));
    }

    @Override
    public PageResponse<JobApplicationResponse> listSellerProductApplications(
            UUID productId,
            UUID actorId,
            CatalogActorRole role,
            JobApplicationStatus status,
            int page,
            int limit
    ) {
        requireSellerOrAdmin(actorId, role);
        if (productId == null) {
            throw new BusinessException(CatalogErrorCode.INVALID_REQUEST);
        }
        Pageable pageable = createPageable(page, limit);
        return Objects.requireNonNull(readOnlyTemplate.execute(tx -> {
            ProductJpaEntity product = productRepository.findByIdAndDeletedAtIsNull(productId)
                    .orElseThrow(() -> new BusinessException(CatalogErrorCode.PRODUCT_NOT_FOUND));
            if (role != CatalogActorRole.ADMIN && !actorId.equals(product.getSellerId())) {
                throw new BusinessException(CatalogErrorCode.UNAUTHORIZED_PRODUCT_ACCESS);
            }
            Page<JobApplicationJpaEntity> entities =
                    jobApplicationRepository.findProductApplications(productId, status, pageable);
            return PageResponse.from(entities.map(app -> toResponse(app, product.getName())));
        }));
    }

    @Override
    public JobApplicationResponse updateApplicationStatus(
            UUID applicationId,
            UUID actorId,
            CatalogActorRole role,
            UpdateJobApplicationStatusRequest request
    ) {
        requireSellerOrAdmin(actorId, role);
        if (applicationId == null || request == null || request.status() == null) {
            throw new BusinessException(CatalogErrorCode.INVALID_REQUEST);
        }
        return Objects.requireNonNull(transactionTemplate.execute(tx -> {
            JobApplicationJpaEntity application = jobApplicationRepository.findByIdForUpdate(applicationId)
                    .orElseThrow(() -> new BusinessException(CatalogErrorCode.JOB_APPLICATION_NOT_FOUND));

            ProductJpaEntity product = productRepository.findById(application.getProductId())
                    .orElseThrow(() -> new BusinessException(CatalogErrorCode.PRODUCT_NOT_FOUND));

            if (role != CatalogActorRole.ADMIN && !actorId.equals(product.getSellerId())) {
                throw new BusinessException(CatalogErrorCode.JOB_APPLICATION_ACCESS_DENIED);
            }

            if (!application.getStatus().canTransitionTo(request.status(), false)) {
                throw new BusinessException(CatalogErrorCode.JOB_APPLICATION_INVALID_STATE_TRANSITION);
            }

            application.setStatus(request.status());
            JobApplicationJpaEntity saved = jobApplicationRepository.saveAndFlush(application);
            return toResponse(saved, product.getName());
        }));
    }

    @Override
    public CvDownloadResource downloadApplicationCv(
            UUID applicationId,
            UUID actorId,
            CatalogActorRole role
    ) {
        requireAuthenticatedActor(actorId);
        if (applicationId == null) {
            throw new BusinessException(CatalogErrorCode.INVALID_REQUEST);
        }

        JobApplicationCvFileJpaEntity cvFile = readOnlyTemplate.execute(tx -> {
            JobApplicationJpaEntity application = jobApplicationRepository.findById(applicationId)
                    .orElseThrow(() -> new BusinessException(CatalogErrorCode.JOB_APPLICATION_NOT_FOUND));
            ProductJpaEntity product = productRepository.findById(application.getProductId()).orElse(null);

            if (!canAccessApplication(application, product, actorId, role)) {
                throw new BusinessException(CatalogErrorCode.CV_ACCESS_DENIED);
            }

            if (application.getCvFileId() == null) {
                throw new BusinessException(CatalogErrorCode.CV_FILE_NOT_FOUND);
            }

            JobApplicationCvFileJpaEntity file = cvFileRepository.findById(application.getCvFileId())
                    .orElseThrow(() -> new BusinessException(CatalogErrorCode.CV_FILE_NOT_FOUND));
            if (file.getStatus() == CvFileStatus.DELETED) {
                throw new BusinessException(CatalogErrorCode.CV_FILE_NOT_FOUND);
            }
            return file;
        });

        return openDownloadStream(Objects.requireNonNull(cvFile));
    }

    @Override
    public CvDownloadResource downloadCvByFileId(
            UUID cvFileId,
            UUID actorId,
            CatalogActorRole role
    ) {
        requireAuthenticatedActor(actorId);
        if (cvFileId == null) {
            throw new BusinessException(CatalogErrorCode.INVALID_REQUEST);
        }

        JobApplicationCvFileJpaEntity cvFile = readOnlyTemplate.execute(tx -> {
            JobApplicationCvFileJpaEntity file = cvFileRepository.findById(cvFileId)
                    .orElseThrow(() -> new BusinessException(CatalogErrorCode.CV_FILE_NOT_FOUND));
            if (file.getStatus() == CvFileStatus.DELETED) {
                throw new BusinessException(CatalogErrorCode.CV_FILE_NOT_FOUND);
            }

            boolean isOwner = actorId.equals(file.getApplicantId());
            boolean isAdmin = role == CatalogActorRole.ADMIN;
            if (isOwner || isAdmin) {
                return file;
            }

            if (file.getStatus() == CvFileStatus.ATTACHED
                    && role == CatalogActorRole.SELLER
                    && jobApplicationRepository.existsByCvFileIdAndProductSellerId(cvFileId, actorId)) {
                return file;
            }

            throw new BusinessException(CatalogErrorCode.CV_ACCESS_DENIED);
        });

        return openDownloadStream(Objects.requireNonNull(cvFile));
    }

    private CvDownloadResource openDownloadStream(JobApplicationCvFileJpaEntity cvFile) {
        try {
            InputStream stream = privateCvStorage.openStream(cvFile.getObjectKey());
            CvDocumentType docType = "application/pdf".equalsIgnoreCase(cvFile.getContentType())
                    ? CvDocumentType.PDF
                    : CvDocumentType.DOCX;
            String safeFilename = CvDocumentType.sanitizeOriginalFilename(cvFile.getOriginalFilename(), docType);
            return new CvDownloadResource(stream, safeFilename, cvFile.getContentType(), cvFile.getFileSize());
        } catch (PrivateCvObjectNotFoundException ex) {
            throw new BusinessException(CatalogErrorCode.CV_FILE_NOT_FOUND);
        } catch (PrivateCvStorageException ex) {
            throw new BusinessException(CatalogErrorCode.MEDIA_STORAGE_UNAVAILABLE);
        }
    }

    private void cleanupStalePendingUploads(UUID applicantId, Instant now) {
        Instant staleCutoff = now.minus(STALE_UPLOAD_TTL);
        List<JobApplicationCvFileJpaEntity> candidates = loadPendingUploadsForApplicant(applicantId, staleCutoff);
        if (candidates == null || candidates.isEmpty()) {
            return;
        }

        int totalPending = candidates.size();
        int keepLimit = MAX_PENDING_UPLOADED_CVS_PER_APPLICANT - 1;
        for (int i = 0; i < totalPending; i++) {
            JobApplicationCvFileJpaEntity candidate = candidates.get(i);
            boolean expired = candidate.getCreatedAt() != null && candidate.getCreatedAt().isBefore(staleCutoff);
            boolean overQuota = (totalPending - i) > keepLimit;
            if (!expired && !overQuota) {
                continue;
            }
            Integer markedDeleted = transactionTemplate.execute(
                    tx -> cvFileRepository.markDeletedIfUnattached(candidate.getId()));
            if (markedDeleted != null && markedDeleted == 1) {
                privateCvStorage.deleteQuietly(candidate.getObjectKey());
            }
        }
    }

    private List<JobApplicationCvFileJpaEntity> loadPendingUploadsForApplicant(UUID applicantId, Instant staleCutoff) {
        if (entityManager != null) {
            return readOnlyTemplate.execute(tx -> entityManager.createQuery("""
                    SELECT f FROM JobApplicationCvFileJpaEntity f
                    WHERE f.applicantId = :applicantId
                      AND f.status = :status
                    ORDER BY f.createdAt ASC, f.id ASC
                    """, JobApplicationCvFileJpaEntity.class)
                    .setParameter("applicantId", applicantId)
                    .setParameter("status", CvFileStatus.UPLOADED)
                    .getResultList());
        }
        List<JobApplicationCvFileJpaEntity> stale =
                readOnlyTemplate.execute(tx -> cvFileRepository.findByStatusAndCreatedAtBefore(
                        CvFileStatus.UPLOADED, staleCutoff));
        if (stale == null) {
            return List.of();
        }
        return stale.stream()
                .filter(f -> applicantId.equals(f.getApplicantId()))
                .toList();
    }

    private RuntimeException translateSubmitConstraintViolation(DataIntegrityViolationException ex) {
        if (constraintInspector.isConstraintViolation(
                ex, PostgresConstraintViolationInspector.UQ_JOB_APPLICATIONS_ACTIVE_PRODUCT_APPLICANT)) {
            return new BusinessException(CatalogErrorCode.JOB_APPLICATION_DUPLICATE);
        }
        if (constraintInspector.isConstraintViolation(
                ex, PostgresConstraintViolationInspector.UQ_JOB_APPLICATIONS_CV_FILE_ID)) {
            return new BusinessException(CatalogErrorCode.CV_FILE_ALREADY_ATTACHED);
        }
        return ex;
    }

    private void validateCanonicalCvUrlIfPresent(String cvUrl, UUID cvFileId) {
        if (cvUrl == null || cvUrl.isBlank()) {
            return;
        }
        String trimmed = cvUrl.trim();
        String expected = CV_CANONICAL_PREFIX + cvFileId;
        if (!trimmed.equals(expected)) {
            throw new BusinessException(CatalogErrorCode.CV_FILE_INVALID);
        }
    }

    private boolean canAccessApplication(
            JobApplicationJpaEntity application,
            ProductJpaEntity product,
            UUID actorId,
            CatalogActorRole role
    ) {
        if (actorId.equals(application.getApplicantId())) {
            return true;
        }
        if (role == CatalogActorRole.ADMIN) {
            return true;
        }
        return role == CatalogActorRole.SELLER
                && product != null
                && actorId.equals(product.getSellerId());
    }

    private PageResponse<JobApplicationResponse> mapPageWithProductNames(Page<JobApplicationJpaEntity> entities) {
        Set<UUID> productIds = entities.getContent().stream()
                .map(JobApplicationJpaEntity::getProductId)
                .collect(Collectors.toSet());
        Map<UUID, String> namesById = new HashMap<>();
        if (!productIds.isEmpty()) {
            for (ProductJpaEntity product : productRepository.findAllById(productIds)) {
                namesById.put(product.getId(), product.getName());
            }
        }
        return PageResponse.from(entities.map(app -> toResponse(app, namesById.get(app.getProductId()))));
    }

    private JobApplicationResponse toResponse(JobApplicationJpaEntity entity, String productName) {
        String downloadUrl = entity.getCvFileId() != null
                ? APPLICATION_RESOURCE_PREFIX + entity.getId() + "/cv"
                : null;
        return new JobApplicationResponse(
                entity.getId(),
                entity.getProductId(),
                productName,
                entity.getApplicantId(),
                entity.getFullName(),
                entity.getEmail(),
                entity.getPhone(),
                entity.getCvFileId(),
                entity.getCvFileName(),
                downloadUrl,
                entity.getCoverLetter(),
                entity.getStatus(),
                entity.getCreatedAt(),
                entity.getUpdatedAt()
        );
    }

    private static Pageable createPageable(int page, int limit) {
        int normalizedPage = Math.max(0, page);
        int normalizedLimit = limit <= 0 ? DEFAULT_PAGE_SIZE : Math.min(limit, MAX_PAGE_SIZE);
        Sort sort = Sort.by(Sort.Order.desc("createdAt"), Sort.Order.desc("id"));
        return PageRequest.of(normalizedPage, normalizedLimit, sort);
    }

    private static void requireAuthenticatedActor(UUID actorId) {
        if (actorId == null) {
            throw new BusinessException(CatalogErrorCode.UNAUTHENTICATED_PRODUCT_ACCESS);
        }
    }

    private static void requireSellerOrAdmin(UUID actorId, CatalogActorRole role) {
        requireAuthenticatedActor(actorId);
        if (role != CatalogActorRole.SELLER && role != CatalogActorRole.ADMIN) {
            throw new BusinessException(CatalogErrorCode.UNAUTHORIZED_PRODUCT_ACCESS);
        }
    }

    private static String requireNonBlankTrimmed(String value, int maxLength) {
        if (value == null || value.isBlank()) {
            throw new BusinessException(CatalogErrorCode.INVALID_REQUEST);
        }
        String trimmed = value.trim();
        if (trimmed.length() > maxLength) {
            throw new BusinessException(CatalogErrorCode.INVALID_REQUEST);
        }
        return trimmed;
    }

    private static String trimToNull(String value) {
        if (value == null || value.isBlank()) {
            return null;
        }
        return value.trim();
    }

    private static String buildDeterministicObjectKey(
            UUID applicantId,
            UUID keyToken,
            CvDocumentType documentType,
            Instant now
    ) {
        ZonedDateTime utc = ZonedDateTime.ofInstant(now, ZoneOffset.UTC);
        return "cv/%s/%d/%02d/%s%s".formatted(
                applicantId,
                utc.getYear(),
                utc.getMonthValue(),
                keyToken,
                documentType.fileExtension()
        );
    }

    private static String computeSha256Hex(byte[] bytes) {
        try {
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            return HexFormat.of().formatHex(digest.digest(bytes));
        } catch (NoSuchAlgorithmException ex) {
            throw new IllegalStateException("SHA-256 algorithm unavailable", ex);
        }
    }
}
