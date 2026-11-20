package com.nexus.catalog.application.port;

/**
 * Thrown when a requested CV object cannot be found in private object storage.
 */
public class PrivateCvObjectNotFoundException extends RuntimeException {

    public PrivateCvObjectNotFoundException(String message) {
        super(message);
    }

    public PrivateCvObjectNotFoundException(String message, Throwable cause) {
        super(message, cause);
    }
}
