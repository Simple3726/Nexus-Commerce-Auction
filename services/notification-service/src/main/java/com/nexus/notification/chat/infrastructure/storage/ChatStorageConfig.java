package com.nexus.notification.chat.infrastructure.storage;

import jakarta.annotation.PostConstruct;
import java.net.URI;
import java.util.Arrays;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.env.Environment;
import software.amazon.awssdk.auth.credentials.AwsBasicCredentials;
import software.amazon.awssdk.auth.credentials.AwsCredentialsProvider;
import software.amazon.awssdk.auth.credentials.DefaultCredentialsProvider;
import software.amazon.awssdk.auth.credentials.StaticCredentialsProvider;
import software.amazon.awssdk.regions.Region;
import software.amazon.awssdk.services.s3.S3Client;
import software.amazon.awssdk.services.s3.S3ClientBuilder;

/**
 * Builds private S3/MinIO client for chat attachments and enforces fail-closed security config.
 */
@Configuration
@EnableConfigurationProperties(ChatStorageProperties.class)
public class ChatStorageConfig {

    private final ChatStorageProperties properties;
    private final Environment environment;

    public ChatStorageConfig(ChatStorageProperties properties, @Autowired(required = false) Environment environment) {
        this.properties = properties;
        this.environment = environment;
    }

    @PostConstruct
    public void validateConfiguration() {
        if (properties.bucketName() == null || properties.bucketName().isBlank()) {
            throw new IllegalStateException("nexus.chat.storage.bucket-name must not be blank");
        }
        if (ChatStorageProperties.FORBIDDEN_PUBLIC_PRODUCT_BUCKET.equalsIgnoreCase(properties.bucketName().trim())) {
            throw new IllegalStateException(
                    "Chat attachments MUST use private bucket (nexus-chat-attachments), never nexus-product-images"
            );
        }
        boolean restrictedProfile = environment != null && environment.getActiveProfiles() != null
                && Arrays.stream(environment.getActiveProfiles())
                        .anyMatch(p -> "prod".equalsIgnoreCase(p)
                                || "production".equalsIgnoreCase(p)
                                || "staging".equalsIgnoreCase(p));
        if (restrictedProfile && (properties.signingSecret() == null
                || properties.signingSecret().isBlank()
                || ChatStorageProperties.DEFAULT_LOCAL_SIGNING_SECRET.equals(properties.signingSecret().trim()))) {
            throw new IllegalStateException(
                    "Production/Staging requires non-default nexus.chat.storage.signing-secret"
            );
        }
    }

    @Bean(name = "chatS3Client", destroyMethod = "close")
    public S3Client chatS3Client() {
        AwsCredentialsProvider credentials = properties.hasStaticCredentials()
                ? StaticCredentialsProvider.create(
                        AwsBasicCredentials.create(properties.accessKey(), properties.secretKey()))
                : DefaultCredentialsProvider.create();

        String resolvedRegion = (properties.region() != null && !properties.region().isBlank())
                ? properties.region().trim()
                : "ap-southeast-1";

        S3ClientBuilder builder = S3Client.builder()
                .region(Region.of(resolvedRegion))
                .credentialsProvider(credentials)
                .forcePathStyle(properties.pathStyleAccess());

        if (properties.hasEndpoint()) {
            builder.endpointOverride(URI.create(properties.endpoint().trim()));
        }
        return builder.build();
    }
}
