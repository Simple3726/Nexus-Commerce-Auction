package com.nexus.catalog.interfaces.rest;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.nexus.catalog.application.dto.request.UpdateJobApplicationStatusRequest;
import com.nexus.catalog.application.dto.response.JobApplicationResponse;
import com.nexus.catalog.application.dto.response.PageResponse;
import com.nexus.catalog.application.service.JobApplicationService;
import com.nexus.catalog.domain.model.CatalogActorRole;
import com.nexus.catalog.domain.model.JobApplicationStatus;
import com.nexus.catalog.infrastructure.config.SecurityConfig;
import com.nexus.catalog.interfaces.rest.support.Be204ExceptionHandler;
import com.nexus.catalog.interfaces.rest.support.CatalogActorResolver;
import com.nexus.common.api.GlobalExceptionHandler;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.test.web.servlet.MockMvc;

@WebMvcTest(SellerJobApplicationController.class)
@Import({
        SecurityConfig.class,
        CatalogActorResolver.class,
        Be204ExceptionHandler.class,
        GlobalExceptionHandler.class
})
class SellerJobApplicationControllerSecurityTest {

    @Autowired
    private MockMvc mockMvc;

    @MockBean
    private JobApplicationService jobApplicationService;

    @MockBean
    private JwtDecoder jwtDecoder;

    @Test
    @DisplayName("Anonymous gets 401 and BUYER gets 403 on Seller Job Application endpoints")
    void anonymousAndBuyerBlocked() throws Exception {
        UUID id = UUID.randomUUID();
        mockMvc.perform(get("/api/v1/seller/products/{productId}/job-applications", id))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(patch("/api/v1/seller/job-applications/{applicationId}/status", id)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"status\":\"REVIEWING\"}"))
                .andExpect(status().isUnauthorized());

        when(jwtDecoder.decode("buyer-token")).thenReturn(jwt(UUID.randomUUID(), "BUYER"));
        mockMvc.perform(get("/api/v1/seller/products/{productId}/job-applications", id)
                        .header("Authorization", "Bearer buyer-token"))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.error.code").value("CAT_UNAUTHORIZED_ACCESS"));
        mockMvc.perform(patch("/api/v1/seller/job-applications/{applicationId}/status", id)
                        .header("Authorization", "Bearer buyer-token")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"status\":\"REVIEWING\"}"))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.error.code").value("CAT_UNAUTHORIZED_ACCESS"));

        verifyNoInteractions(jobApplicationService);
    }

    @Test
    @DisplayName("SELLER and ADMIN succeed and invalid status/pagination return 400")
    void sellerAdminSuccessAndValidation() throws Exception {
        UUID sellerId = UUID.randomUUID();
        UUID adminId = UUID.randomUUID();
        UUID productId = UUID.randomUUID();
        UUID appId = UUID.randomUUID();

        when(jwtDecoder.decode("seller-token")).thenReturn(jwt(sellerId, "SELLER"));
        when(jwtDecoder.decode("admin-token")).thenReturn(jwt(adminId, "ADMIN"));

        JobApplicationResponse item = new JobApplicationResponse(
                appId, productId, "Job Title", UUID.randomUUID(),
                "Applicant", "a@nexus.vn", "0901234567", UUID.randomUUID(),
                "cv.pdf", "/api/v1/job-applications/" + appId + "/cv",
                null, JobApplicationStatus.REVIEWING, Instant.now(), Instant.now()
        );
        when(jobApplicationService.listSellerProductApplications(productId, sellerId, CatalogActorRole.SELLER, null, 0, 20))
                .thenReturn(new PageResponse<>(List.of(item), 0, 20, 1L, 1));
        when(jobApplicationService.updateApplicationStatus(
                appId, adminId, CatalogActorRole.ADMIN,
                new UpdateJobApplicationStatusRequest(JobApplicationStatus.REVIEWING)))
                .thenReturn(item);

        mockMvc.perform(get("/api/v1/seller/products/{productId}/job-applications", productId)
                        .header("Authorization", "Bearer seller-token"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.items[0].id").value(appId.toString()));

        mockMvc.perform(patch("/api/v1/seller/job-applications/{applicationId}/status", appId)
                        .header("Authorization", "Bearer admin-token")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"status\":\"REVIEWING\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("REVIEWING"));

        mockMvc.perform(patch("/api/v1/seller/job-applications/{applicationId}/status", appId)
                        .header("Authorization", "Bearer seller-token")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"status\":\"BOGUS\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.code").value("COMMON_VALIDATION"));

        mockMvc.perform(get("/api/v1/seller/products/{productId}/job-applications", productId)
                        .param("limit", "150")
                        .header("Authorization", "Bearer seller-token"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.code").value("COMMON_VALIDATION"));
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
