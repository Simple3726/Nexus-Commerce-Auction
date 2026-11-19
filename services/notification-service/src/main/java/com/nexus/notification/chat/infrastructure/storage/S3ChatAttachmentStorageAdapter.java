package com.nexus.notification.chat.infrastructure.storage;

import com.nexus.common.exception.BusinessException;
import com.nexus.notification.chat.application.port.out.ChatAttachmentStoragePort;
import com.nexus.notification.chat.domain.exception.ChatErrorCode;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.regex.Pattern;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.stereotype.Component;
import software.amazon.awssdk.core.ResponseBytes;
import software.amazon.awssdk.core.sync.RequestBody;
import software.amazon.awssdk.services.s3.S3Client;
import software.amazon.awssdk.services.s3.model.CreateBucketRequest;
import software.amazon.awssdk.services.s3.model.DeleteObjectRequest;
import software.amazon.awssdk.services.s3.model.GetObjectRequest;
import software.amazon.awssdk.services.s3.model.GetObjectResponse;
import software.amazon.awssdk.services.s3.model.HeadBucketRequest;
import software.amazon.awssdk.services.s3.model.HeadObjectRequest;
import software.amazon.awssdk.services.s3.model.HeadObjectResponse;
import software.amazon.awssdk.services.s3.model.NoSuchKeyException;
import software.amazon.awssdk.services.s3.model.PutObjectRequest;
import software.amazon.awssdk.services.s3.model.S3Exception;

/**
 * Private S3/MinIO storage adapter for chat attachments (bucket nexus-chat-attachments).
 * Strictly never configures PublicRead bucket policies or ACLs.
 */
@Component
public class S3ChatAttachmentStorageAdapter implements ChatAttachmentStoragePort {

    private static final Logger log = LoggerFactory.getLogger(S3ChatAttachmentStorageAdapter.class);
    private static final Pattern SAFE_KEY_PATTERN = Pattern.compile(
            "^chat/[0-9a-fA-F-]{36}/\\d{4}/\\d{2}/[0-9a-fA-F-]{36}\\.(jpg|png|webp)$"
    );

    private final S3Client s3Client;
    private final ChatStorageProperties properties;
    private final AtomicBoolean bucketChecked = new AtomicBoolean(false);

    public S3ChatAttachmentStorageAdapter(
            @Qualifier("chatS3Client") S3Client s3Client,
            ChatStorageProperties properties
    ) {
        this.s3Client = s3Client;
        this.properties = properties;
    }

    @Override
    public void uploadPrivateObject(String objectKey, byte[] content, String contentType) {
        String key = validateSafeKey(objectKey);
        if (content == null || content.length == 0) {
            throw new BusinessException(ChatErrorCode.CHAT_INVALID_ATTACHMENT, "Nội dung tệp rỗng");
        }
        try {
            ensurePrivateBucket();
            s3Client.putObject(
                    PutObjectRequest.builder()
                            .bucket(properties.bucketName())
                            .key(key)
                            .contentType(contentType)
                            .cacheControl("private, no-store")
                            .build(),
                    RequestBody.fromBytes(content)
            );
        } catch (BusinessException ex) {
            throw ex;
        } catch (RuntimeException ex) {
            log.error("Failed to upload private chat attachment {} to bucket {}: {}",
                    key, properties.bucketName(), ex.getMessage());
            throw new BusinessException(ChatErrorCode.CHAT_DOWNSTREAM_UNAVAILABLE,
                    "Dịch vụ lưu trữ tệp đính kèm tạm thời không khả dụng");
        }
    }

    @Override
    public void verifyPrivateObjectExists(String objectKey, String expectedContentType, long expectedSizeBytes) {
        String key = validateSafeKey(objectKey);
        try {
            HeadObjectResponse head = s3Client.headObject(
                    HeadObjectRequest.builder()
                            .bucket(properties.bucketName())
                            .key(key)
                            .build()
            );
            long storedSize = head.contentLength() != null ? head.contentLength() : -1L;
            if (storedSize != expectedSizeBytes) {
                throw new BusinessException(ChatErrorCode.CHAT_INVALID_ATTACHMENT,
                        "Kích thước tệp đính kèm không khớp với bản đã tải lên");
            }
            if (expectedContentType != null && head.contentType() != null
                    && !expectedContentType.equalsIgnoreCase(head.contentType())) {
                throw new BusinessException(ChatErrorCode.CHAT_INVALID_ATTACHMENT,
                        "Loại tệp đính kèm không khớp với bản đã tải lên");
            }
        } catch (NoSuchKeyException ex) {
            throw new BusinessException(ChatErrorCode.CHAT_ATTACHMENT_NOT_FOUND);
        } catch (S3Exception ex) {
            if (ex.statusCode() == 404) {
                throw new BusinessException(ChatErrorCode.CHAT_ATTACHMENT_NOT_FOUND);
            }
            log.warn("S3 headObject error {} for key {}: {}", ex.statusCode(), key, ex.getMessage());
            throw new BusinessException(ChatErrorCode.CHAT_DOWNSTREAM_UNAVAILABLE,
                    "Không thể xác minh tệp đính kèm trên hệ thống lưu trữ");
        } catch (BusinessException ex) {
            throw ex;
        } catch (RuntimeException ex) {
            log.warn("Failed to head chat attachment {}: {}", key, ex.getMessage());
            throw new BusinessException(ChatErrorCode.CHAT_DOWNSTREAM_UNAVAILABLE,
                    "Không thể xác minh tệp đính kèm trên hệ thống lưu trữ");
        }
    }

