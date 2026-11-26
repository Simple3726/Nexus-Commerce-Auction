package com.nexus.catalog.application.service;

import com.nexus.catalog.application.dto.response.MediaFileResponse;
import com.nexus.catalog.application.port.ObjectStorageService;
import com.nexus.catalog.application.port.ObjectStorageService.ObjectStorageException;
import com.nexus.catalog.application.port.ObjectStorageService.StoredObject;
import com.nexus.catalog.domain.model.ImageType;
import com.nexus.catalog.infrastructure.exception.CatalogErrorCode;
import com.nexus.catalog.infrastructure.persistence.ProductImageJpaEntity;
import com.nexus.catalog.infrastructure.persistence.ProductImageJpaRepository;
import com.nexus.common.exception.BusinessException;
import java.io.IOException;
import java.io.InputStream;
import java.time.Instant;
import java.time.ZoneOffset;
import java.time.ZonedDateTime;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

@Service
public class MediaServiceImpl implements MediaService {

    private static final Logger log = LoggerFactory.getLogger(MediaServiceImpl.class);

    public static final int MAX_FILES_PER_REQUEST = 8;
    public static final long MAX_FILE_SIZE_BYTES = 5L * 1024 * 1024; // 5 MB (aligned with Spec & Frontend)
    public static final int MAX_DISPLAY_NAME_LENGTH = 120;
    /** Maximum active KYC images per user (CCCD front, CCCD back, Business/Tax license) for legacy flat uploads. */
    public static final int MAX_RETAINED_KYC_OBJECTS = 3;

    private static final Map<String, String> KYC_SLOT_ALIASES = Map.ofEntries(
            Map.entry("cccd_front", "cccd_front"),
            Map.entry("cccd-front", "cccd_front"),
            Map.entry("cccdfront", "cccd_front"),
            Map.entry("cccdfronturl", "cccd_front"),
            Map.entry("id_front", "cccd_front"),
            Map.entry("cccd_back", "cccd_back"),
            Map.entry("cccd-back", "cccd_back"),
            Map.entry("cccdback", "cccd_back"),
            Map.entry("cccdbackurl", "cccd_back"),
            Map.entry("id_back", "cccd_back"),
            Map.entry("tax_document", "tax_document"),
            Map.entry("tax-document", "tax_document"),
            Map.entry("taxdocument", "tax_document"),
            Map.entry("taxdocumenturl", "tax_document"),
            Map.entry("business_license", "tax_document"),
            Map.entry("business-license", "tax_document"),
            Map.entry("businesslicense", "tax_document"),
            Map.entry("businesslicenseurl", "tax_document"));

    private final ObjectStorageService storage;
    private final ProductImageJpaRepository imageRepository;

    @Autowired
    public MediaServiceImpl(ObjectStorageService storage,
                            @Autowired(required = false) ProductImageJpaRepository imageRepository) {
        this.storage = storage;
        this.imageRepository = imageRepository;
    }

    public MediaServiceImpl(ObjectStorageService storage) {
        this(storage, null);
    }

    @Override
    public List<MediaFileResponse> uploadImages(UUID ownerId, List<MultipartFile> files) {
        return uploadBatch("products", ownerId, null, validate(files)).stream()
                .map(UploadedMedia::response)
                .toList();
    }

    @Override
    public MediaFileResponse uploadAvatar(UUID ownerId, MultipartFile file) {
        List<ValidatedImage> validated = validate(file == null ? List.of() : List.of(file));
        UploadedMedia uploaded = uploadBatch("avatars", ownerId, null, validated).get(0);
        cleanupPrefixExcept("avatars/" + ownerId + "/", uploaded.key());
        return uploaded.response();
    }

    @Override
    public MediaFileResponse uploadKycDocument(UUID ownerId, MultipartFile file) {
        return uploadKycDocument(ownerId, file, null, null);
    }

    @Override
    public MediaFileResponse uploadKycDocument(UUID ownerId, MultipartFile file, String documentType, String previousUrl) {
        String slot = normalizeKycSlot(documentType);
        List<ValidatedImage> validated = validate(file == null ? List.of() : List.of(file));
        UploadedMedia uploaded = uploadBatch("kyc", ownerId, slot, validated).get(0);

        String ownerKycPrefix = "kyc/" + ownerId + "/";
        deletePreviousOwnerObjectQuietly(ownerKycPrefix, previousUrl, uploaded.key());
        if (slot != null) {
            cleanupPrefixExcept(ownerKycPrefix + slot + "/", uploaded.key());
        } else {
            pruneOldObjectsBeyondLimit(ownerKycPrefix, uploaded.key(), MAX_RETAINED_KYC_OBJECTS);
        }
        return uploaded.response();
    }

