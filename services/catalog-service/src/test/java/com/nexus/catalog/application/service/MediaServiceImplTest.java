package com.nexus.catalog.application.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyBoolean;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doNothing;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import com.nexus.catalog.application.dto.response.MediaFileResponse;
import com.nexus.catalog.application.port.ObjectStorageService;
import com.nexus.catalog.application.port.ObjectStorageService.ObjectStorageException;
import com.nexus.catalog.application.port.ObjectStorageService.StoredObject;
import com.nexus.catalog.infrastructure.exception.CatalogErrorCode;
import com.nexus.catalog.infrastructure.persistence.ProductImageJpaEntity;
import com.nexus.catalog.infrastructure.persistence.ProductImageJpaRepository;
import com.nexus.common.exception.BusinessException;
import java.io.InputStream;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.mockito.junit.jupiter.MockitoSettings;
import org.mockito.quality.Strictness;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.web.multipart.MultipartFile;

@ExtendWith(MockitoExtension.class)
@MockitoSettings(strictness = Strictness.LENIENT)
class MediaServiceImplTest {

    private static final byte[] JPEG = {(byte) 0xFF, (byte) 0xD8, (byte) 0xFF, (byte) 0xE0, 0, 0x10, 'J', 'F', 'I', 'F', 0, 1};
    private static final byte[] PNG = {(byte) 0x89, 'P', 'N', 'G', 0x0D, 0x0A, 0x1A, 0x0A, 0, 0, 0, 0x0D};
    private static final byte[] WEBP = {'R', 'I', 'F', 'F', 1, 2, 3, 4, 'W', 'E', 'B', 'P'};
    private static final byte[] GIF = {'G', 'I', 'F', '8', '9', 'a', 1, 0, 1, 0, 0, 0};
    private static final byte[] BMP = {'B', 'M', 0x3A, 0, 0, 0, 0, 0, 0, 0, 0x36, 0};
    private static final byte[] AVIF = {0, 0, 0, 0x18, 'f', 't', 'y', 'p', 'a', 'v', 'i', 'f', 0, 0, 0, 0, 'm', 'i', 'f', '1'};
    private static final byte[] HEIC = {0, 0, 0, 0x18, 'f', 't', 'y', 'p', 'h', 'e', 'i', 'c', 0, 0, 0, 0, 'm', 'i', 'f', '1'};
    private static final byte[] HEIF = {0, 0, 0, 0x18, 'f', 't', 'y', 'p', 'm', 'i', 'f', '1', 0, 0, 0, 0, 'h', 'e', 'v', 'c'};
    private static final byte[] TIFF = {'I', 'I', 0x2A, 0x00, 0x08, 0, 0, 0, 0, 0, 0, 0};
    private static final byte[] MP4 = {0, 0, 0, 0x18, 'f', 't', 'y', 'p', 'i', 's', 'o', 'm', 0, 0, 0, 2};
    private static final byte[] EXE = {'M', 'Z', (byte) 0x90, 0, 3, 0, 0, 0, 4, 0, 0, 0};

    @Mock
    private ObjectStorageService storage;

    @Mock
    private ProductImageJpaRepository imageRepository;

    private MediaServiceImpl service;
    private final UUID owner = UUID.randomUUID();

    @BeforeEach
    void setUp() {
        service = new MediaServiceImpl(storage, imageRepository);
        when(storage.publicUrl(anyString())).thenAnswer(inv -> "http://cdn.test/" + inv.getArgument(0));
    }

    @Test
    void uploadsJpegPngAndWebpUnderOwnerFolder() {
        List<MediaFileResponse> result = service.uploadImages(owner, List.of(
                file("front.jpg", JPEG),
                file("side.png", PNG),
                file("back.webp", WEBP)));

        assertThat(result).hasSize(3);
        ArgumentCaptor<String> keys = ArgumentCaptor.forClass(String.class);
        verify(storage, times(3)).put(keys.capture(), any(InputStream.class), anyLong(), anyString());

        List<String> captured = keys.getAllValues();
        assertThat(captured.get(0)).startsWith("products/" + owner + "/").endsWith(".jpg");
        assertThat(captured.get(1)).startsWith("products/" + owner + "/").endsWith(".png");
        assertThat(captured.get(2)).startsWith("products/" + owner + "/").endsWith(".webp");

        assertThat(result.get(0).fileName()).isEqualTo("front.jpg");
        assertThat(result.get(0).contentType()).isEqualTo("image/jpeg");
        assertThat(result.get(0).mediaId()).startsWith("med_");
        assertThat(result.get(0).url()).isEqualTo("http://cdn.test/" + captured.get(0));
    }

