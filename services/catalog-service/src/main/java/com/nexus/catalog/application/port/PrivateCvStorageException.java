package com.nexus.catalog.application.port;

/**
 * Thrown when private CV object storage fails due to connectivity or backend errors.
 */
public class PrivateCvStorageException extends RuntimeException {

    public PrivateCvStorageException(String message) {
        super(message);
    }

    public PrivateCvStorageException(String message, Throwable cause) {
        super(message, cause);
    }
}
