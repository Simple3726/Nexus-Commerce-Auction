package com.nexus.catalog.application.port;

import java.io.InputStream;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

/**
 * Port to an S3-compatible object store (MinIO in dev, AWS S3 in prod).
 * The application layer depends only on this interface, never on the AWS SDK.
 */
public interface ObjectStorageService {

    /** Stores the object under {@code key}; throws {@link ObjectStorageException} on any failure. */
    void put(String key, InputStream content, long contentLength, String contentType);

    /** Best-effort delete used to roll back a partially uploaded batch or clean up superseded objects. Never throws. */
    void deleteQuietly(String key);

    /** Deletes the object under {@code key}; throws {@link ObjectStorageException} on any failure. */
    void delete(String key);

    /** Lists all stored objects matching {@code prefix}. */
    List<StoredObject> listObjects(String prefix);

    /** Resolves the S3 object key matching the given identifier within caller ownership scope. */
    Optional<String> findKey(UUID ownerId, boolean isAdmin, String mediaIdOrKey);

    /** Public URL the browser can use to read the object. */
    String publicUrl(String key);

    /** Metadata summary of an object stored in S3/MinIO. */
    record StoredObject(String key, Instant lastModified) {
    }

    /** Raised when the object store cannot be reached or rejects the request. */
    class ObjectStorageException extends RuntimeException {
        public ObjectStorageException(String message, Throwable cause) {
            super(message, cause);
        }
    }
}
