package com.nexus.catalog.application.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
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
import com.nexus.catalog.infrastructure.exception.CatalogErrorCode;
import com.nexus.common.exception.BusinessException;
import java.io.InputStream;
import java.util.ArrayList;
import java.util.List;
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
    private static final byte[] EXE = {'M', 'Z', (byte) 0x90, 0, 3, 0, 0, 0, 4, 0, 0, 0};

    @Mock
    private ObjectStorageService storage;

    private MediaServiceImpl service;
    private final UUID owner = UUID.randomUUID();

    @BeforeEach
    void setUp() {
        service = new MediaServiceImpl(storage);
        when(storage.publicUrl(anyString())).thenAnswer(inv -> "http://cdn.test/" + inv.getArgument(0));
    }

    @Test
    void uploadsJpegPngAndWebpUnderOwnerFolder() {
        List<MediaFileResponse> result = service.uploadImages(owner, List.of(
                file("front.jpg", JPEG), file("side.png", PNG), file("back.webp", WEBP)));

        assertThat(result).hasSize(3);
        assertThat(result).extracting(MediaFileResponse::contentType)
                .containsExactly("image/jpeg", "image/png", "image/webp");
        assertThat(result).allSatisfy(r -> {
            assertThat(r.mediaId()).startsWith("med_");
            assertThat(r.url()).startsWith("http://cdn.test/products/" + owner + "/");
        });
        assertThat(result.get(0).fileName()).isEqualTo("front.jpg");
        assertThat(result.get(0).url()).endsWith(".jpg");

        ArgumentCaptor<String> keys = ArgumentCaptor.forClass(String.class);
        verify(storage, times(3)).put(keys.capture(), any(InputStream.class), anyLong(), anyString());
        assertThat(keys.getAllValues()).doesNotHaveDuplicates()
                .allMatch(k -> k.matches("products/" + owner + "/\\d{4}/\\d{2}/[0-9a-f-]{36}\\.(jpg|png|webp)"));
    }

    @Test
    void clientFileNameNeverReachesTheObjectKey() {
        service.uploadImages(owner, List.of(file("../../etc/passwd.png", PNG)));

        ArgumentCaptor<String> key = ArgumentCaptor.forClass(String.class);
        verify(storage).put(key.capture(), any(InputStream.class), anyLong(), eq("image/png"));
        assertThat(key.getValue()).doesNotContain("passwd").doesNotContain("..");
    }

    @Test
    void rejectsMissingOrEmptyFiles() {
        assertCode(() -> service.uploadImages(owner, null), CatalogErrorCode.MEDIA_FILES_REQUIRED);
        assertCode(() -> service.uploadImages(owner, List.of()), CatalogErrorCode.MEDIA_FILES_REQUIRED);
        assertCode(() -> service.uploadImages(owner, List.of(file("a.jpg", new byte[0]))),
                CatalogErrorCode.MEDIA_FILES_REQUIRED);
        verifyNoInteractions(storage);
    }

    @Test
    void rejectsMoreThanEightFiles() {
        List<MultipartFile> nine = new ArrayList<>();
        for (int i = 0; i < 9; i++) {
            nine.add(file("p" + i + ".jpg", JPEG));
        }
        assertCode(() -> service.uploadImages(owner, nine), CatalogErrorCode.MEDIA_TOO_MANY_FILES);
        verify(storage, never()).put(anyString(), any(), anyLong(), anyString());
    }

    @Test
    void acceptsExactlyEightFiles() {
        List<MultipartFile> eight = new ArrayList<>();
        for (int i = 0; i < 8; i++) {
            eight.add(file("p" + i + ".jpg", JPEG));
        }
        assertThat(service.uploadImages(owner, eight)).hasSize(8);
    }

    @Test
    void rejectsFileOverTenMegabytes() {
        byte[] big = new byte[(int) MediaServiceImpl.MAX_FILE_SIZE_BYTES + 1];
        System.arraycopy(JPEG, 0, big, 0, JPEG.length);
        assertCode(() -> service.uploadImages(owner, List.of(file("big.jpg", big))),
                CatalogErrorCode.MEDIA_FILE_TOO_LARGE);
        verifyNoInteractions(storage);
    }

    @Test
    void rejectsDisguisedNonImageEvenWithImageNameAndContentType() {
        MultipartFile fake = new MockMultipartFile("files", "innocent.png", "image/png", EXE);
        assertCode(() -> service.uploadImages(owner, List.of(fake)), CatalogErrorCode.MEDIA_UNSUPPORTED_TYPE);
        verifyNoInteractions(storage);
    }

    @Test
    void oneBadFileInBatchMeansNothingIsUploaded() {
        assertCode(() -> service.uploadImages(owner, List.of(file("ok.jpg", JPEG), file("bad.png", EXE))),
                CatalogErrorCode.MEDIA_UNSUPPORTED_TYPE);
        verify(storage, never()).put(anyString(), any(), anyLong(), anyString());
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

    private static MultipartFile file(String name, byte[] content) {
        return new MockMultipartFile("files", name, "application/octet-stream", content);
    }

    private static void assertCode(Runnable call, CatalogErrorCode expected) {
        assertThatThrownBy(call::run)
                .isInstanceOfSatisfying(BusinessException.class,
                        ex -> assertThat(ex.getErrorCode()).isEqualTo(expected));
    }
}

