package com.nexus.catalog.interfaces.rest;

import com.nexus.catalog.application.dto.response.MediaFileResponse;
import com.nexus.catalog.application.service.MediaService;
import com.nexus.catalog.infrastructure.exception.CatalogErrorCode;
import com.nexus.common.api.ApiResponse;
import com.nexus.common.exception.BusinessException;
import com.nexus.common.logging.TraceIdFilter;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.util.List;
import java.util.UUID;
import org.slf4j.MDC;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

@RestController
@RequestMapping("/api/v1/media")
@Tag(name = "Media", description = "Image upload and management in S3-compatible object storage")
public class MediaController {

    private final MediaService mediaService;

    public MediaController(MediaService mediaService) {
        this.mediaService = mediaService;
    }

    @PostMapping(value = "/images", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @Operation(summary = "Upload one or more product images",
            description = "SELLER or ADMIN. Multipart field 'files' (repeat the key for several images). "
                    + "JPEG/PNG/WEBP/GIF/BMP/AVIF/HEIC/TIFF only, max 5 MB per file, max 8 files per request.")
    public ResponseEntity<ApiResponse<List<MediaFileResponse>>> uploadImages(
            @RequestParam(value = "files", required = false) List<MultipartFile> files,
            Authentication auth) {
        Jwt jwt = requireJwt(auth);
        requireSellerOrAdmin(jwt);
        List<MediaFileResponse> uploaded = mediaService.uploadImages(extractUserId(jwt), files);
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.ok("Images uploaded successfully", uploaded, MDC.get(TraceIdFilter.MDC_KEY)));
    }

    @PostMapping(value = "/avatar", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @Operation(summary = "Upload user avatar image",
            description = "Any authenticated user (BUYER, SELLER, ADMIN). Multipart field 'file'. "
                    + "JPEG/PNG/WEBP/GIF/BMP/AVIF/HEIC/TIFF only, max 5 MB. Automatically removes previous avatar objects owned by the user.")
    public ResponseEntity<ApiResponse<MediaFileResponse>> uploadAvatar(
            @RequestParam(value = "file", required = false) MultipartFile file,
            Authentication auth) {
        Jwt jwt = requireJwt(auth);
        MediaFileResponse uploaded = mediaService.uploadAvatar(extractUserId(jwt), file);
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.ok("Avatar uploaded successfully", uploaded, MDC.get(TraceIdFilter.MDC_KEY)));
    }

    @PostMapping(value = "/kyc-documents", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @Operation(summary = "Upload KYC verification document image",
            description = "Any authenticated user (BUYER applying for seller KYC, SELLER, ADMIN). "
                    + "Multipart field 'file' (JPEG/PNG/WEBP/GIF/BMP/AVIF/HEIC/TIFF only, max 5 MB). Optional 'documentType' "
                    + "(cccd_front, cccd_back, tax_document) and 'previousUrl' enable deterministic cleanup of replaced objects.")
    public ResponseEntity<ApiResponse<MediaFileResponse>> uploadKycDocument(
            @RequestParam(value = "file", required = false) MultipartFile file,
            @RequestParam(value = "documentType", required = false) String documentType,
            @RequestParam(value = "previousUrl", required = false) String previousUrl,
            Authentication auth) {
        Jwt jwt = requireJwt(auth);
        MediaFileResponse uploaded = mediaService.uploadKycDocument(
                extractUserId(jwt), file, documentType, previousUrl);
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.ok("KYC document uploaded successfully", uploaded, MDC.get(TraceIdFilter.MDC_KEY)));
    }

    @DeleteMapping("/kyc-documents")
    @Operation(summary = "Delete caller's uploaded KYC verification document",
            description = "Any authenticated user. Deletes a KYC image strictly within caller ownership scope by URL, key, or mediaId.")
    public ApiResponse<Void> deleteKycDocument(
            @Parameter(description = "URL, object key, or mediaId of the KYC image to delete")
            @RequestParam("target") String target,
            Authentication auth) {
        Jwt jwt = requireJwt(auth);
        mediaService.deleteKycDocument(extractUserId(jwt), target);
        return ApiResponse.okMsg("KYC document deleted successfully", MDC.get(TraceIdFilter.MDC_KEY));
    }

    @DeleteMapping("/images/{id}")
    @Operation(summary = "Delete uploaded image",
            description = "SELLER or ADMIN. Deletes an uploaded image within caller ownership scope by mediaId or key.")
    public ApiResponse<Void> deleteImage(
            @Parameter(description = "ID of the image (mediaId or storage key)", example = "med_12345678-1234-1234-1234-123456789abc")
            @PathVariable String id,
            Authentication auth) {
        Jwt jwt = requireJwt(auth);
        requireSellerOrAdmin(jwt);
        UUID currentUserId = extractUserId(jwt);
        boolean isAdmin = "ADMIN".equalsIgnoreCase(jwt.getClaimAsString("role"));
        mediaService.deleteImage(currentUserId, isAdmin, id);
        return ApiResponse.okMsg("Image deleted successfully", MDC.get(TraceIdFilter.MDC_KEY));
    }

    private Jwt requireJwt(Authentication auth) {
        if (auth instanceof JwtAuthenticationToken token && auth.isAuthenticated()) {
            return token.getToken();
        }
        throw new BusinessException(CatalogErrorCode.UNAUTHENTICATED_MEDIA_ACCESS);
    }

    private void requireSellerOrAdmin(Jwt jwt) {
        String role = jwt.getClaimAsString("role");
        if (!"SELLER".equalsIgnoreCase(role) && !"ADMIN".equalsIgnoreCase(role)) {
            throw new BusinessException(CatalogErrorCode.UNAUTHORIZED_MEDIA_ACCESS);
        }
    }

    private UUID extractUserId(Jwt jwt) {
        try {
            return UUID.fromString(jwt.getSubject());
        } catch (IllegalArgumentException | NullPointerException ex) {
            throw new BusinessException(CatalogErrorCode.UNAUTHENTICATED_MEDIA_ACCESS, "JWT subject must be a UUID");
        }
    }
}
