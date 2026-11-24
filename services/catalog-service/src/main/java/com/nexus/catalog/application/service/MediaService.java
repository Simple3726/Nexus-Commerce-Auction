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
     * Validates and uploads a single user avatar image under {@code avatars/{ownerId}/...}.
     * Available to any authenticated user (BUYER, SELLER, ADMIN).
     */
    MediaFileResponse uploadAvatar(UUID ownerId, MultipartFile file);

    /**
     * Validates and uploads a single KYC verification document image under {@code kyc/{ownerId}/...}.
     * Available to any authenticated user (BUYER applying for seller KYC, SELLER, ADMIN).
     */
    MediaFileResponse uploadKycDocument(UUID ownerId, MultipartFile file);

    /**
     * Deletes an uploaded image from object storage and cleans up product_images association if present.
     *
     * @param actorId the authenticated user (JWT subject) requesting deletion
     * @param isAdmin whether the caller has administrator privileges
     * @param imageId media identifier or object key to delete
     */
    void deleteImage(UUID actorId, boolean isAdmin, String imageId);
}
