package com.nexus.catalog.interfaces.rest;

import com.nexus.catalog.application.dto.response.MediaFileResponse;
import com.nexus.catalog.application.service.MediaService;
import com.nexus.catalog.infrastructure.exception.CatalogErrorCode;
import com.nexus.common.api.ApiResponse;
import com.nexus.common.exception.BusinessException;
import com.nexus.common.logging.TraceIdFilter;
import io.swagger.v3.oas.annotations.Operation;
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
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

@RestController
@RequestMapping("/api/v1/media")
@Tag(name = "Media", description = "Image upload to S3-compatible object storage")
public class MediaController {

    private final MediaService mediaService;

    public MediaController(MediaService mediaService) {
        this.mediaService = mediaService;
    }

    @PostMapping(value = "/images", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @Operation(summary = "Upload one or more product images",
            description = "SELLER or ADMIN. Multipart field 'files' (repeat the key for several images). "
                    + "JPEG/PNG/WEBP only, max 10 MB per file, max 8 files per request.")
    public ResponseEntity<ApiResponse<List<MediaFileResponse>>> uploadImages(
            @RequestParam(value = "files", required = false) List<MultipartFile> files,
            Authentication auth) {
        Jwt jwt = requireJwt(auth);
        requireSellerOrAdmin(jwt);
        List<MediaFileResponse> uploaded = mediaService.uploadImages(extractUserId(jwt), files);
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.ok("Images uploaded successfully", uploaded, MDC.get(TraceIdFilter.MDC_KEY)));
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

