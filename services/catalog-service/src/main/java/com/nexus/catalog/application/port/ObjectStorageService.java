package com.nexus.catalog.application.port;

import java.io.InputStream;

/**
 * Port to an S3-compatible object store (MinIO in dev, AWS S3 in prod).
 * The application layer depends only on this interface, never on the AWS SDK.
 */
public interface ObjectStorageService {

    /** Stores the object under {@code key}; throws {@link ObjectStorageException} on any failure. */
    void put(String key, InputStream content, long contentLength, String contentType);

    /** Best-effort delete used to roll back a partially uploaded batch. Never throws. */
    void deleteQuietly(String key);

    /** Public URL the browser can use to read the object. */
    String publicUrl(String key);

    /** Raised when the object store cannot be reached or rejects the request. */
    class ObjectStorageException extends RuntimeException {
        public ObjectStorageException(String message, Throwable cause) {
            super(message, cause);
        }
    }
}

