package com.nexus.catalog.infrastructure.storage;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.nexus.catalog.application.port.PrivateCvObjectNotFoundException;
import com.nexus.catalog.application.port.PrivateCvStorageException;
import com.nexus.catalog.infrastructure.config.StorageProperties;
import java.io.InputStream;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.util.UUID;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.testcontainers.containers.GenericContainer;
import org.testcontainers.containers.wait.strategy.Wait;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.utility.DockerImageName;
import software.amazon.awssdk.auth.credentials.AwsBasicCredentials;
import software.amazon.awssdk.auth.credentials.StaticCredentialsProvider;
import software.amazon.awssdk.regions.Region;
import software.amazon.awssdk.services.s3.S3Client;
import software.amazon.awssdk.services.s3.S3Configuration;
import software.amazon.awssdk.services.s3.model.S3Exception;

@Testcontainers(disabledWithoutDocker = true)
class S3PrivateCvStorageServiceIntegrationTest {

    private static final String MINIO_ACCESS_KEY = "minioadmin";
    private static final String MINIO_SECRET_KEY = "minioadminsecret123";
    private static final String PRIVATE_BUCKET = "nexus-private-cvs";

    static {
        if (System.getProperty("api.version") == null && System.getenv("DOCKER_API_VERSION") == null) {
            System.setProperty("api.version", "1.44");
        }
    }

    @Container
    static final GenericContainer<?> MINIO = new GenericContainer<>(DockerImageName.parse("elestio/minio:latest"))
            .withExposedPorts(9000)
            .withEnv("MINIO_ROOT_USER", MINIO_ACCESS_KEY)
            .withEnv("MINIO_ROOT_PASSWORD", MINIO_SECRET_KEY)
            .withCommand("server", "/data")
            .waitingFor(Wait.forHttp("/minio/health/live").forPort(9000));

    private static S3Client s3Client;
    private static String endpoint;
    private static S3PrivateCvStorageService storageService;

    @BeforeAll
    static void setUpClient() {
        endpoint = "http://" + MINIO.getHost() + ":" + MINIO.getMappedPort(9000);
        s3Client = S3Client.builder()
                .endpointOverride(URI.create(endpoint))
                .region(Region.AP_SOUTHEAST_1)
                .credentialsProvider(StaticCredentialsProvider.create(
                        AwsBasicCredentials.create(MINIO_ACCESS_KEY, MINIO_SECRET_KEY)))
                .serviceConfiguration(S3Configuration.builder().pathStyleAccessEnabled(true).build())
                .build();
        StorageProperties props = new StorageProperties(
                "nexus-product-images",
                "ap-southeast-1",
                endpoint,
                MINIO_ACCESS_KEY,
                MINIO_SECRET_KEY,
                true,
                true,
                "",
                PRIVATE_BUCKET
        );
        storageService = new S3PrivateCvStorageService(s3Client, props);
    }

    @AfterAll
    static void tearDown() {
        if (s3Client != null) {
            s3Client.close();
        }
    }