    @Test
    void rejectsEmptyFileList() {
        assertCode(() -> service.uploadImages(owner, List.of()), CatalogErrorCode.MEDIA_FILES_REQUIRED);
        assertCode(() -> service.uploadImages(owner, null), CatalogErrorCode.MEDIA_FILES_REQUIRED);
        verifyNoInteractions(storage);
    }

    @Test
    void rejectsWhenAnyFileIsEmpty() {
        assertCode(() -> service.uploadImages(owner, List.of(file("a.jpg", JPEG), file("empty.jpg", new byte[0]))),
                CatalogErrorCode.MEDIA_FILES_REQUIRED);
        verifyNoInteractions(storage);
    }

    @Test
    void rejectsBatchesOverEightFiles() {
        List<MultipartFile> nine = new ArrayList<>();
        for (int i = 0; i < 9; i++) {
            nine.add(file("f" + i + ".jpg", JPEG));
        }
        assertCode(() -> service.uploadImages(owner, nine), CatalogErrorCode.MEDIA_TOO_MANY_FILES);
        verifyNoInteractions(storage);
    }

    @Test
    void rejectsIndividualFileOverFiveMegabytes() {
        assertThat(MediaServiceImpl.MAX_FILE_SIZE_BYTES).isEqualTo(5L * 1024 * 1024);

        byte[] oversized5MbPlus1 = new byte[(int) MediaServiceImpl.MAX_FILE_SIZE_BYTES + 1];
        System.arraycopy(JPEG, 0, oversized5MbPlus1, 0, JPEG.length);

        assertCode(() -> service.uploadImages(owner, List.of(file("big-5mb-plus-1.jpg", oversized5MbPlus1))),
                CatalogErrorCode.MEDIA_FILE_TOO_LARGE);

        byte[] oversized6Mb = new byte[6 * 1024 * 1024];
        System.arraycopy(JPEG, 0, oversized6Mb, 0, JPEG.length);
        assertCode(() -> service.uploadImages(owner, List.of(file("size-6mb.jpg", oversized6Mb))),
                CatalogErrorCode.MEDIA_FILE_TOO_LARGE);
        assertCode(() -> service.uploadAvatar(owner, file("avatar-6mb.jpg", oversized6Mb)),
                CatalogErrorCode.MEDIA_FILE_TOO_LARGE);
        assertCode(() -> service.uploadKycDocument(owner, file("kyc-6mb.jpg", oversized6Mb)),
                CatalogErrorCode.MEDIA_FILE_TOO_LARGE);

        verifyNoInteractions(storage);
    }

    @Test
    void acceptsExactFiveMegabyteImage() {
        byte[] exact5Mb = new byte[(int) MediaServiceImpl.MAX_FILE_SIZE_BYTES];
        System.arraycopy(JPEG, 0, exact5Mb, 0, JPEG.length);

        List<MediaFileResponse> result = service.uploadImages(owner, List.of(file("exact-5mb.jpg", exact5Mb)));

        assertThat(result).hasSize(1);
        assertThat(result.get(0).size()).isEqualTo(5L * 1024 * 1024);
        verify(storage, times(1)).put(anyString(), any(InputStream.class), eq(5L * 1024 * 1024), eq("image/jpeg"));
    }

