package com.nexus.catalog.interfaces.rest;

import com.nexus.catalog.application.dto.request.SubmitJobApplicationRequest;
import com.nexus.catalog.application.dto.response.CvDownloadResource;
import com.nexus.catalog.application.dto.response.CvUploadResponse;
import com.nexus.catalog.application.dto.response.JobApplicationResponse;
import com.nexus.catalog.application.dto.response.PageResponse;
import com.nexus.catalog.application.service.JobApplicationService;
import com.nexus.catalog.domain.model.JobApplicationStatus;
import com.nexus.catalog.interfaces.rest.support.CatalogActorResolver;
import com.nexus.catalog.interfaces.rest.support.CatalogActorResolver.AuthenticatedCatalogActor;
import com.nexus.common.api.ApiResponse;
import com.nexus.common.logging.TraceIdFilter;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import java.nio.charset.StandardCharsets;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.slf4j.MDC;
import org.springframework.core.io.InputStreamResource;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

@RestController
@Validated
@RequiredArgsConstructor
@Tag(name = "Job Applications", description = "Buyer/Applicant job application & private CV endpoints (BE2-04)")
public class JobApplicationController {

    private final JobApplicationService jobApplicationService;
    private final CatalogActorResolver actorResolver;

    @PostMapping("/api/v1/products/{productId}/apply")
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "API 01 – Submit a job application for a JOBS listing")
    public ApiResponse<JobApplicationResponse> submitApplication(
            @PathVariable UUID productId,
            @Valid @RequestBody SubmitJobApplicationRequest request,
            Authentication authentication
    ) {
        AuthenticatedCatalogActor actor = actorResolver.resolve(authentication);
        JobApplicationResponse data =
                jobApplicationService.submitApplication(productId, actor.userId(), request);
        return ApiResponse.ok("Job application submitted successfully", data, traceId());
    }

    @GetMapping("/api/v1/job-applications/me")
    @Operation(summary = "API 02 – List my submitted job applications")
    public ApiResponse<PageResponse<JobApplicationResponse>> listMyApplications(
            @RequestParam(required = false) JobApplicationStatus status,
            @RequestParam(required = false) UUID productId,
            @RequestParam(defaultValue = "0") @Min(0) int page,
            @RequestParam(defaultValue = "20") @Min(1) @Max(100) int limit,
            Authentication authentication
    ) {
        AuthenticatedCatalogActor actor = actorResolver.resolve(authentication);
        PageResponse<JobApplicationResponse> data =
                jobApplicationService.listMyApplications(actor.userId(), status, productId, page, limit);
        return ApiResponse.ok(data, traceId());
    }

    @GetMapping("/api/v1/job-applications/{applicationId}")
    @Operation(summary = "API 03 – Get job application detail (Applicant, Product Seller Owner, or Admin)")
    public ApiResponse<JobApplicationResponse> getApplicationDetail(
            @PathVariable UUID applicationId,
            Authentication authentication
    ) {
        AuthenticatedCatalogActor actor = actorResolver.resolve(authentication);
        JobApplicationResponse data =
                jobApplicationService.getApplicationDetail(applicationId, actor.userId(), actor.role());
        return ApiResponse.ok(data, traceId());
    }

    @PatchMapping("/api/v1/job-applications/{applicationId}/withdraw")
    @Operation(summary = "API 04 – Withdraw an active job application")
    public ApiResponse<JobApplicationResponse> withdrawApplication(
            @PathVariable UUID applicationId,
            Authentication authentication
    ) {
        AuthenticatedCatalogActor actor = actorResolver.resolve(authentication);
        JobApplicationResponse data =
                jobApplicationService.withdrawApplication(applicationId, actor.userId());
        return ApiResponse.ok("Job application withdrawn successfully", data, traceId());
    }

    @PostMapping(value = "/api/v1/job-applications/cv/upload", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "API 13 – Upload validated PDF or DOCX CV into private storage")
    public ApiResponse<CvUploadResponse> uploadCv(
            @RequestParam(value = "file", required = false) MultipartFile file,
            Authentication authentication
    ) {
        AuthenticatedCatalogActor actor = actorResolver.resolve(authentication);
        CvUploadResponse data = jobApplicationService.uploadCv(actor.userId(), file);
        return ApiResponse.ok("CV uploaded successfully", data, traceId());
    }

    @GetMapping("/api/v1/job-applications/{applicationId}/cv")
    @Operation(summary = "API 14a – Download CV attached to a job application (authorized actors only)")
    public ResponseEntity<InputStreamResource> downloadApplicationCv(
            @PathVariable UUID applicationId,
            Authentication authentication
    ) {
        AuthenticatedCatalogActor actor = actorResolver.resolve(authentication);
        CvDownloadResource resource =
                jobApplicationService.downloadApplicationCv(applicationId, actor.userId(), actor.role());
        return buildDownloadResponse(resource);
    }

    @GetMapping("/api/v1/job-applications/cv/{cvFileId}")
    @Operation(summary = "API 14b – Download CV directly by cvFileId (strict UPLOADED vs ATTACHED ACL)")
    public ResponseEntity<InputStreamResource> downloadCvByFileId(
            @PathVariable UUID cvFileId,
            Authentication authentication
    ) {
        AuthenticatedCatalogActor actor = actorResolver.resolve(authentication);
        CvDownloadResource resource =
                jobApplicationService.downloadCvByFileId(cvFileId, actor.userId(), actor.role());
        return buildDownloadResponse(resource);
    }

    private ResponseEntity<InputStreamResource> buildDownloadResponse(CvDownloadResource resource) {
        ContentDisposition disposition = ContentDisposition.attachment()
                .filename(resource.fileName(), StandardCharsets.UTF_8)
                .build();
        HttpHeaders headers = new HttpHeaders();
        headers.setContentDisposition(disposition);
        headers.setContentType(MediaType.parseMediaType(resource.contentType()));
        headers.setContentLength(resource.fileSize());
        headers.set("X-Content-Type-Options", "nosniff");
        headers.setCacheControl("private, no-store, no-cache, must-revalidate");
        headers.setPragma("no-cache");
        headers.set("Content-Security-Policy", "default-src 'none'; sandbox");

        return ResponseEntity.ok()
                .headers(headers)
                .body(new InputStreamResource(resource.contentStream()));
    }

    private static String traceId() {
        return MDC.get(TraceIdFilter.MDC_KEY);
    }
}
