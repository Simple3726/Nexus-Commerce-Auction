package com.nexus.commerce.infrastructure.persistence;

import com.fasterxml.jackson.databind.JsonNode;
import com.nexus.commerce.infrastructure.persistence.entity.OrderItemJpaEntity;
import com.nexus.commerce.infrastructure.persistence.entity.OrderJpaEntity;
import com.nexus.commerce.infrastructure.persistence.repository.OrderSpringDataRepository;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.boot.test.web.client.TestRestTemplate;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.oauth2.jwt.JwtDecoder;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

@SpringBootTest(
        webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT,
        properties = {
                "nexus.internal.token=it-secret-commerce-token",
                "spring.task.scheduling.enabled=false"
        }
)
class InternalDisputePostgresIntegrationTest extends AbstractPostgresIntegrationTest {

    @LocalServerPort
    private int port;

    @Autowired
    private TestRestTemplate restTemplate;

    @Autowired
    private DisputeJpaRepository disputeRepository;

    @Autowired
    private OrderSpringDataRepository orderRepository;

    @MockBean
    private JwtDecoder jwtDecoder;

    private final List<UUID> createdDisputeIds = new ArrayList<>();
    private final List<UUID> createdOrderIds = new ArrayList<>();

    @AfterEach
    void cleanUpFixtures() {
        if (!createdDisputeIds.isEmpty()) {
            disputeRepository.deleteAllById(createdDisputeIds);
            createdDisputeIds.clear();
        }
        if (!createdOrderIds.isEmpty()) {
            orderRepository.deleteAllById(createdOrderIds);
            createdOrderIds.clear();
        }
    }

    @Test
    void internalDisputeEndpoint_missingOrInvalidToken_shouldReturn401() {
        ResponseEntity<JsonNode> missingResp = restTemplate.getForEntity(
                "http://localhost:" + port + "/api/v1/internal/commerce/disputes/DSP-8821",
                JsonNode.class);
        assertThat(missingResp.getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED);

        HttpHeaders badHeaders = new HttpHeaders();
        badHeaders.set("X-Internal-Token", "invalid-token");
        ResponseEntity<JsonNode> badResp = restTemplate.exchange(
                "http://localhost:" + port + "/api/v1/internal/commerce/disputes/DSP-8821",
                HttpMethod.GET,
                new HttpEntity<>(badHeaders),
                JsonNode.class);
        assertThat(badResp.getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED);
    }

