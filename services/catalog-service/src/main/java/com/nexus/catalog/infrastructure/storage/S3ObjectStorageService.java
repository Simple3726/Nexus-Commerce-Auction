package com.nexus.catalog.infrastructure.storage;

import com.nexus.catalog.application.port.ObjectStorageService;
import com.nexus.catalog.infrastructure.config.StorageProperties;
import java.io.InputStream;
import java.util.concurrent.atomic.AtomicBoolean;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;
import software.amazon.awssdk.core.sync.RequestBody;
import software.amazon.awssdk.services.s3.S3Client;
import software.amazon.awssdk.services.s3.model.CreateBucketRequest;
import software.amazon.awssdk.services.s3.model.DeleteObjectRequest;
import software.amazon.awssdk.services.s3.model.HeadBucketRequest;
import software.amazon.awssdk.services.s3.model.S3Exception;
import software.amazon.awssdk.services.s3.model.PutBucketPolicyRequest;
import software.amazon.awssdk.services.s3.model.PutObjectRequest;

/** AWS SDK v2 adapter. Works against MinIO or AWS S3 depending only on {@link StorageProperties}. */
@Component
public class S3ObjectStorageService implements ObjectStorageService {

    private static final Logger log = LoggerFactory.getLogger(S3ObjectStorageService.class);

    private final S3Client s3Client;
    private final StorageProperties props;
    private final AtomicBoolean bucketReady = new AtomicBoolean(false);

    public S3ObjectStorageService(S3Client s3Client, StorageProperties props) {
        this.s3Client = s3Client;
        this.props = props;
    }

    @Override
    public void put(String key, InputStream content, long contentLength, String contentType) {
        try {
            ensureBucket();
            s3Client.putObject(
                    PutObjectRequest.builder()
                            .bucket(props.bucketName())
                            .key(key)
                            .contentType(contentType)
                            .cacheControl("public, max-age=31536000, immutable")
                            .build(),
                    RequestBody.fromInputStream(content, contentLength));
        } catch (RuntimeException ex) {
            throw new ObjectStorageException("Failed to store object " + key, ex);
        }
    }

    @Override
    public void deleteQuietly(String key) {
        try {
            s3Client.deleteObject(DeleteObjectRequest.builder().bucket(props.bucketName()).key(key).build());
        } catch (RuntimeException ex) {
            log.warn("Could not roll back uploaded object {}: {}", key, ex.getMessage());
        }
    }

    @Override
    public String publicUrl(String key) {
        return props.resolvePublicBaseUrl() + "/" + key;
    }

    /**
     * Lazily makes sure the bucket exists. Creating the bucket (and opening it for public read) is
     * only done when {@code storage.s3.auto-create-bucket=true}, which is meant for local MinIO.
     * In production the bucket and its policy are managed by infrastructure, not by the app.
     */
    private void ensureBucket() {
        if (bucketReady.get()) {
            return;
        }
        try {
            s3Client.headBucket(HeadBucketRequest.builder().bucket(props.bucketName()).build());
        } catch (S3Exception ex) {
            // HEAD on a missing bucket yields a bare 404 (MinIO does not always map it to NoSuchBucket).
            if (ex.statusCode() != 404 || !props.autoCreateBucket()) {
                throw ex;
            }
            createPublicBucket();
        }
        bucketReady.set(true);
    }

    private void createPublicBucket() {
        s3Client.createBucket(CreateBucketRequest.builder().bucket(props.bucketName()).build());
        s3Client.putBucketPolicy(PutBucketPolicyRequest.builder()
                .bucket(props.bucketName())
                .policy(publicReadPolicy(props.bucketName()))
                .build());
        log.info("Created bucket '{}' with public read policy", props.bucketName());
    }

    private static String publicReadPolicy(String bucket) {
        return """
                {"Version":"2012-10-17","Statement":[{"Effect":"Allow","Principal":"*",\
                "Action":["s3:GetObject"],"Resource":["arn:aws:s3:::%s/*"]}]}"""
                .formatted(bucket);
    }
}
