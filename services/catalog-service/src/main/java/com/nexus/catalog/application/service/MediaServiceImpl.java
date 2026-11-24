package com.nexus.catalog.application.service;

import com.nexus.catalog.application.dto.response.MediaFileResponse;
import com.nexus.catalog.application.port.ObjectStorageService;
import com.nexus.catalog.application.port.ObjectStorageService.ObjectStorageException;
import com.nexus.catalog.domain.model.ImageType;
import com.nexus.catalog.infrastructure.exception.CatalogErrorCode;
import com.nexus.catalog.infrastructure.persistence.ProductImageJpaEntity;
import com.nexus.catalog.infrastructure.persistence.ProductImageJpaRepository;
import com.nexus.common.exception.BusinessException;
import java.io.IOException;
import java.io.InputStream;
import java.time.ZoneOffset;
import java.time.ZonedDateTime;
import java.util.ArrayList;
import java.util.List;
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
    public static final long MAX_FILE_SIZE_BYTES = 10L * 1024 * 1024; // 10 MB
    public static final int MAX_DISPLAY_NAME_LENGTH = 120;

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
        return uploadBatch("products", ownerId, validate(files));
    }

    @Override
    public MediaFileResponse uploadAvatar(UUID ownerId, MultipartFile file) {
        List<ValidatedImage> validated = validate(file == null ? List.of() : List.of(file));
        return uploadBatch("avatars", ownerId, validated).get(0);
    }

    @Override
    public MediaFileResponse uploadKycDocument(UUID ownerId, MultipartFile file) {
        List<ValidatedImage> validated = validate(file == null ? List.of() : List.of(file));
        return uploadBatch("kyc", ownerId, validated).get(0);
    }

    private List<MediaFileResponse> uploadBatch(String prefix, UUID ownerId, List<ValidatedImage> validated) {
        List<String> uploadedKeys = new ArrayList<>();
        List<MediaFileResponse> results = new ArrayList<>();
        try {
            for (ValidatedImage image : validated) {
                UUID mediaUuid = UUID.randomUUID();
                String key = buildObjectKey(prefix, ownerId, mediaUuid, image.type());
                try (InputStream in = image.file().getInputStream()) {
                    storage.put(key, in, image.file().getSize(), image.type().contentType());
                }
                uploadedKeys.add(key);
                results.add(new MediaFileResponse(
                        "med_" + mediaUuid,
                        displayName(image.file().getOriginalFilename(), image.type()),
                        storage.publicUrl(key),
                        image.type().contentType(),
                        image.file().getSize()));
            }
        } catch (ObjectStorageException | IOException ex) {
            log.error("Image upload failed for owner {}; rolling back {} stored object(s)", ownerId,
                    uploadedKeys.size(), ex);
            uploadedKeys.forEach(storage::deleteQuietly);
            throw new BusinessException(CatalogErrorCode.MEDIA_STORAGE_UNAVAILABLE);
        }
        return results;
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
        ZonedDateTime now = ZonedDateTime.now(ZoneOffset.UTC);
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
}
