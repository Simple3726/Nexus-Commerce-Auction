package com.nexus.catalog.infrastructure.storage;

import com.nexus.catalog.application.port.PrivateCvObjectNotFoundException;
import com.nexus.catalog.application.port.PrivateCvStorageException;
import com.nexus.catalog.application.port.PrivateCvStorageService;
import com.nexus.catalog.infrastructure.config.StorageProperties;
import java.io.InputStream;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import software.amazon.awssdk.core.exception.SdkException;
import software.amazon.awssdk.core.sync.RequestBody;
import software.amazon.awssdk.services.s3.S3Client;
import software.amazon.awssdk.services.s3.model.CreateBucketRequest;
import software.amazon.awssdk.services.s3.model.DeleteObjectRequest;
import software.amazon.awssdk.services.s3.model.GetObjectRequest;
import software.amazon.awssdk.services.s3.model.HeadBucketRequest;
import software.amazon.awssdk.services.s3.model.NoSuchBucketException;
import software.amazon.awssdk.services.s3.model.NoSuchKeyException;
import software.amazon.awssdk.services.s3.model.PutObjectRequest;
import software.amazon.awssdk.services.s3.model.S3Exception;

/**
 * S3/MinIO adapter for private applicant CV storage.
 *
 * <p>Always writes to {@link StorageProperties#effectiveCvBucketName()} and never attaches a public
 * bucket policy or public-read ACL. Exceptions never expose credentials or raw object keys.
 */
@Service
public class S3PrivateCvStorageService implements PrivateCvStorageService {

    private static final Logger log = LoggerFactory.getLogger(S3PrivateCvStorageService.class);

    private final S3Client s3Client;
    private final StorageProperties properties;
    private volatile boolean bucketVerified = false;

    public S3PrivateCvStorageService(S3Client s3Client, StorageProperties properties) {
        this.s3Client = s3Client;
        this.properties = properties;
    }

    @Override
    public void putPrivate(String objectKey, byte[] content, String contentType) {
        if (objectKey == null || objectKey.isBlank() || content == null) {
            throw new IllegalArgumentException("Private CV objectKey and content must not be empty");
        }
        String bucket = properties.effectiveCvBucketName();
        ensurePrivateBucketExists(bucket);
        try {
            PutObjectRequest request = PutObjectRequest.builder()
                    .bucket(bucket)
                    .key(objectKey)
                    .contentType(contentType)
                    .contentLength((long) content.length)
                    .build();
            s3Client.putObject(request, RequestBody.fromBytes(content));
        } catch (SdkException ex) {
            log.warn("Failed to upload private CV document to bucket {}", bucket);
            throw new PrivateCvStorageException("Private CV storage upload failed", ex);
        }
    }

    @Override
    public InputStream openStream(String objectKey) {
        if (objectKey == null || objectKey.isBlank()) {
            throw new PrivateCvObjectNotFoundException("Private CV object not found");
        }
        String bucket = properties.effectiveCvBucketName();
        try {
            GetObjectRequest request = GetObjectRequest.builder()
                    .bucket(bucket)
                    .key(objectKey)
                    .build();
            return s3Client.getObject(request);
        } catch (NoSuchKeyException | NoSuchBucketException ex) {
            throw new PrivateCvObjectNotFoundException("Private CV object not found", ex);
        } catch (S3Exception ex) {
            if (ex.statusCode() == 404) {
                throw new PrivateCvObjectNotFoundException("Private CV object not found", ex);
            }
            log.warn("Failed to stream private CV document from bucket {}: HTTP {}", bucket, ex.statusCode());
            throw new PrivateCvStorageException("Private CV storage read failed", ex);
        } catch (SdkException ex) {
            log.warn("Failed to stream private CV document from bucket {}", bucket);
            throw new PrivateCvStorageException("Private CV storage read failed", ex);
        }
    }

    @Override
    public void deleteQuietly(String objectKey) {
        if (objectKey == null || objectKey.isBlank()) {
            return;
        }
        String bucket = properties.effectiveCvBucketName();
        try {
            s3Client.deleteObject(DeleteObjectRequest.builder()
                    .bucket(bucket)
                    .key(objectKey)
                    .build());
        } catch (SdkException ex) {
            log.warn("Best-effort private CV object deletion failed in bucket {}", bucket);
        }
    }

    /**
     * Ensures the private bucket exists when {@code autoCreateBucket} is enabled.
     * Deliberately NEVER configures any public bucket policy or ACL.
     */
    private void ensurePrivateBucketExists(String bucket) {
        if (!properties.autoCreateBucket() || bucketVerified) {
            return;
        }
        synchronized (this) {
            if (bucketVerified) {
                return;
            }
            try {
                s3Client.headBucket(HeadBucketRequest.builder().bucket(bucket).build());
                bucketVerified = true;
            } catch (S3Exception ex) {
                if (ex.statusCode() == 404) {
                    try {
                        s3Client.createBucket(CreateBucketRequest.builder().bucket(bucket).build());
                        bucketVerified = true;
                    } catch (S3Exception createEx) {
                        if (createEx.statusCode() == 409) {
                            bucketVerified = true;
                        } else {
                            throw new PrivateCvStorageException("Unable to initialize private CV bucket", createEx);
                        }
                    }
                } else {
                    throw new PrivateCvStorageException("Unable to access private CV bucket", ex);
                }
            } catch (SdkException ex) {
                throw new PrivateCvStorageException("Unable to reach private CV bucket", ex);
            }
        }
    }
}
