package com.nexus.notification.chat.infrastructure.storage;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.DefaultValue;

/**
 * Isolated private object storage configuration for chat attachments.
 * Distinct from public product image buckets; never permits PublicRead policy.
 */
@ConfigurationProperties(prefix = "nexus.chat.storage")
public record ChatStorageProperties(
        @DefaultValue("nexus-chat-attachments") String bucketName,
        @DefaultValue("ap-southeast-1") String region,
        String endpoint,
        String accessKey,
        String secretKey,
        @DefaultValue("true") boolean pathStyleAccess,
        @DefaultValue("false") boolean autoCreateBucket,
        @DefaultValue("nexus-local-chat-attachment-signing-secret") String signingSecret,
        @DefaultValue("1800") long uploadTokenTtlSeconds
) {
    public static final String FORBIDDEN_PUBLIC_PRODUCT_BUCKET = "nexus-product-images";
    public static final String DEFAULT_LOCAL_SIGNING_SECRET = "nexus-local-chat-attachment-signing-secret";

    public boolean hasEndpoint() {
        return endpoint != null && !endpoint.isBlank();
    }

    public boolean hasStaticCredentials() {
        return accessKey != null && !accessKey.isBlank()
                && secretKey != null && !secretKey.isBlank();
    }
}
