package com.nexus.catalog.interfaces.rest;

import static org.assertj.core.api.Assertions.assertThat;

import com.nexus.catalog.infrastructure.persistence.AbstractPostgresIntegrationTest;
import com.nexus.catalog.infrastructure.persistence.ProductVariantJpaEntity;
import com.nexus.catalog.infrastructure.persistence.ProductVariantJpaRepository;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.client.TestRestTemplate;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.test.context.ActiveProfiles;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@ActiveProfiles("test")
class InternalCatalogRealHttpIntegrationTest extends AbstractPostgresIntegrationTest {

    @LocalServerPort
    private int port;

    @Autowired
    private TestRestTemplate restTemplate;

    @Autowired
    private ProductVariantJpaRepository variantRepository;

    @Value("${nexus.internal.token:nexus-internal-secret-token}")
    private String internalToken;

    private static final UUID SEED_SELLER_ID = UUID.fromString("33333333-3333-4333-8333-333333333333");
    private static final UUID SEED_VARIANT_ID = UUID.fromString("aaaaaaaa-1111-4111-8111-111111111111");
    private static final String SEED_SKU = "PLANAR-STD-01";

    private String url(String path) {
        return "http://localhost:" + port + path;
    }

    @Test
    @DisplayName("Real HTTP: GET /api/v1/internal/catalog/skus/{id}/ownership with valid token returns 200 OK")
    void testRealHttp_ValidToken_Returns200() {
        // Set stock for seeded variant
        ProductVariantJpaEntity v = variantRepository.findById(SEED_VARIANT_ID).orElseThrow();
        v.setStockQuantity(10);
        variantRepository.save(v);

        HttpHeaders headers = new HttpHeaders();
        headers.set("X-Internal-Token", internalToken);
        HttpEntity<?> entity = new HttpEntity<>(headers);

        String path = "/api/v1/internal/catalog/skus/" + SEED_SKU + "/ownership?sellerId=" + SEED_SELLER_ID;
        ResponseEntity<Map> response = restTemplate.exchange(url(path), HttpMethod.GET, entity, Map.class);

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(response.getBody()).isNotNull();
        assertThat(response.getBody().get("success")).isEqualTo(true);

        Map<String, Object> data = (Map<String, Object>) response.getBody().get("data");
        assertThat(data).isNotNull();
        assertThat(data.get("sku")).isEqualTo(SEED_SKU);
        assertThat(data.get("productName")).isEqualTo("Studio Reference Planar Headphones");
        assertThat(data.get("eligible")).isEqualTo(true);
    }

    @Test
    @DisplayName("Real HTTP: GET without X-Internal-Token returns 401 Unauthorized")
    void testRealHttp_MissingToken_Returns401() {
        HttpHeaders headers = new HttpHeaders();
        HttpEntity<?> entity = new HttpEntity<>(headers);

        String path = "/api/v1/internal/catalog/skus/" + SEED_SKU + "/ownership?sellerId=" + SEED_SELLER_ID;
        ResponseEntity<Map> response = restTemplate.exchange(url(path), HttpMethod.GET, entity, Map.class);

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED);
        assertThat(response.getBody()).isNotNull();
        assertThat(response.getBody().get("success")).isEqualTo(false);
    }

    @Test
    @DisplayName("Real HTTP: GET with invalid X-Internal-Token returns 401 Unauthorized")
    void testRealHttp_InvalidToken_Returns401() {
        HttpHeaders headers = new HttpHeaders();
        headers.set("X-Internal-Token", "fake-token");
        HttpEntity<?> entity = new HttpEntity<>(headers);

        String path = "/api/v1/internal/catalog/skus/" + SEED_SKU + "/ownership?sellerId=" + SEED_SELLER_ID;
        ResponseEntity<Map> response = restTemplate.exchange(url(path), HttpMethod.GET, entity, Map.class);

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED);
        assertThat(response.getBody()).isNotNull();
        assertThat(response.getBody().get("success")).isEqualTo(false);
    }

    @Test
    @DisplayName("Real HTTP: GET with wrong sellerId returns 403 Forbidden")
    void testRealHttp_WrongSeller_Returns403() {
        HttpHeaders headers = new HttpHeaders();
        headers.set("X-Internal-Token", internalToken);
        HttpEntity<?> entity = new HttpEntity<>(headers);

        UUID wrongSeller = UUID.randomUUID();
        String path = "/api/v1/internal/catalog/skus/" + SEED_SKU + "/ownership?sellerId=" + wrongSeller;
        ResponseEntity<Map> response = restTemplate.exchange(url(path), HttpMethod.GET, entity, Map.class);

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);
        assertThat(response.getBody()).isNotNull();
        assertThat(response.getBody().get("success")).isEqualTo(false);
    }

    @Test
    @DisplayName("Real HTTP: GET with non-existent SKU returns 404 Not Found")
    void testRealHttp_NonExistentSku_Returns404() {
        HttpHeaders headers = new HttpHeaders();
        headers.set("X-Internal-Token", internalToken);
        HttpEntity<?> entity = new HttpEntity<>(headers);

        String path = "/api/v1/internal/catalog/skus/NON-EXISTENT-SKU/ownership?sellerId=" + SEED_SELLER_ID;
        ResponseEntity<Map> response = restTemplate.exchange(url(path), HttpMethod.GET, entity, Map.class);

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.NOT_FOUND);
        assertThat(response.getBody()).isNotNull();
        assertThat(response.getBody().get("success")).isEqualTo(false);
    }
}

