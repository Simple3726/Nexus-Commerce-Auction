package com.nexus.notification.chat.application.port.out;

/**
 * Outbound port for private chat attachment storage (MinIO/S3, never PublicRead).
 */
public interface ChatAttachmentStoragePort {

    void uploadPrivateObject(String objectKey, byte[] content, String contentType);

    void verifyPrivateObjectExists(String objectKey, String expectedContentType, long expectedSizeBytes);

    StoredAttachmentObject downloadPrivateObject(String objectKey);

    void deleteObjectQuietly(String objectKey);

    record StoredAttachmentObject(
            byte[] bytes,
            String contentType,
            long contentLength
    ) {
    }
}