    @Test
    void uploadAvatar_cleansUpPreviousAvatarsForSameOwnerAfterSuccess() {
        String oldAvatar1 = "avatars/" + owner + "/2026/10/old-1.jpg";
        String oldAvatar2 = "avatars/" + owner + "/2026/11/old-2.png";
        List<String> putKeys = new ArrayList<>();
        when(storage.listObjects("avatars/" + owner + "/")).thenAnswer(inv -> {
            List<StoredObject> objects = new ArrayList<>();
            objects.add(new StoredObject(oldAvatar1, Instant.parse("2026-10-01T00:00:00Z")));
            objects.add(new StoredObject(oldAvatar2, Instant.parse("2026-11-01T00:00:00Z")));
            putKeys.forEach(k -> objects.add(new StoredObject(k, Instant.parse("2026-11-26T00:00:00Z"))));
            return objects;
        });
        org.mockito.Mockito.doAnswer(inv -> {
            putKeys.add(inv.getArgument(0));
            return null;
        }).when(storage).put(anyString(), any(InputStream.class), anyLong(), anyString());

        MediaFileResponse res = service.uploadAvatar(owner, file("new-avatar.jpg", JPEG));

        assertThat(res.url()).contains("avatars/" + owner + "/");
        assertThat(putKeys).hasSize(1);
        verify(storage).deleteQuietly(oldAvatar1);
        verify(storage).deleteQuietly(oldAvatar2);
        verify(storage, never()).deleteQuietly(putKeys.get(0));
    }

    @Test
    void uploadAvatar_whenPutFails_doesNotDeleteExistingAvatars() {
        doThrow(new ObjectStorageException("minio down", new RuntimeException()))
                .when(storage).put(anyString(), any(InputStream.class), anyLong(), anyString());

        assertCode(() -> service.uploadAvatar(owner, file("avatar.jpg", JPEG)),
                CatalogErrorCode.MEDIA_STORAGE_UNAVAILABLE);

        verify(storage, never()).listObjects(anyString());
        verify(storage, never()).deleteQuietly(anyString());
    }

    @Test
    void uploadKycDocument_withSlotAndPreviousUrl_cleansUpOldSlotAndReplacedObjectOnly() {
        String oldFlatKey = "kyc/" + owner + "/2026/10/old-flat.jpg";
        String oldSlotKey = "kyc/" + owner + "/cccd_front/2026/11/old-front.jpg";
        String otherUserKey = "kyc/" + UUID.randomUUID() + "/2026/11/other.jpg";
        List<String> putKeys = new ArrayList<>();
        org.mockito.Mockito.doAnswer(inv -> {
            putKeys.add(inv.getArgument(0));
            return null;
        }).when(storage).put(anyString(), any(InputStream.class), anyLong(), anyString());
        when(storage.listObjects("kyc/" + owner + "/cccd_front/")).thenAnswer(inv -> List.of(
                new StoredObject(oldSlotKey, Instant.parse("2026-11-01T00:00:00Z")),
                new StoredObject(putKeys.get(0), Instant.parse("2026-11-26T00:00:00Z"))));

        MediaFileResponse res = service.uploadKycDocument(
                owner,
                file("cccd-front.jpg", JPEG),
                "cccdFrontUrl",
                "http://cdn.test/" + oldFlatKey);

        assertThat(res.url()).contains("kyc/" + owner + "/cccd_front/");
        verify(storage).deleteQuietly(oldFlatKey);
        verify(storage).deleteQuietly(oldSlotKey);
        verify(storage, never()).deleteQuietly(putKeys.get(0));

        // Cross-owner previousUrl must never be deleted (anti-IDOR)
        service.uploadKycDocument(owner, file("cccd-back.jpg", PNG), "cccd_back", "http://cdn.test/" + otherUserKey);
        verify(storage, never()).deleteQuietly(otherUserKey);
    }

