package com.nexus.catalog.infrastructure.storage;

import com.nexus.catalog.application.port.ObjectStorageService;
import com.nexus.catalog.infrastructure.config.StorageProperties;
import java.io.InputStream;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicBoolean;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;
import software.amazon.awssdk.core.sync.RequestBody;
import software.amazon.awssdk.services.s3.S3Client;
import software.amazon.awssdk.services.s3.model.CreateBucketRequest;
import software.amazon.awssdk.services.s3.model.DeleteObjectRequest;
import software.amazon.awssdk.services.s3.model.HeadBucketRequest;
import software.amazon.awssdk.services.s3.model.HeadObjectRequest;
import software.amazon.awssdk.services.s3.model.ListObjectsV2Request;
import software.amazon.awssdk.services.s3.model.ListObjectsV2Response;
import software.amazon.awssdk.services.s3.model.NoSuchKeyException;
import software.amazon.awssdk.services.s3.model.PutBucketPolicyRequest;
import software.amazon.awssdk.services.s3.model.PutObjectRequest;
import software.amazon.awssdk.services.s3.model.S3Exception;
import software.amazon.awssdk.services.s3.model.S3Object;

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
    public void delete(String key) {
        try {
            ensureBucket();
            s3Client.deleteObject(DeleteObjectRequest.builder().bucket(props.bucketName()).key(key).build());
        } catch (RuntimeException ex) {
            throw new ObjectStorageException("Failed to delete object " + key, ex);
        }
    }

    @Override
    public List<StoredObject> listObjects(String prefix) {
        if (prefix == null || prefix.isBlank()) {
            return List.of();
        }
        try {
            ensureBucket();
            List<StoredObject> results = new ArrayList<>();
            String continuationToken = null;
            do {
                ListObjectsV2Request.Builder req = ListObjectsV2Request.builder()
                        .bucket(props.bucketName())
                        .prefix(prefix);
                if (continuationToken != null) {
                    req.continuationToken(continuationToken);
                }
                ListObjectsV2Response response = s3Client.listObjectsV2(req.build());
                for (S3Object obj : response.contents()) {
                    results.add(new StoredObject(obj.key(), obj.lastModified()));
                }
                continuationToken = Boolean.TRUE.equals(response.isTruncated())
                        ? response.nextContinuationToken()
                        : null;
            } while (continuationToken != null);
            return results;
        } catch (RuntimeException ex) {
            log.error("Failed to list objects with prefix {}: {}", prefix, ex.getMessage());
            throw new ObjectStorageException("Failed to list object storage prefix " + prefix, ex);
        }
    }

    @Override
    public Optional<String> findKey(UUID ownerId, boolean isAdmin, String mediaIdOrKey) {
        if (mediaIdOrKey == null || mediaIdOrKey.isBlank()) {
            return Optional.empty();
        }
        ensureBucket();
        String candidate = mediaIdOrKey.trim();

        // 1. Direct object key or full URL provided
        if (candidate.contains("products/")) {
            String directKey = candidate.substring(candidate.indexOf("products/"));
            try {
                s3Client.headObject(HeadObjectRequest.builder().bucket(props.bucketName()).key(directKey).build());
                return Optional.of(directKey);
            } catch (NoSuchKeyException ex) {
                return Optional.empty();
            } catch (S3Exception ex) {
                if (ex.statusCode() == 404) {
                    return Optional.empty();
                }
                throw new ObjectStorageException("Failed to check object existence: " + directKey, ex);
            }
        }

        // 2. Identifier provided (e.g. "med_<uuid>" or raw "<uuid>")
        String rawId = candidate.startsWith("med_") ? candidate.substring(4) : candidate;
        String prefix = (isAdmin || ownerId == null) ? "products/" : "products/" + ownerId + "/";

        try {
            ListObjectsV2Response listResponse = s3Client.listObjectsV2(
                    ListObjectsV2Request.builder()
                            .bucket(props.bucketName())
                            .prefix(prefix)
                            .build()
            );

            return listResponse.contents().stream()
                    .map(S3Object::key)
                    .filter(k -> k.contains("/" + rawId + ".") || k.endsWith("/" + rawId) || k.contains(rawId))
                    .findFirst();
        } catch (RuntimeException ex) {
            log.error("Failed to list objects with prefix {} for search: {}", prefix, ex.getMessage());
            throw new ObjectStorageException("Failed to search object storage", ex);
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
