package com.nexus.catalog.interfaces.rest;

import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.not;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.nexus.catalog.application.dto.request.SubmitJobApplicationRequest;
import com.nexus.catalog.application.dto.response.CvDownloadResource;
import com.nexus.catalog.application.dto.response.CvUploadResponse;
import com.nexus.catalog.application.dto.response.JobApplicationResponse;
import com.nexus.catalog.application.dto.response.PageResponse;
import com.nexus.catalog.application.service.JobApplicationService;
import com.nexus.catalog.domain.model.CatalogActorRole;
import com.nexus.catalog.domain.model.JobApplicationStatus;
import com.nexus.catalog.infrastructure.config.SecurityConfig;
import com.nexus.catalog.infrastructure.exception.CatalogErrorCode;
import com.nexus.catalog.interfaces.rest.support.Be204ExceptionHandler;
import com.nexus.catalog.interfaces.rest.support.CatalogActorResolver;
import com.nexus.common.api.GlobalExceptionHandler;
import com.nexus.common.exception.BusinessException;
import java.io.ByteArrayInputStream;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicBoolean;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.security.oauth2.jwt.BadJwtException;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.web.multipart.MaxUploadSizeExceededException;

@WebMvcTest(JobApplicationController.class)
@Import({
        SecurityConfig.class,
        CatalogActorResolver.class,
        Be204ExceptionHandler.class,
        GlobalExceptionHandler.class
})
class JobApplicationControllerSecurityTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @MockBean
    private JobApplicationService jobApplicationService;

    @MockBean
    private JwtDecoder jwtDecoder;

    @Test
    @DisplayName("Anonymous and invalid JWT requests are rejected with 401 across API 01..04, 13, 14a, 14b")
    void anonymousAndInvalidJwtRejected() throws Exception {
        UUID id = UUID.randomUUID();

        mockMvc.perform(post("/api/v1/products/{productId}/apply", id)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(get("/api/v1/job-applications/me"))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(get("/api/v1/job-applications/{applicationId}", id))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(patch("/api/v1/job-applications/{applicationId}/withdraw", id))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(multipart("/api/v1/job-applications/cv/upload")
                        .file(new MockMultipartFile("file", "cv.pdf", "application/pdf", "%PDF-1.4\n%%EOF".getBytes())))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(get("/api/v1/job-applications/{applicationId}/cv", id))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(get("/api/v1/job-applications/cv/{cvFileId}", id))
                .andExpect(status().isUnauthorized());

        when(jwtDecoder.decode("bad-jwt")).thenThrow(new BadJwtException("invalid signature"));
        mockMvc.perform(get("/api/v1/job-applications/me")
                        .header("Authorization", "Bearer bad-jwt"))
                .andExpect(status().isUnauthorized());

        when(jwtDecoder.decode("bad-sub")).thenReturn(rawJwt("not-a-uuid", "BUYER"));
        mockMvc.perform(get("/api/v1/job-applications/me")
                        .header("Authorization", "Bearer bad-sub"))
                .andExpect(status().isUnauthorized());

        when(jwtDecoder.decode("missing-role")).thenReturn(rawJwt(UUID.randomUUID().toString(), null));
        mockMvc.perform(get("/api/v1/job-applications/me")
                        .header("Authorization", "Bearer missing-role"))
                .andExpect(status().isForbidden());

        verifyNoInteractions(jobApplicationService);
    }

    @Test
    @DisplayName("API 01..04 ignore spoofed identity headers and enforce JSON & query validation cleanly (no 500s)")
    void submitListDetailWithdrawAndValidation() throws Exception {
        UUID realUserId = UUID.randomUUID();
        UUID spoofedUserId = UUID.randomUUID();
        UUID productId = UUID.randomUUID();
        UUID cvFileId = UUID.randomUUID();
        UUID appId = UUID.randomUUID();

        when(jwtDecoder.decode("buyer-token")).thenReturn(jwt(realUserId, "BUYER"));

        JobApplicationResponse sample = new JobApplicationResponse(
                appId, productId, "Senior Architect", realUserId,
                "Nguyen Van A", "a@nexus.vn", "+84901234567",
                cvFileId, "resume.pdf", "/api/v1/job-applications/" + appId + "/cv",
                "Cover", JobApplicationStatus.PENDING, Instant.now(), Instant.now()
        );
        when(jobApplicationService.submitApplication(eq(productId), eq(realUserId), any()))
                .thenReturn(sample);

        SubmitJobApplicationRequest validReq = new SubmitJobApplicationRequest(
                "Nguyen Van A", "a@nexus.vn", "+84901234567", cvFileId, "Cover");
        mockMvc.perform(post("/api/v1/products/{productId}/apply", productId)
                        .header("Authorization", "Bearer buyer-token")
                        .header("X-User-Id", spoofedUserId.toString())
                        .header("X-Role", "ADMIN")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(validReq)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.applicantId").value(realUserId.toString()))
                .andExpect(jsonPath("$.data.cvDownloadUrl").value("/api/v1/job-applications/" + appId + "/cv"));

        verify(jobApplicationService).submitApplication(eq(productId), eq(realUserId), any());

        // Validation error -> 400 COMMON_VALIDATION
        mockMvc.perform(post("/api/v1/products/{productId}/apply", productId)
                        .header("Authorization", "Bearer buyer-token")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"fullName\":\"\",\"email\":\"not-email\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.code").value("COMMON_VALIDATION"));

        // Invalid UUID -> 400
        mockMvc.perform(get("/api/v1/job-applications/not-a-uuid")
                        .header("Authorization", "Bearer buyer-token"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.code").value("COMMON_VALIDATION"));

        // Pagination bounds -> 400 (must not throw 500)
        mockMvc.perform(get("/api/v1/job-applications/me")
                        .param("page", "-1")
                        .header("Authorization", "Bearer buyer-token"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.code").value("COMMON_VALIDATION"));

        mockMvc.perform(get("/api/v1/job-applications/me")
                        .param("limit", "101")
                        .header("Authorization", "Bearer buyer-token"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.code").value("COMMON_VALIDATION"));

        // Valid API 02, 03, 04
        when(jobApplicationService.listMyApplications(realUserId, JobApplicationStatus.PENDING, productId, 0, 20))
                .thenReturn(new PageResponse<>(List.of(sample), 0, 20, 1L, 1));
        mockMvc.perform(get("/api/v1/job-applications/me")
                        .param("status", "PENDING")
                        .param("productId", productId.toString())
                        .header("Authorization", "Bearer buyer-token"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.items[0].id").value(appId.toString()));

        when(jobApplicationService.getApplicationDetail(appId, realUserId, CatalogActorRole.BUYER))
                .thenReturn(sample);
        mockMvc.perform(get("/api/v1/job-applications/{applicationId}", appId)
                        .header("Authorization", "Bearer buyer-token"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.id").value(appId.toString()));

        JobApplicationResponse withdrawn = new JobApplicationResponse(
                appId, productId, "Senior Architect", realUserId,
                "Nguyen Van A", "a@nexus.vn", "+84901234567",
                cvFileId, "resume.pdf", "/api/v1/job-applications/" + appId + "/cv",
                "Cover", JobApplicationStatus.WITHDRAWN, Instant.now(), Instant.now()
        );
        when(jobApplicationService.withdrawApplication(appId, realUserId)).thenReturn(withdrawn);
        mockMvc.perform(patch("/api/v1/job-applications/{applicationId}/withdraw", appId)
                        .header("Authorization", "Bearer buyer-token"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("WITHDRAWN"));
    }

    @Test
    @DisplayName("API 13 & API 14a/14b enforce upload validation, 413 handling, binary security headers, and stream closing")
    void cvUploadAndHardenedDownload() throws Exception {
        UUID buyerId = UUID.randomUUID();
        UUID appId = UUID.randomUUID();
        UUID cvFileId = UUID.randomUUID();
        when(jwtDecoder.decode("buyer-token")).thenReturn(jwt(buyerId, "BUYER"));

        byte[] pdfBytes = "%PDF-1.4\nPrivate CV\n%%EOF".getBytes(StandardCharsets.US_ASCII);
        CvUploadResponse uploadResp = new CvUploadResponse(
                cvFileId, "resume.pdf", "application/pdf", pdfBytes.length, "a".repeat(64), Instant.now());
        when(jobApplicationService.uploadCv(eq(buyerId), any())).thenReturn(uploadResp);

        mockMvc.perform(multipart("/api/v1/job-applications/cv/upload")
                        .file(new MockMultipartFile("file", "resume.pdf", "application/pdf", pdfBytes))
                        .header("Authorization", "Bearer buyer-token"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.data.cvFileId").value(cvFileId.toString()))
                .andExpect(content().string(not(containsString("nexus-private-cvs"))));

        // MaxUploadSizeExceededException -> 413 CAT_CV_FILE_TOO_LARGE
        doThrow(new MaxUploadSizeExceededException(10 * 1024 * 1024L))
                .when(jobApplicationService).uploadCv(eq(buyerId), any());
        mockMvc.perform(multipart("/api/v1/job-applications/cv/upload")
                        .file(new MockMultipartFile("file", "huge.pdf", "application/pdf", new byte[]{1}))
                        .header("Authorization", "Bearer buyer-token"))
                .andExpect(status().isPayloadTooLarge())
                .andExpect(jsonPath("$.error.code").value("CAT_CV_FILE_TOO_LARGE"));

        // Missing file -> 400 CAT_CV_FILE_REQUIRED
        doThrow(new BusinessException(CatalogErrorCode.CV_FILE_REQUIRED))
                .when(jobApplicationService).uploadCv(eq(buyerId), any());
        mockMvc.perform(multipart("/api/v1/job-applications/cv/upload")
                        .header("Authorization", "Bearer buyer-token"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.code").value("CAT_CV_FILE_REQUIRED"));

        // API 14a binary stream closes properly and sets defensive headers without objectKey leakage
        AtomicBoolean streamClosed = new AtomicBoolean(false);
        ByteArrayInputStream trackedStream = new ByteArrayInputStream(pdfBytes) {
            @Override
            public void close() throws java.io.IOException {
                streamClosed.set(true);
                super.close();
            }
        };
        when(jobApplicationService.downloadApplicationCv(appId, buyerId, CatalogActorRole.BUYER))
                .thenReturn(new CvDownloadResource(trackedStream, "resume.pdf", "application/pdf", pdfBytes.length));

        mockMvc.perform(get("/api/v1/job-applications/{applicationId}/cv", appId)
                        .header("Authorization", "Bearer buyer-token"))
                .andExpect(status().isOk())
                .andExpect(header().string("Content-Type", "application/pdf"))
                .andExpect(header().string("Content-Disposition", containsString("attachment")))
                .andExpect(header().string("Content-Disposition", containsString("resume.pdf")))
                .andExpect(header().string("X-Content-Type-Options", "nosniff"))
                .andExpect(header().string("Cache-Control", containsString("no-store")))
                .andExpect(header().string("Pragma", "no-cache"))
                .andExpect(header().string("Content-Security-Policy", "default-src 'none'; sandbox"))
                .andExpect(content().bytes(pdfBytes));
        org.assertj.core.api.Assertions.assertThat(streamClosed).isTrue();

        // API 14b unauthorized seller gets 403 CAT_CV_ACCESS_DENIED
        UUID sellerId = UUID.randomUUID();
        when(jwtDecoder.decode("seller-token")).thenReturn(jwt(sellerId, "SELLER"));
        when(jobApplicationService.downloadCvByFileId(cvFileId, sellerId, CatalogActorRole.SELLER))
                .thenThrow(new BusinessException(CatalogErrorCode.CV_ACCESS_DENIED));
        mockMvc.perform(get("/api/v1/job-applications/cv/{cvFileId}", cvFileId)
                        .header("Authorization", "Bearer seller-token"))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.error.code").value("CAT_CV_ACCESS_DENIED"));
    }

    private static Jwt jwt(UUID userId, String role) {
        return rawJwt(userId.toString(), role);
    }

    private static Jwt rawJwt(String subject, String role) {
        Instant now = Instant.now();
        var builder = Jwt.withTokenValue("mock-jwt-token")
                .header("alg", "RS256")
                .claim("sub", subject)
                .issuedAt(now)
                .expiresAt(now.plusSeconds(3600));
        if (role != null) {
            builder.claim("role", role);
        }
        return builder.build();
    }
}
