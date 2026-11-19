package com.nexus.catalog.application.service;

import com.nexus.catalog.application.dto.request.SubmitJobApplicationRequest;
import com.nexus.catalog.application.dto.request.UpdateJobApplicationStatusRequest;
import com.nexus.catalog.application.dto.response.CvDownloadResource;
import com.nexus.catalog.application.dto.response.CvUploadResponse;
import com.nexus.catalog.application.dto.response.JobApplicationResponse;
import com.nexus.catalog.application.dto.response.PageResponse;
import com.nexus.catalog.domain.model.CatalogActorRole;
import com.nexus.catalog.domain.model.JobApplicationStatus;
import java.util.UUID;
import org.springframework.web.multipart.MultipartFile;

/**
 * Application service covering Job Application and Private CV use cases
 * ({@code API 01..06}, {@code API 13}, {@code API 14a}, {@code API 14b}).
 */
public interface JobApplicationService {

    /**
     * API 13: Validates binary CV (PDF/DOCX, {@code <= 10MB}), cleans up stale unattached uploads
     * for the applicant, stores in private object storage, and persists metadata.
     */
    CvUploadResponse uploadCv(UUID applicantId, MultipartFile file);

    /**
     * Byte-array overload of API 13 for non-servlet callers and deterministic unit tests.
     */
    CvUploadResponse uploadCv(
            UUID applicantId,
            String originalFilename,
            String declaredContentType,
            byte[] content
    );

    /**
     * API 01: Submits a job application for a public {@code JOBS} product.
     */
    JobApplicationResponse submitApplication(
            UUID productId,
            UUID applicantId,
            SubmitJobApplicationRequest request
    );

    /**
     * API 02: Lists applications submitted by the authenticated applicant.
     */
    PageResponse<JobApplicationResponse> listMyApplications(
            UUID applicantId,
            JobApplicationStatus status,
            UUID productId,
            int page,
            int limit
    );

    /**
     * API 03: Retrieves a single job application for the applicant owner, product seller owner, or admin.
     */
    JobApplicationResponse getApplicationDetail(
            UUID applicationId,
            UUID actorId,
            CatalogActorRole role
    );

    /**
     * API 04: Withdraws an active application owned by the authenticated applicant.
     */
    JobApplicationResponse withdrawApplication(UUID applicationId, UUID applicantId);

    /**
     * API 05: Lists applications on a specific product for its seller owner or an admin.
     */
    PageResponse<JobApplicationResponse> listSellerProductApplications(
            UUID productId,
            UUID actorId,
            CatalogActorRole role,
            JobApplicationStatus status,
            int page,
            int limit
    );

    /**
     * API 06: Transitions an application status on behalf of the product seller owner or an admin.
     */
    JobApplicationResponse updateApplicationStatus(
            UUID applicationId,
            UUID actorId,
            CatalogActorRole role,
            UpdateJobApplicationStatusRequest request
    );

    /**
     * API 14a: Streams the CV associated with a job application to an authorized actor.
     */
    CvDownloadResource downloadApplicationCv(
            UUID applicationId,
            UUID actorId,
            CatalogActorRole role
    );

    /**
     * API 14b: Streams a CV directly by {@code cvFileId} under strict {@code UPLOADED} vs {@code ATTACHED} ACLs.
     */
    CvDownloadResource downloadCvByFileId(
            UUID cvFileId,
            UUID actorId,
            CatalogActorRole role
    );
}