    @Test
    @DisplayName("Stores CV objects in nexus-private-cvs without public policy, blocks anonymous HTTP, reads & deletes cleanly")
    void privateBucketLifecycleAndAccessControl() throws Exception {
        String objectKey = "job-applications/cvs/" + UUID.randomUUID() + "/resume.pdf";
        byte[] payload = "%PDF-1.4\nPrivate CV payload\n%%EOF\n".getBytes(StandardCharsets.US_ASCII);

        storageService.putPrivate(objectKey, payload, "application/pdf");

        // 1. Bucket policy must NOT be configured for public access
        assertThatThrownBy(() -> s3Client.getBucketPolicy(b -> b.bucket(PRIVATE_BUCKET)))
                .isInstanceOf(S3Exception.class)
                .satisfies(ex -> assertThat(((S3Exception) ex).statusCode()).isEqualTo(404));

        // 2. Direct unauthenticated HTTP GET must be denied (403 Forbidden)
        HttpClient http = HttpClient.newHttpClient();
        HttpRequest req = HttpRequest.newBuilder()
                .uri(URI.create(endpoint + "/" + PRIVATE_BUCKET + "/" + objectKey))
                .GET()
                .build();
        HttpResponse<byte[]> anonymousResp = http.send(req, HttpResponse.BodyHandlers.ofByteArray());
        assertThat(anonymousResp.statusCode()).isEqualTo(403);

        // 3. Authenticated backend stream returns exact uploaded bytes
        try (InputStream stream = storageService.openStream(objectKey)) {
            assertThat(stream.readAllBytes()).isEqualTo(payload);
        }

        // 4. Upload DOCX object, block anonymous HTTP GET, read back, and delete both cleanly
        String docxKey = "job-applications/cvs/" + UUID.randomUUID() + "/resume.docx";
        byte[] docxPayload = new byte[]{0x50, 0x4B, 0x03, 0x04, 0x14, 0x00};
        storageService.putPrivate(
                docxKey,
                docxPayload,
                "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
        );
        HttpRequest docxReq = HttpRequest.newBuilder()
                .uri(URI.create(endpoint + "/" + PRIVATE_BUCKET + "/" + docxKey))
                .GET()
                .build();
        assertThat(http.send(docxReq, HttpResponse.BodyHandlers.ofByteArray()).statusCode()).isEqualTo(403);
        try (InputStream docxStream = storageService.openStream(docxKey)) {
            assertThat(docxStream.readAllBytes()).isEqualTo(docxPayload);
        }

        // 5. Delete quietly removes objects; reading afterward throws PrivateCvObjectNotFoundException
        storageService.deleteQuietly(objectKey);
        storageService.deleteQuietly(docxKey);
        assertThatThrownBy(() -> storageService.openStream(objectKey))
                .isInstanceOf(PrivateCvObjectNotFoundException.class)
                .satisfies(ex -> assertThat(ex.getMessage()).doesNotContain(objectKey));
        assertThatThrownBy(() -> storageService.openStream(docxKey))
                .isInstanceOf(PrivateCvObjectNotFoundException.class)
                .satisfies(ex -> assertThat(ex.getMessage()).doesNotContain(docxKey));
    }

    @Test
    @DisplayName("Backend S3 failure translates to PrivateCvStorageException without leaking credentials or object keys")
    void storageFailureDoesNotLeakSecrets() {
        S3Client unreachableClient = S3Client.builder()
                .endpointOverride(URI.create("http://127.0.0.1:1"))
                .region(Region.AP_SOUTHEAST_1)
                .credentialsProvider(StaticCredentialsProvider.create(
                        AwsBasicCredentials.create(MINIO_ACCESS_KEY, MINIO_SECRET_KEY)))
                .serviceConfiguration(S3Configuration.builder().pathStyleAccessEnabled(true).build())
                .build();
        try {
            StorageProperties brokenProps = new StorageProperties(
                    "nexus-product-images",
                    "ap-southeast-1",
                    "http://127.0.0.1:1",
                    MINIO_ACCESS_KEY,
                    MINIO_SECRET_KEY,
                    true,
                    true,
                    "",
                    PRIVATE_BUCKET
            );
            S3PrivateCvStorageService brokenService = new S3PrivateCvStorageService(unreachableClient, brokenProps);
            String secretObjectKey = "job-applications/cvs/secret-user-cv-" + UUID.randomUUID() + ".pdf";

            assertThatThrownBy(() -> brokenService.putPrivate(
                    secretObjectKey,
                    "%PDF-1.4\n%%EOF".getBytes(StandardCharsets.US_ASCII),
                    "application/pdf"))
                    .isInstanceOf(PrivateCvStorageException.class)
                    .satisfies(ex -> {
                        assertThat(ex.getMessage()).doesNotContain(MINIO_ACCESS_KEY);
                        assertThat(ex.getMessage()).doesNotContain(MINIO_SECRET_KEY);
                        assertThat(ex.getMessage()).doesNotContain(secretObjectKey);
                    });
        } finally {
            unreachableClient.close();
        }
    }
}
