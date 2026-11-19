package com.nexus.commerce.infrastructure.storage;

import com.nexus.commerce.application.port.DocumentStorageService;
import com.nexus.commerce.domain.exception.CommerceErrorCode;
import com.nexus.commerce.infrastructure.config.StorageProperties;
import com.nexus.common.exception.BusinessException;
import java.io.InputStream;
import java.util.concurrent.atomic.AtomicBoolean;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;
import software.amazon.awssdk.core.sync.RequestBody;
import software.amazon.awssdk.services.s3.S3Client;
import software.amazon.awssdk.services.s3.model.CreateBucketRequest;
import software.amazon.awssdk.services.s3.model.HeadBucketRequest;
import software.amazon.awssdk.services.s3.model.PutBucketPolicyRequest;
import software.amazon.awssdk.services.s3.model.PutObjectRequest;
import software.amazon.awssdk.services.s3.model.S3Exception;

/** AWS SDK v2 adapter for storing real estate transaction documents in MinIO or AWS S3. */
@Slf4j
@Component
@RequiredArgsConstructor
public class S3DocumentStorageService implements DocumentStorageService {

    private final S3Client s3Client;
    private final StorageProperties props;
    private final AtomicBoolean bucketReady = new AtomicBoolean(false);

    @Override
    public String put(String key, InputStream content, long contentLength, String contentType) {
        try {
            ensureBucket();
            String resolvedType = (contentType != null && !contentType.isBlank())
                    ? contentType
                    : "application/octet-stream";
            s3Client.putObject(
                    PutObjectRequest.builder()
                            .bucket(props.bucketName())
                            .key(key)
                            .contentType(resolvedType)
                            .cacheControl("public, max-age=31536000, immutable")
                            .build(),
                    RequestBody.fromInputStream(content, contentLength));
            return props.resolvePublicBaseUrl() + "/" + key;
        } catch (RuntimeException ex) {
            log.error("Failed to store document object {} in bucket {}", key, props.bucketName(), ex);
            throw new BusinessException(CommerceErrorCode.COM_INVALID_REQUEST,
                    "Could not upload document to object storage");
        }
    }

    private void ensureBucket() {
        if (bucketReady.get()) {
            return;
        }
        try {
            s3Client.headBucket(HeadBucketRequest.builder().bucket(props.bucketName()).build());
            bucketReady.set(true);
        } catch (S3Exception ex) {
            if (!props.autoCreateBucket() || ex.statusCode() != 404) {
                throw ex;
            }
            s3Client.createBucket(CreateBucketRequest.builder().bucket(props.bucketName()).build());
            String policy = """
                    {"Version":"2012-10-17","Statement":[{"Sid":"PublicRead","Effect":"Allow","Principal":"*",\
                    "Action":["s3:GetObject"],"Resource":["arn:aws:s3:::%s/*"]}]}"""
                    .formatted(props.bucketName());
            s3Client.putBucketPolicy(PutBucketPolicyRequest.builder().bucket(props.bucketName()).policy(policy).build());
            bucketReady.set(true);
        }
    }
}
