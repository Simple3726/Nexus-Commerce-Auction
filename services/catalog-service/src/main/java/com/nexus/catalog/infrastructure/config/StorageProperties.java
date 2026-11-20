package com.nexus.catalog.infrastructure.config;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.ConstructorBinding;
import org.springframework.boot.context.properties.bind.DefaultValue;

/**
 * S3-compatible object storage settings.
 *
 * <p>Local dev points {@code endpoint} at MinIO (http://localhost:9000). In production leave
 * {@code endpoint} blank so the AWS SDK talks to real S3, and leave {@code accessKey} blank so the
 * SDK falls back to the default credential chain (IAM role / env vars).
 *
 * @param publicBaseUrl base URL that the browser uses to read an object; the final image URL is
 *                      {@code publicBaseUrl + "/" + objectKey}. When blank it is derived from
 *                      {@code endpoint}/{@code bucketName} (MinIO) or the AWS virtual-host URL (S3).
 * @param cvBucketName  isolated private bucket for applicant CV documents (never exposed publicly).
 */
@ConfigurationProperties(prefix = "storage.s3")
public record StorageProperties(
        @DefaultValue("nexus-product-images") String bucketName,
        @DefaultValue("ap-southeast-1") String region,
        String endpoint,
        String accessKey,
        String secretKey,
        @DefaultValue("true") boolean pathStyleAccess,
        @DefaultValue("false") boolean autoCreateBucket,
        String publicBaseUrl,
        @DefaultValue("nexus-private-cvs") String cvBucketName
) {

    @ConstructorBinding
    public StorageProperties {
    }

    /**
     * Backward-compatible 8-argument constructor preserving existing callers.
     */
    public StorageProperties(
            String bucketName,
            String region,
            String endpoint,
            String accessKey,
            String secretKey,
            boolean pathStyleAccess,
            boolean autoCreateBucket,
            String publicBaseUrl
    ) {
        this(
                bucketName,
                region,
                endpoint,
                accessKey,
                secretKey,
                pathStyleAccess,
                autoCreateBucket,
                publicBaseUrl,
                "nexus-private-cvs"
        );
    }

    public String effectiveCvBucketName() {
        return (cvBucketName != null && !cvBucketName.isBlank())
                ? cvBucketName.trim()
                : "nexus-private-cvs";
    }

    public boolean hasEndpoint() {
        return endpoint != null && !endpoint.isBlank();
    }

    public boolean hasStaticCredentials() {
        return accessKey != null && !accessKey.isBlank()
                && secretKey != null && !secretKey.isBlank();
    }

    /** Base URL (no trailing slash) used to build public object URLs. */
    public String resolvePublicBaseUrl() {
        if (publicBaseUrl != null && !publicBaseUrl.isBlank()) {
            return stripTrailingSlash(publicBaseUrl.trim());
        }
        if (hasEndpoint()) {
            return stripTrailingSlash(endpoint.trim()) + "/" + bucketName;
        }
        return "https://" + bucketName + ".s3." + region + ".amazonaws.com";
    }

    private static String stripTrailingSlash(String value) {
        return value.endsWith("/") ? value.substring(0, value.length() - 1) : value;
    }
}

