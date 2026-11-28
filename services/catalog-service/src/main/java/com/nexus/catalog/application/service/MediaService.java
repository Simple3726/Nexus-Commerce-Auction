package com.nexus.catalog.application.service;

import com.nexus.catalog.application.dto.response.MediaFileResponse;
import java.util.List;
import java.util.UUID;
import org.springframework.web.multipart.MultipartFile;

public interface MediaService {

    /**
     * Validates every file, then uploads them to object storage under the owner's folder.
     * Either all files are stored or none are (a failed batch is rolled back best-effort).
     *
     * @param ownerId the authenticated user (JWT subject) that owns the uploaded objects
     */
    List<MediaFileResponse> uploadImages(UUID ownerId, List<MultipartFile> files);

    /**
     * Validates and uploads a single user avatar image under {@code avatars/{ownerId}/...},
     * automatically cleaning up previous avatar objects owned by the same user after upload succeeds.
     * Available to any authenticated user (BUYER, SELLER, ADMIN).
     */
    MediaFileResponse uploadAvatar(UUID ownerId, MultipartFile file);

    /**
     * Validates and uploads a single KYC verification document image under {@code kyc/{ownerId}/...}.
     * Available to any authenticated user (BUYER applying for seller KYC, SELLER, ADMIN).
     */
    default MediaFileResponse uploadKycDocument(UUID ownerId, MultipartFile file) {
        return uploadKycDocument(ownerId, file, null, null);
    }

    /**
     * Validates and uploads a single KYC verification document image under {@code kyc/{ownerId}/...}
     * (or {@code kyc/{ownerId}/{slot}/...} when {@code documentType} is specified), cleaning up superseded
     * KYC objects owned by the same user after upload succeeds.
     *
     * @param ownerId      the authenticated user (JWT subject)
     * @param file         uploaded image (JPEG/PNG/WEBP, max 5 MB)
     * @param documentType optional slot ({@code cccd_front}, {@code cccd_back}, {@code tax_document})
     * @param previousUrl  optional previous KYC URL/key/mediaId being replaced by the caller
     */
    MediaFileResponse uploadKycDocument(UUID ownerId, MultipartFile file, String documentType, String previousUrl);

    /**
     * Deletes a KYC verification document strictly within the caller's own {@code kyc/{ownerId}/} scope.
     */
    void deleteKycDocument(UUID ownerId, String mediaIdOrUrl);

    /**
     * Deletes an uploaded image from object storage and cleans up product_images association if present.
     *
     * @param actorId the authenticated user (JWT subject) requesting deletion
     * @param isAdmin whether the caller has administrator privileges
     * @param imageId media identifier or object key to delete
     */
    void deleteImage(UUID actorId, boolean isAdmin, String imageId);
}
