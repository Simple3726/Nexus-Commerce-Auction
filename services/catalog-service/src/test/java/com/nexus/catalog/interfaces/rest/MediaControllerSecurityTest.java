package com.nexus.catalog.interfaces.rest;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyBoolean;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doNothing;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.nexus.catalog.application.dto.response.MediaFileResponse;
import com.nexus.catalog.application.service.MediaService;
import com.nexus.catalog.infrastructure.config.SecurityConfig;
import com.nexus.catalog.infrastructure.exception.CatalogErrorCode;
import com.nexus.common.api.GlobalExceptionHandler;
import com.nexus.common.exception.BusinessException;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.context.annotation.Import;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.test.web.servlet.MockMvc;

@WebMvcTest(MediaController.class)
@Import({SecurityConfig.class, GlobalExceptionHandler.class, MediaExceptionHandler.class})
class MediaControllerSecurityTest {

    @Autowired
    private MockMvc mockMvc;

    @MockBean
    private MediaService mediaService;

    @MockBean
    private JwtDecoder jwtDecoder;

    private static MockMultipartFile image() {
        return new MockMultipartFile("files", "front.jpg", "image/jpeg", new byte[] {1, 2, 3});
    }

    @Test
    void guestGets401() throws Exception {
        mockMvc.perform(multipart("/api/v1/media/images").file(image()))
                .andExpect(status().isUnauthorized());
        verifyNoInteractions(mediaService);
    }

    @Test
    void buyerGets403() throws Exception {
        when(jwtDecoder.decode("buyer-token")).thenReturn(jwt(UUID.randomUUID(), "BUYER"));

        mockMvc.perform(multipart("/api/v1/media/images").file(image())
                        .header("Authorization", "Bearer buyer-token"))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.error.code").value("CAT_MEDIA_UNAUTHORIZED"));
        verifyNoInteractions(mediaService);
    }