    @Override
    public void deleteKycDocument(UUID ownerId, String mediaIdOrUrl) {
        if (mediaIdOrUrl == null || mediaIdOrUrl.isBlank()) {
            throw new BusinessException(CatalogErrorCode.INVALID_REQUEST, "KYC document reference cannot be blank");
        }
        String ownerKycPrefix = "kyc/" + ownerId + "/";
        Optional<String> directKey = extractOwnedKey(ownerKycPrefix, mediaIdOrUrl);
        String keyToDelete;
        if (directKey.isPresent()) {
            keyToDelete = directKey.get();
        } else {
            String trimmed = mediaIdOrUrl.trim();
            if (trimmed.contains("kyc/")) {
                throw new BusinessException(CatalogErrorCode.UNAUTHORIZED_MEDIA_ACCESS,
                        "Cannot delete KYC document outside caller ownership scope");
            }
            String rawId = trimmed.startsWith("med_") ? trimmed.substring(4) : trimmed;
            keyToDelete = storage.listObjects(ownerKycPrefix).stream()
                    .map(StoredObject::key)
                    .filter(k -> k.contains("/" + rawId + ".") || k.endsWith("/" + rawId))
                    .findFirst()
                    .orElseThrow(() -> new BusinessException(CatalogErrorCode.MEDIA_NOT_FOUND));
        }

        storage.delete(keyToDelete);
        log.info("Deleted KYC media object {} by owner {}", keyToDelete, ownerId);
    }

    private List<UploadedMedia> uploadBatch(String prefix, UUID ownerId, String subFolder, List<ValidatedImage> validated) {
        List<String> uploadedKeys = new ArrayList<>();
        List<UploadedMedia> results = new ArrayList<>();
        try {
            for (ValidatedImage image : validated) {
                UUID mediaUuid = UUID.randomUUID();
                String key = buildObjectKey(prefix, ownerId, subFolder, mediaUuid, image.type());
                try (InputStream in = image.file().getInputStream()) {
                    storage.put(key, in, image.file().getSize(), image.type().contentType());
                }
                uploadedKeys.add(key);
                MediaFileResponse response = new MediaFileResponse(
                        "med_" + mediaUuid,
                        displayName(image.file().getOriginalFilename(), image.type()),
                        storage.publicUrl(key),
                        image.type().contentType(),
                        image.file().getSize());
                results.add(new UploadedMedia(key, response));
            }
        } catch (ObjectStorageException | IOException ex) {
            log.error("Image upload failed for owner {}; rolling back {} stored object(s)", ownerId,
                    uploadedKeys.size(), ex);
            uploadedKeys.forEach(storage::deleteQuietly);
            throw new BusinessException(CatalogErrorCode.MEDIA_STORAGE_UNAVAILABLE);
        }
        return results;
    }

    /** Best-effort cleanup of all superseded objects under a user/slot prefix except the newly uploaded key. */
    private void cleanupPrefixExcept(String prefix, String keepKey) {
        try {
            List<StoredObject> existing = storage.listObjects(prefix);
            if (existing == null || existing.isEmpty()) {
                return;
            }
            int removed = 0;
            for (StoredObject obj : existing) {
                if (obj == null || obj.key() == null || obj.key().equals(keepKey)) {
                    continue;
                }
                storage.deleteQuietly(obj.key());
                removed++;
            }
            if (removed > 0) {
                log.info("Cleaned up {} superseded object(s) under prefix {}", removed, prefix);
            }
        } catch (RuntimeException ex) {
            log.warn("Best-effort cleanup skipped for prefix {}: {}", prefix, ex.getMessage());
        }
    }