    @Test
    void uploadKycDocument_withoutSlot_prunesOlderObjectsBeyondRetentionCap() {
        String oldest1 = "kyc/" + owner + "/2026/10/k1.jpg";
        String oldest2 = "kyc/" + owner + "/2026/10/k2.jpg";
        String recent1 = "kyc/" + owner + "/2026/11/k3.jpg";
        String recent2 = "kyc/" + owner + "/2026/11/k4.jpg";
        List<String> putKeys = new ArrayList<>();
        org.mockito.Mockito.doAnswer(inv -> {
            putKeys.add(inv.getArgument(0));
            return null;
        }).when(storage).put(anyString(), any(InputStream.class), anyLong(), anyString());
        when(storage.listObjects("kyc/" + owner + "/")).thenAnswer(inv -> List.of(
                new StoredObject(oldest1, Instant.parse("2026-10-01T00:00:00Z")),
                new StoredObject(oldest2, Instant.parse("2026-10-05T00:00:00Z")),
                new StoredObject(recent1, Instant.parse("2026-11-20T00:00:00Z")),
                new StoredObject(recent2, Instant.parse("2026-11-25T00:00:00Z")),
                new StoredObject(putKeys.get(0), Instant.parse("2026-11-26T00:00:00Z"))));

        service.uploadKycDocument(owner, file("k5.jpg", JPEG));

        verify(storage).deleteQuietly(oldest1);
        verify(storage).deleteQuietly(oldest2);
        verify(storage, never()).deleteQuietly(recent1);
        verify(storage, never()).deleteQuietly(recent2);
        verify(storage, never()).deleteQuietly(putKeys.get(0));
    }

    @Test
    void uploadKycDocument_rejectsUnsupportedDocumentType() {
        assertCode(() -> service.uploadKycDocument(owner, file("x.jpg", JPEG), "../etc/passwd", null),
                CatalogErrorCode.INVALID_REQUEST);
        verifyNoInteractions(storage);
    }

    @Test
    void deleteKycDocument_deletesOwnedObjectAndRejectsCrossOwner() {
        String ownedKey = "kyc/" + owner + "/cccd_front/2026/11/abc.jpg";
        service.deleteKycDocument(owner, "https://cdn.test/" + ownedKey);
        verify(storage).delete(ownedKey);

        String otherOwnerKey = "kyc/" + UUID.randomUUID() + "/cccd_front/2026/11/abc.jpg";
        assertCode(() -> service.deleteKycDocument(owner, "https://cdn.test/" + otherOwnerKey),
                CatalogErrorCode.UNAUTHORIZED_MEDIA_ACCESS);
        verify(storage, never()).delete(otherOwnerKey);
    }

    @Test
    void uploadsPopularAdditionalImageFormatsByMagicBytes() {
        byte[] mif1Avif = {0, 0, 0, 0x18, 'f', 't', 'y', 'p', 'm', 'i', 'f', '1', 0, 0, 0, 0, 'a', 'v', 'i', 'f'};
        byte[] plainHeif = {0, 0, 0, 0x18, 'f', 't', 'y', 'p', 'm', 'i', 'f', '1', 0, 0, 0, 0, 'm', 'i', 'f', '1'};

        List<MediaFileResponse> result = service.uploadImages(owner, List.of(
                file("anim.gif", GIF),
                file("scan.bmp", BMP),
                file("photo.avif", AVIF),
                file("iphone.heic", HEIC),
                file("zalo.png", mif1Avif),
                file("heif-plain.heif", plainHeif),
                file("doc.tiff", TIFF),
                file("hevc.heic", HEIF)));

        assertThat(result).extracting(MediaFileResponse::contentType).containsExactly(
                "image/gif",
                "image/bmp",
                "image/avif",
                "image/heic",
                "image/avif",
                "image/heif",
                "image/tiff",
                "image/heic");
    }

    @Test
    void rejectsUnsupportedFileTypesByMagicBytesEvenIfExtensionSaysJpeg() {
        assertCode(() -> service.uploadImages(owner, List.of(file("innocent.jpg", EXE))),
                CatalogErrorCode.MEDIA_UNSUPPORTED_TYPE);
        assertCode(() -> service.uploadImages(owner, List.of(file("video.png", MP4))),
                CatalogErrorCode.MEDIA_UNSUPPORTED_TYPE);
        verifyNoInteractions(storage);
    }

