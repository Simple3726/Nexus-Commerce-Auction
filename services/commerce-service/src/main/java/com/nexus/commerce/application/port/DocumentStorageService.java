package com.nexus.commerce.application.port;

import java.io.InputStream;

/** Port to an S3-compatible object store (MinIO in dev, AWS S3 in prod) for transaction documents. */
public interface DocumentStorageService {

    /** Stores an object under {@code key} and returns its public URL. */
    String put(String key, InputStream content, long contentLength, String contentType);
}