    /**
     * Best-effort bounded retention for flat KYC uploads (when caller does not specify a slot):
     * preserves the newly uploaded object plus the newest objects up to {@code maxRetained}, deleting older excess objects.
     */
    private void pruneOldObjectsBeyondLimit(String prefix, String keepKey, int maxRetained) {
        try {
            List<StoredObject> existing = storage.listObjects(prefix);
            if (existing == null || existing.size() <= maxRetained) {
                return;
            }
            List<StoredObject> othersNewestFirst = existing.stream()
                    .filter(obj -> obj != null && obj.key() != null && !obj.key().equals(keepKey))
                    .sorted(Comparator.comparing(
                            obj -> obj.lastModified() != null ? obj.lastModified() : Instant.EPOCH,
                            Comparator.reverseOrder()))
                    .toList();

            int allowedOthers = Math.max(0, maxRetained - 1);
            int removed = 0;
            for (int i = allowedOthers; i < othersNewestFirst.size(); i++) {
                storage.deleteQuietly(othersNewestFirst.get(i).key());
                removed++;
            }
            if (removed > 0) {
                log.info("Pruned {} older KYC object(s) under prefix {} (retained max {})",
                        removed, prefix, maxRetained);
            }
        } catch (RuntimeException ex) {
            log.warn("Best-effort KYC retention cleanup skipped for prefix {}: {}", prefix, ex.getMessage());
        }
    }

    /** Deletes a caller-specified previous URL/key strictly within the caller's own prefix. */
    private void deletePreviousOwnerObjectQuietly(String ownerPrefix, String previousUrl, String keepKey) {
        if (previousUrl == null || previousUrl.isBlank()) {
            return;
        }
        try {
            Optional<String> oldKey = extractOwnedKey(ownerPrefix, previousUrl);
            if (oldKey.isPresent() && !oldKey.get().equals(keepKey)) {
                storage.deleteQuietly(oldKey.get());
                log.info("Deleted replaced KYC object {}", oldKey.get());
            } else if (oldKey.isEmpty() && !previousUrl.contains("/")) {
                String rawId = previousUrl.trim();
                if (rawId.startsWith("med_")) {
                    rawId = rawId.substring(4);
                }
                final String targetId = rawId;
                List<StoredObject> existing = storage.listObjects(ownerPrefix);
                if (existing != null) {
                    existing.stream()
                            .map(StoredObject::key)
                            .filter(k -> k != null && !k.equals(keepKey)
                                    && (k.contains("/" + targetId + ".") || k.endsWith("/" + targetId)))
                            .forEach(storage::deleteQuietly);
                }
            }
        } catch (RuntimeException ex) {
            log.warn("Best-effort delete of previous KYC object '{}' skipped: {}", previousUrl, ex.getMessage());
        }
    }

    static Optional<String> extractOwnedKey(String ownerPrefix, String urlOrKey) {
        if (urlOrKey == null || urlOrKey.isBlank()) {
            return Optional.empty();
        }
        String candidate = urlOrKey.trim();
        int queryIdx = candidate.indexOf('?');
        if (queryIdx >= 0) {
            candidate = candidate.substring(0, queryIdx);
        }
        int fragmentIdx = candidate.indexOf('#');
        if (fragmentIdx >= 0) {
            candidate = candidate.substring(0, fragmentIdx);
        }
        int prefixIdx = candidate.indexOf(ownerPrefix);
        if (prefixIdx < 0) {
            return Optional.empty();
        }
        String key = candidate.substring(prefixIdx);
        if (key.contains("..") || key.contains("\\") || key.length() <= ownerPrefix.length()) {
            return Optional.empty();
        }
        return Optional.of(key);
    }

    static String normalizeKycSlot(String documentType) {
        if (documentType == null || documentType.isBlank()) {
            return null;
        }
        String normalized = documentType.trim().toLowerCase(Locale.ROOT);
        String mapped = KYC_SLOT_ALIASES.get(normalized);
        if (mapped == null) {
            throw new BusinessException(CatalogErrorCode.INVALID_REQUEST,
                    "Unsupported KYC documentType. Allowed values: cccd_front, cccd_back, tax_document");
        }
        return mapped;
    }