    @Test
    void legacySeedDisputeDsp8821_shouldFailClosed422WithoutLeakingDetails() {
        ResponseEntity<JsonNode> response = restTemplate.exchange(
                "http://localhost:" + port + "/api/v1/internal/commerce/disputes/DSP-8821",
                HttpMethod.GET,
                new HttpEntity<>(internalHeaders()),
                JsonNode.class);

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.UNPROCESSABLE_ENTITY);
        assertThat(response.getBody()).isNotNull();
        assertThat(response.getBody().path("success").asBoolean()).isFalse();
        assertThat(response.getBody().path("error").path("code").asText())
                .isEqualTo("CHAT_DISPUTE_LEGACY_PARTICIPANT_UNRESOLVED");
        assertThat(response.getBody().path("data").isMissingNode() || response.getBody().path("data").isNull()).isTrue();
    }

    @Test
    void uuidAndDspLookup_shouldResolveSameCanonicalDisputeFromPostgres() {
        UUID buyerId = UUID.randomUUID();
        UUID sellerId = UUID.randomUUID();
        String code = "DSP-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase();

        DisputeJpaEntity saved = disputeRepository.save(DisputeJpaEntity.builder()
                .disputeCode(code)
                .buyerId(buyerId.toString())
                .buyerName("IT Buyer")
                .sellerId(sellerId.toString())
                .sellerName("IT Seller")
                .itemTitle("Canon EOS R6 II")
                .escrowAmount(BigDecimal.valueOf(2500))
                .typeBadge("ITEM NOT AS DESCRIBED")
                .reasonTitle("Lens scratch")
                .status("OPEN")
                .build());
        createdDisputeIds.add(saved.getDisputeId());

        ResponseEntity<JsonNode> byCode = restTemplate.exchange(
                "http://localhost:" + port + "/api/v1/internal/commerce/disputes/" + code.toLowerCase(),
                HttpMethod.GET,
                new HttpEntity<>(internalHeaders()),
                JsonNode.class);

        ResponseEntity<JsonNode> byUuid = restTemplate.exchange(
                "http://localhost:" + port + "/api/v1/internal/commerce/disputes/" + saved.getDisputeId(),
                HttpMethod.GET,
                new HttpEntity<>(internalHeaders()),
                JsonNode.class);

        assertThat(byCode.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(byUuid.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(byCode.getBody().path("data")).isEqualTo(byUuid.getBody().path("data"));
        assertThat(byCode.getBody().path("data").path("disputeId").asText()).isEqualTo(saved.getDisputeId().toString());
        assertThat(byCode.getBody().path("data").path("buyerId").asText()).isEqualTo(buyerId.toString());
        assertThat(byCode.getBody().path("data").path("sellerId").asText()).isEqualTo(sellerId.toString());
        assertThat(byCode.getBody().path("data").path("hasVerifiedParticipantUuids").asBoolean()).isTrue();
        assertThat(byCode.getBody().path("data").has("escrowAmount")).isFalse();
    }

    @Test
    void orderLinkedDispute_shouldResolveAuthoritativeParticipantsFromOrdersTable() {
        UUID orderId = UUID.randomUUID();
        UUID buyerId = UUID.randomUUID();
        UUID sellerId = UUID.randomUUID();
        Instant now = Instant.now();

        OrderJpaEntity order = OrderJpaEntity.builder()
                .orderId(orderId)
                .orderNumber("ORD-IT-" + orderId.toString().substring(0, 8).toUpperCase())
                .idempotencyKey("idem-" + orderId)
                .source("AUCTION")
                .auctionId(UUID.randomUUID())
                .userId(buyerId)
                .status("PAID")
                .currency("VND")
                .subtotal(BigDecimal.valueOf(1000000))
                .taxAmount(BigDecimal.ZERO)
                .discountAmount(BigDecimal.ZERO)
                .shippingFee(BigDecimal.ZERO)
                .carrierCost(BigDecimal.ZERO)
                .totalAmount(BigDecimal.valueOf(1000000))
                .createdAt(now)
                .updatedAt(now)
                .build();

        OrderItemJpaEntity item = OrderItemJpaEntity.builder()
                .orderItemId(UUID.randomUUID())
                .order(order)
                .productId(UUID.randomUUID())
                .skuId(UUID.randomUUID())
                .sellerId(sellerId)
                .productName("Order Authoritative Item")
                .quantity(1)
                .unitPrice(BigDecimal.valueOf(1000000))
                .discountAmount(BigDecimal.ZERO)
                .subtotal(BigDecimal.valueOf(1000000))
                .createdAt(now)
                .updatedAt(now)
                .build();
        order.setItems(new ArrayList<>(List.of(item)));
        orderRepository.save(order);
        createdOrderIds.add(orderId);

        String code = "DSP-ORD-" + UUID.randomUUID().toString().substring(0, 6).toUpperCase();
        DisputeJpaEntity savedDispute = disputeRepository.save(DisputeJpaEntity.builder()
                .disputeCode(code)
                .orderId(orderId)
                .buyerId("USR-LEGACY")
                .buyerName("Order Buyer")
                .sellerId("SLR-UNKNOWN")
                .sellerName("Order Seller")
                .itemTitle("Order Authoritative Item")
                .typeBadge("REFUND REQUEST")
                .reasonTitle("Missing accessories")
                .status("OPEN")
                .build());
        createdDisputeIds.add(savedDispute.getDisputeId());

        ResponseEntity<JsonNode> resp = restTemplate.exchange(
                "http://localhost:" + port + "/api/v1/internal/commerce/disputes/" + code,
                HttpMethod.GET,
                new HttpEntity<>(internalHeaders()),
                JsonNode.class);

        assertThat(resp.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(resp.getBody().path("data").path("orderId").asText()).isEqualTo(orderId.toString());
        assertThat(resp.getBody().path("data").path("buyerId").asText()).isEqualTo(buyerId.toString());
        assertThat(resp.getBody().path("data").path("sellerId").asText()).isEqualTo(sellerId.toString());
        assertThat(resp.getBody().path("data").path("hasVerifiedParticipantUuids").asBoolean()).isTrue();
    }

    private HttpHeaders internalHeaders() {
        HttpHeaders headers = new HttpHeaders();
        headers.set("X-Internal-Token", "it-secret-commerce-token");
        return headers;
    }
}
