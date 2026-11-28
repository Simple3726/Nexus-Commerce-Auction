package com.nexus.catalog.application.port;

import java.io.InputStream;

/**
 * Output port for private CV object storage (isolated from public product image buckets).
 */
public interface PrivateCvStorageService {

    /**
     * Uploads a validated CV document bytes payload into the private bucket without public ACL/policy.
     */
    void putPrivate(String objectKey, byte[] content, String contentType);

    /**
     * Opens a stream to read an uploaded CV object for authorized backend streaming.
     *
     * @throws PrivateCvObjectNotFoundException when the object does not exist in private storage
     * @throws PrivateCvStorageException        on backend I/O or connectivity errors
     */
    InputStream openStream(String objectKey);

    /**
     * Best-effort deletion for orphan compensation and cleanup jobs.
     */
    void deleteQuietly(String objectKey);
}
