package com.nexus.commerce.infrastructure.config;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.DefaultValue;

/** S3-compatible object storage settings for commerce-service. */
@ConfigurationProperties(prefix = "storage.s3")
public record StorageProperties(
        @DefaultValue("nexus-product-images") String bucketName,
        @DefaultValue("ap-southeast-1") String region,
        String endpoint,
        String accessKey,
        String secretKey,
        @DefaultValue("true") boolean pathStyleAccess,
        @DefaultValue("false") boolean autoCreateBucket,
        String publicBaseUrl
) {

    public boolean hasEndpoint() {
        return endpoint != null && !endpoint.isBlank();
    }

    public boolean hasStaticCredentials() {
        return accessKey != null && !accessKey.isBlank()
                && secretKey != null && !secretKey.isBlank();
    }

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