    @Override
    public StoredAttachmentObject downloadPrivateObject(String objectKey) {
        String key = validateSafeKey(objectKey);
        try {
            ResponseBytes<GetObjectResponse> response = s3Client.getObjectAsBytes(
                    GetObjectRequest.builder()
                            .bucket(properties.bucketName())
                            .key(key)
                            .build()
            );
            byte[] bytes = response.asByteArray();
            String contentType = response.response().contentType();
            long length = response.response().contentLength() != null
                    ? response.response().contentLength()
                    : bytes.length;
            return new StoredAttachmentObject(bytes, contentType, length);
        } catch (NoSuchKeyException ex) {
            throw new BusinessException(ChatErrorCode.CHAT_ATTACHMENT_NOT_FOUND);
        } catch (S3Exception ex) {
            if (ex.statusCode() == 404) {
                throw new BusinessException(ChatErrorCode.CHAT_ATTACHMENT_NOT_FOUND);
            }
            log.warn("S3 getObject error {} for key {}: {}", ex.statusCode(), key, ex.getMessage());
            throw new BusinessException(ChatErrorCode.CHAT_DOWNSTREAM_UNAVAILABLE,
                    "Không thể tải tệp đính kèm từ hệ thống lưu trữ");
        } catch (BusinessException ex) {
            throw ex;
        } catch (RuntimeException ex) {
            log.warn("Failed to download chat attachment {}: {}", key, ex.getMessage());
            throw new BusinessException(ChatErrorCode.CHAT_DOWNSTREAM_UNAVAILABLE,
                    "Không thể tải tệp đính kèm từ hệ thống lưu trữ");
        }
    }

    @Override
    public void deleteObjectQuietly(String objectKey) {
        if (objectKey == null || objectKey.isBlank() || !SAFE_KEY_PATTERN.matcher(objectKey.trim()).matches()) {
            return;
        }
        try {
            s3Client.deleteObject(DeleteObjectRequest.builder()
                    .bucket(properties.bucketName())
                    .key(objectKey.trim())
                    .build());
        } catch (RuntimeException ex) {
            log.warn("Best-effort cleanup failed for private chat attachment {}: {}", objectKey, ex.getMessage());
        }
    }

    private void ensurePrivateBucket() {
        if (bucketChecked.get()) {
            return;
        }
        if (ChatStorageProperties.FORBIDDEN_PUBLIC_PRODUCT_BUCKET.equalsIgnoreCase(properties.bucketName())) {
            throw new IllegalStateException("Chat storage must never target public bucket nexus-product-images");
        }
        try {
            s3Client.headBucket(HeadBucketRequest.builder().bucket(properties.bucketName()).build());
            bucketChecked.set(true);
        } catch (S3Exception ex) {
            if (!properties.autoCreateBucket() || ex.statusCode() != 404) {
                throw ex;
            }
            // Private-by-default bucket: NEVER call putBucketPolicy(PublicRead)
            s3Client.createBucket(CreateBucketRequest.builder().bucket(properties.bucketName()).build());
            bucketChecked.set(true);
        }
    }

    public static String validateSafeKey(String objectKey) {
        if (objectKey == null) {
            throw new BusinessException(ChatErrorCode.CHAT_INVALID_ATTACHMENT, "Khóa tệp đính kèm không hợp lệ");
        }
        String trimmed = objectKey.trim();
        if (!SAFE_KEY_PATTERN.matcher(trimmed).matches()) {
            throw new BusinessException(ChatErrorCode.CHAT_INVALID_ATTACHMENT, "Định dạng khóa tệp đính kèm không hợp lệ");
        }
        return trimmed;
    }
}