    @Test
    void storageFailureRollsBackAlreadyUploadedObjects() {
        doNothing().doThrow(new ObjectStorageException("boom", new RuntimeException()))
                .when(storage).put(anyString(), any(InputStream.class), anyLong(), anyString());

        assertCode(() -> service.uploadImages(owner, List.of(file("a.jpg", JPEG), file("b.jpg", JPEG))),
                CatalogErrorCode.MEDIA_STORAGE_UNAVAILABLE);

        ArgumentCaptor<String> uploaded = ArgumentCaptor.forClass(String.class);
        verify(storage, times(2)).put(uploaded.capture(), any(InputStream.class), anyLong(), anyString());
        verify(storage).deleteQuietly(uploaded.getAllValues().get(0));
        verify(storage, times(1)).deleteQuietly(anyString());
    }

    @Test
    void displayNameStripsPathAndControlCharacters() {
        assertThat(MediaServiceImpl.displayName("C:\\Users\\me\\photo.jpg", com.nexus.catalog.domain.model.ImageType.JPEG))
                .isEqualTo("photo.jpg");
        assertThat(MediaServiceImpl.displayName("a/b/c.png\n", com.nexus.catalog.domain.model.ImageType.PNG))
                .isEqualTo("c.png");
        assertThat(MediaServiceImpl.displayName("  ", com.nexus.catalog.domain.model.ImageType.WEBP))
                .isEqualTo("image.webp");
    }

    @Test
    void deleteImage_whenImageExistsAndBelongsToOwner_deletesSuccessfully() {
        String key = "products/" + owner + "/2026/10/photo1.jpg";
        when(storage.findKey(owner, false, "med_photo1")).thenReturn(Optional.of(key));

        service.deleteImage(owner, false, "med_photo1");

        verify(storage).delete(key);
    }

    @Test
    void deleteImage_whenImageNotFound_throwsMediaNotFound() {
        when(storage.findKey(owner, false, "med_missing")).thenReturn(Optional.empty());

        assertCode(() -> service.deleteImage(owner, false, "med_missing"), CatalogErrorCode.MEDIA_NOT_FOUND);
        verify(storage, never()).delete(anyString());
    }

    @Test
    void deleteImage_whenNotAdminAndNotOwner_throwsUnauthorizedMediaAccess() {
        UUID otherOwner = UUID.randomUUID();
        String otherKey = "products/" + otherOwner + "/2026/10/photo1.jpg";
        when(storage.findKey(owner, false, "med_photo1")).thenReturn(Optional.of(otherKey));

        assertCode(() -> service.deleteImage(owner, false, "med_photo1"), CatalogErrorCode.UNAUTHORIZED_MEDIA_ACCESS);
        verify(storage, never()).delete(anyString());
    }

    @Test
    void deleteImage_whenAdmin_deletesSuccessfullyEvenIfOwnedByOther() {
        UUID otherOwner = UUID.randomUUID();
        String otherKey = "products/" + otherOwner + "/2026/10/photo1.jpg";
        UUID adminId = UUID.randomUUID();
        when(storage.findKey(adminId, true, "med_photo1")).thenReturn(Optional.of(otherKey));

        service.deleteImage(adminId, true, "med_photo1");

        verify(storage).delete(otherKey);
    }

    @Test
    void deleteImage_whenImageInProductImageRepo_cleansUpRecord() {
        String key = "products/" + owner + "/2026/10/abc-123.jpg";
        when(storage.findKey(owner, false, "med_abc-123")).thenReturn(Optional.of(key));

        ProductImageJpaEntity entity = ProductImageJpaEntity.builder()
                .productId(UUID.randomUUID())
                .imageUrl("http://localhost:9000/bucket/" + key)
                .build();
        when(imageRepository.findByImageUrlContaining("abc-123")).thenReturn(List.of(entity));

        service.deleteImage(owner, false, "med_abc-123");

        verify(storage).delete(key);
        verify(imageRepository).deleteAll(List.of(entity));
    }

    private static MultipartFile file(String name, byte[] content) {
        return new MockMultipartFile("files", name, "application/octet-stream", content);
    }

    private static void assertCode(Runnable call, CatalogErrorCode expected) {
        assertThatThrownBy(call::run)
                .isInstanceOfSatisfying(BusinessException.class,
                        ex -> assertThat(ex.getErrorCode()).isEqualTo(expected));
    }
}