    @Test
    void sellerGets201WithUploadedImages() throws Exception {
        UUID sellerId = UUID.randomUUID();
        when(jwtDecoder.decode("seller-token")).thenReturn(jwt(sellerId, "SELLER"));
        when(mediaService.uploadImages(eq(sellerId), any())).thenReturn(List.of(
                new MediaFileResponse("med_1", "front.jpg", "http://localhost:9000/b/products/x.jpg", "image/jpeg", 3)));

        mockMvc.perform(multipart("/api/v1/media/images").file(image())
                        .header("Authorization", "Bearer seller-token"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.message").value("Images uploaded successfully"))
                .andExpect(jsonPath("$.data[0].mediaId").value("med_1"))
                .andExpect(jsonPath("$.data[0].url").value("http://localhost:9000/b/products/x.jpg"))
                .andExpect(jsonPath("$.data[0].contentType").value("image/jpeg"))
                .andExpect(jsonPath("$.data[0].size").value(3));
        // Owner always comes from the JWT subject, never from the request.
        verify(mediaService).uploadImages(eq(sellerId), any());
    }

    @Test
    void adminIsAllowed() throws Exception {
        when(jwtDecoder.decode("admin-token")).thenReturn(jwt(UUID.randomUUID(), "ADMIN"));

        mockMvc.perform(multipart("/api/v1/media/images").file(image())
                        .header("Authorization", "Bearer admin-token"))
                .andExpect(status().isCreated());
    }

    @Test
    void businessRuleViolationsKeepTheirStatus() throws Exception {
        when(jwtDecoder.decode("seller-token")).thenReturn(jwt(UUID.randomUUID(), "SELLER"));
        when(mediaService.uploadImages(any(), any()))
                .thenThrow(new BusinessException(CatalogErrorCode.MEDIA_UNSUPPORTED_TYPE));

        mockMvc.perform(multipart("/api/v1/media/images").file(image())
                        .header("Authorization", "Bearer seller-token"))
                .andExpect(status().isUnsupportedMediaType())
                .andExpect(jsonPath("$.error.code").value("CAT_MEDIA_UNSUPPORTED_TYPE"));
    }

    @Test
    void missingFilesFieldIsHandledByService() throws Exception {
        when(jwtDecoder.decode("seller-token")).thenReturn(jwt(UUID.randomUUID(), "SELLER"));
        when(mediaService.uploadImages(any(), eq(null)))
                .thenThrow(new BusinessException(CatalogErrorCode.MEDIA_FILES_REQUIRED));

        mockMvc.perform(multipart("/api/v1/media/images")
                        .header("Authorization", "Bearer seller-token"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.code").value("CAT_MEDIA_FILES_REQUIRED"));
    }

    @Test
    void buyerCanUploadKycDocument() throws Exception {
        UUID buyerId = UUID.randomUUID();
        when(jwtDecoder.decode("buyer-token")).thenReturn(jwt(buyerId, "BUYER"));
        when(mediaService.uploadKycDocument(eq(buyerId), any(), eq("cccd_front"), eq("https://cdn.test/kyc/old.jpg")))
                .thenReturn(new MediaFileResponse(
                        "med_kyc_1",
                        "cccd-front.jpg",
                        "https://nexuscommerce.online/nexus-product-images/kyc/u1/cccd_front/2026/11/abc.jpg",
                        "image/jpeg",
                        3));

        MockMultipartFile kycFile = new MockMultipartFile("file", "cccd-front.jpg", "image/jpeg", new byte[] {1, 2, 3});
        mockMvc.perform(multipart("/api/v1/media/kyc-documents")
                        .file(kycFile)
                        .param("documentType", "cccd_front")
                        .param("previousUrl", "https://cdn.test/kyc/old.jpg")
                        .header("Authorization", "Bearer buyer-token"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.url")
                        .value("https://nexuscommerce.online/nexus-product-images/kyc/u1/cccd_front/2026/11/abc.jpg"));
        verify(mediaService).uploadKycDocument(eq(buyerId), any(), eq("cccd_front"), eq("https://cdn.test/kyc/old.jpg"));
    }

    @Test
    void buyerCanDeleteOwnKycDocument() throws Exception {
        UUID buyerId = UUID.randomUUID();
        String targetUrl = "https://cdn.test/kyc/" + buyerId + "/cccd_front/2026/11/abc.jpg";
        when(jwtDecoder.decode("buyer-token")).thenReturn(jwt(buyerId, "BUYER"));
        doNothing().when(mediaService).deleteKycDocument(eq(buyerId), eq(targetUrl));

        mockMvc.perform(delete("/api/v1/media/kyc-documents")
                        .param("target", targetUrl)
                        .header("Authorization", "Bearer buyer-token"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.message").value("KYC document deleted successfully"));

        verify(mediaService).deleteKycDocument(eq(buyerId), eq(targetUrl));
    }

    @Test
    void guestCannotDeleteKycDocument() throws Exception {
        mockMvc.perform(delete("/api/v1/media/kyc-documents").param("target", "med_123"))
                .andExpect(status().isUnauthorized());
        verifyNoInteractions(mediaService);
    }

    @Test
    void oversizedImageReturns413MediaFileTooLarge() throws Exception {
        when(jwtDecoder.decode("seller-token")).thenReturn(jwt(UUID.randomUUID(), "SELLER"));
        when(mediaService.uploadImages(any(), any()))
                .thenThrow(new BusinessException(CatalogErrorCode.MEDIA_FILE_TOO_LARGE, "Each image must be at most 5 MB"));

        mockMvc.perform(multipart("/api/v1/media/images").file(image())
                        .header("Authorization", "Bearer seller-token"))
                .andExpect(status().isPayloadTooLarge())
                .andExpect(jsonPath("$.error.code").value("CAT_MEDIA_FILE_TOO_LARGE"));
    }

    @Test
    void guestCannotUploadKycDocument() throws Exception {
        MockMultipartFile kycFile = new MockMultipartFile("file", "cccd-front.jpg", "image/jpeg", new byte[] {1, 2, 3});
        mockMvc.perform(multipart("/api/v1/media/kyc-documents").file(kycFile))
                .andExpect(status().isUnauthorized());
        verifyNoInteractions(mediaService);
    }

    @Test
    void deleteGuestGets401() throws Exception {
        mockMvc.perform(delete("/api/v1/media/images/med_123"))
                .andExpect(status().isUnauthorized());
        verifyNoInteractions(mediaService);
    }

    @Test
    void deleteBuyerGets403() throws Exception {
        when(jwtDecoder.decode("buyer-token")).thenReturn(jwt(UUID.randomUUID(), "BUYER"));

        mockMvc.perform(delete("/api/v1/media/images/med_123")
                        .header("Authorization", "Bearer buyer-token"))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.error.code").value("CAT_MEDIA_UNAUTHORIZED"));
        verifyNoInteractions(mediaService);
    }

    @Test
    void deleteSellerGets200() throws Exception {
        UUID sellerId = UUID.randomUUID();
        when(jwtDecoder.decode("seller-token")).thenReturn(jwt(sellerId, "SELLER"));
        doNothing().when(mediaService).deleteImage(eq(sellerId), eq(false), eq("med_123"));

        mockMvc.perform(delete("/api/v1/media/images/med_123")
                        .header("Authorization", "Bearer seller-token"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.message").value("Image deleted successfully"));

        verify(mediaService).deleteImage(eq(sellerId), eq(false), eq("med_123"));
    }

    @Test
    void deleteAdminGets200() throws Exception {
        UUID adminId = UUID.randomUUID();
        when(jwtDecoder.decode("admin-token")).thenReturn(jwt(adminId, "ADMIN"));
        doNothing().when(mediaService).deleteImage(eq(adminId), eq(true), eq("med_123"));

        mockMvc.perform(delete("/api/v1/media/images/med_123")
                        .header("Authorization", "Bearer admin-token"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true));

        verify(mediaService).deleteImage(eq(adminId), eq(true), eq("med_123"));
    }

    private static Jwt jwt(UUID subject, String role) {
        return Jwt.withTokenValue("t")
                .header("alg", "none")
                .subject(subject.toString())
                .claim("role", role)
                .issuedAt(Instant.now())
                .expiresAt(Instant.now().plusSeconds(600))
                .build();
    }
}