    @Override
    @Transactional
    public void deleteImage(UUID actorId, boolean isAdmin, String imageId) {
        if (imageId == null || imageId.isBlank()) {
            throw new BusinessException(CatalogErrorCode.INVALID_REQUEST, "Image ID cannot be blank");
        }
        String key = storage.findKey(actorId, isAdmin, imageId)
                .orElseThrow(() -> new BusinessException(CatalogErrorCode.MEDIA_NOT_FOUND));

        if (!isAdmin && !key.startsWith("products/" + actorId + "/")) {
            throw new BusinessException(CatalogErrorCode.UNAUTHORIZED_MEDIA_ACCESS);
        }

        storage.delete(key);
        log.info("Deleted media object {} by actor {} (isAdmin: {})", key, actorId, isAdmin);

        if (imageRepository != null) {
            String rawId = imageId.startsWith("med_") ? imageId.substring(4) : imageId;
            List<ProductImageJpaEntity> linkedImages = imageRepository.findByImageUrlContaining(rawId);
            if (!linkedImages.isEmpty()) {
                imageRepository.deleteAll(linkedImages);
                log.info("Cleaned up {} product_image record(s) linked to deleted media {}", linkedImages.size(), key);
            }
        }
    }

    /** Validates the whole batch before anything is written, so a bad file never leaves orphans behind. */
    private List<ValidatedImage> validate(List<MultipartFile> files) {
        if (files == null || files.isEmpty()) {
            throw new BusinessException(CatalogErrorCode.MEDIA_FILES_REQUIRED);
        }
        if (files.size() > MAX_FILES_PER_REQUEST) {
            throw new BusinessException(CatalogErrorCode.MEDIA_TOO_MANY_FILES,
                    "A single request may contain at most " + MAX_FILES_PER_REQUEST + " images");
        }
        List<ValidatedImage> validated = new ArrayList<>(files.size());
        for (MultipartFile file : files) {
            if (file == null || file.isEmpty()) {
                throw new BusinessException(CatalogErrorCode.MEDIA_FILES_REQUIRED);
            }
            if (file.getSize() > MAX_FILE_SIZE_BYTES) {
                throw new BusinessException(CatalogErrorCode.MEDIA_FILE_TOO_LARGE,
                        "Each image must be at most " + (MAX_FILE_SIZE_BYTES / (1024 * 1024)) + " MB");
            }
            validated.add(new ValidatedImage(file, detectType(file)));
        }
        return validated;
    }

    private ImageType detectType(MultipartFile file) {
        byte[] head = new byte[ImageType.HEADER_LENGTH];
        int read;
        try (InputStream in = file.getInputStream()) {
            read = in.readNBytes(head, 0, head.length);
        } catch (IOException ex) {
            throw new BusinessException(CatalogErrorCode.MEDIA_UNSUPPORTED_TYPE);
        }
        ImageType type = ImageType.detect(head, read);
        if (type == null) {
            throw new BusinessException(CatalogErrorCode.MEDIA_UNSUPPORTED_TYPE);
        }
        return type;
    }

    /**
     * {@code products/{ownerId}/{yyyy}/{MM}/{uuid}.{ext}} - never uses the client file name, so there
     * are no collisions, no path traversal and the owner's files stay grouped in one folder.
     */
    static String buildObjectKey(UUID ownerId, UUID mediaUuid, ImageType type) {
        return buildObjectKey("products", ownerId, mediaUuid, type);
    }

    static String buildObjectKey(String prefix, UUID ownerId, UUID mediaUuid, ImageType type) {
        return buildObjectKey(prefix, ownerId, null, mediaUuid, type);
    }

    static String buildObjectKey(String prefix, UUID ownerId, String subFolder, UUID mediaUuid, ImageType type) {
        ZonedDateTime now = ZonedDateTime.now(ZoneOffset.UTC);
        if (subFolder != null && !subFolder.isBlank()) {
            return "%s/%s/%s/%d/%02d/%s.%s".formatted(
                    prefix, ownerId, subFolder, now.getYear(), now.getMonthValue(), mediaUuid, type.extension());
        }
        return "%s/%s/%d/%02d/%s.%s".formatted(
                prefix, ownerId, now.getYear(), now.getMonthValue(), mediaUuid, type.extension());
    }

    /** Client file name is kept for display only: path and control characters are stripped. */
    static String displayName(String original, ImageType type) {
        String name = original == null ? "" : original;
        name = name.substring(Math.max(name.lastIndexOf('/'), name.lastIndexOf('\\')) + 1);
        name = name.replaceAll("\\p{Cntrl}", "").trim();
        if (name.isEmpty()) {
            return "image." + type.extension();
        }
        return name.length() > MAX_DISPLAY_NAME_LENGTH ? name.substring(0, MAX_DISPLAY_NAME_LENGTH) : name;
    }

    private record ValidatedImage(MultipartFile file, ImageType type) {
    }

    private record UploadedMedia(String key, MediaFileResponse response) {
    }
}
