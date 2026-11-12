package com.nexus.fulfillment.interfaces.rest;

import com.nexus.common.exception.BusinessException;
import com.nexus.fulfillment.application.dto.InternalEventRequest;
import com.nexus.fulfillment.application.service.InventoryService;
import com.nexus.fulfillment.application.service.ProductVariantCreatedEventListener;
import com.nexus.fulfillment.infrastructure.exception.FulfillmentErrorCode;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.ResponseEntity;

import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class InternalEventControllerTest {

    @Mock
    private ProductVariantCreatedEventListener eventListener;

    @Mock
    private InventoryService inventoryService;

    private InternalEventController controller;
    private final String token = "nexus-internal-secret-token";

    @BeforeEach
    void setUp() {
        controller = new InternalEventController(eventListener, inventoryService, token);
    }

    @Test
    @DisplayName("ingestEvent: throws INVALID_INTERNAL_TOKEN when token is invalid or missing")
    void ingestEvent_invalidToken() {
        InternalEventRequest request = InternalEventRequest.builder()
                .eventId(UUID.randomUUID())
                .eventType("order.paid.v1")
                .sourceService("commerce-service")
                .payload(Map.of())
                .build();

        assertThatThrownBy(() -> controller.ingestEvent("wrong-token", request))
                .isInstanceOf(BusinessException.class)
                .extracting("errorCode")
                .isEqualTo(FulfillmentErrorCode.INVALID_INTERNAL_TOKEN);
    }

    @Test
    @DisplayName("ingestEvent: delegates order.paid.v1 to inventoryService")
    void ingestEvent_orderPaid() {
        InternalEventRequest request = InternalEventRequest.builder()
                .eventId(UUID.randomUUID())
                .eventType("order.paid.v1")
                .sourceService("commerce-service")
                .payload(Map.of("orderId", UUID.randomUUID().toString()))
                .build();

        ResponseEntity<Map<String, Object>> res = controller.ingestEvent(token, request);

        assertThat(res.getBody()).isNotNull();
        assertThat(res.getBody().get("status")).isEqualTo("ACCEPTED");
        verify(inventoryService).handleOrderPaidEvent(request);
    }

    @Test
    @DisplayName("ingestEvent: delegates auction.cancelled.v1 to inventoryService")
    void ingestEvent_auctionCancelled() {
        InternalEventRequest request = InternalEventRequest.builder()
                .eventId(UUID.randomUUID())
                .eventType("auction.cancelled.v1")
                .sourceService("auction-service")
                .payload(Map.of("auctionId", UUID.randomUUID().toString()))
                .build();

        ResponseEntity<Map<String, Object>> res = controller.ingestEvent(token, request);

        assertThat(res.getBody()).isNotNull();
        assertThat(res.getBody().get("status")).isEqualTo("ACCEPTED");
        verify(inventoryService).handleAuctionCancelledEvent(request);
    }

    @Test
    @DisplayName("ingestEvent: delegates auction.failed.v1 to inventoryService")
    void ingestEvent_auctionFailed() {
        InternalEventRequest request = InternalEventRequest.builder()
                .eventId(UUID.randomUUID())
                .eventType("auction.failed.v1")
                .sourceService("auction-service")
                .payload(Map.of("auctionId", UUID.randomUUID().toString()))
                .build();

        ResponseEntity<Map<String, Object>> res = controller.ingestEvent(token, request);

        assertThat(res.getBody()).isNotNull();
        assertThat(res.getBody().get("status")).isEqualTo("ACCEPTED");
        verify(inventoryService).handleAuctionFailedEvent(request);
    }

    @Test
    @DisplayName("ingestEvent: delegates auction.payment.timeout.v1 to inventoryService")
    void ingestEvent_auctionPaymentTimeout() {
        InternalEventRequest request = InternalEventRequest.builder()
                .eventId(UUID.randomUUID())
                .eventType("auction.payment.timeout.v1")
                .sourceService("auction-service")
                .payload(Map.of("auctionId", UUID.randomUUID().toString()))
                .build();

        ResponseEntity<Map<String, Object>> res = controller.ingestEvent(token, request);

        assertThat(res.getBody()).isNotNull();
        assertThat(res.getBody().get("status")).isEqualTo("ACCEPTED");
        verify(inventoryService).handleAuctionPaymentTimeoutEvent(request);
    }

    @Test
    @DisplayName("ingestEvent: delegates auction.completed.v1 to inventoryService")
    void ingestEvent_auctionCompleted() {
        InternalEventRequest request = InternalEventRequest.builder()
                .eventId(UUID.randomUUID())
                .eventType("auction.completed.v1")
                .sourceService("auction-service")
                .payload(Map.of("auctionId", UUID.randomUUID().toString()))
                .build();

        ResponseEntity<Map<String, Object>> res = controller.ingestEvent(token, request);

        assertThat(res.getBody()).isNotNull();
        assertThat(res.getBody().get("status")).isEqualTo("ACCEPTED");
        verify(inventoryService).handleAuctionCompletedEvent(request);
    }

    @Test
    @DisplayName("createReservation: delegates to inventoryService")
    void createReservation_delegates() {
        Map<String, Object> req = Map.of("referenceType", "CHECKOUT");
        when(inventoryService.createReservation(req)).thenReturn(Map.of("status", "ACTIVE"));

        ResponseEntity<Map<String, Object>> res = controller.createReservation(token, req);

        assertThat(res.getBody()).isNotNull();
        assertThat(res.getBody().get("status")).isEqualTo("ACTIVE");
        verify(inventoryService).createReservation(req);
    }

    @Test
    @DisplayName("commitReservation: delegates to inventoryService")
    void commitReservation_delegates() {
        Map<String, Object> req = Map.of("orderId", UUID.randomUUID().toString());
        when(inventoryService.commitReservation(eq("RES-1"), eq(req))).thenReturn(Map.of("status", "COMMITTED"));

        ResponseEntity<Map<String, Object>> res = controller.commitReservation(token, "RES-1", req);

        assertThat(res.getBody()).isNotNull();
        assertThat(res.getBody().get("status")).isEqualTo("COMMITTED");
        verify(inventoryService).commitReservation("RES-1", req);
    }

    @Test
    @DisplayName("releaseReservation: delegates to inventoryService with request body")
    void releaseReservation_delegates() {
        Map<String, Object> req = Map.of("reason", "AUCTION_CANCELLED");
        when(inventoryService.releaseReservation(eq("RES-1"), eq(req))).thenReturn(Map.of("status", "RELEASED"));

        ResponseEntity<Map<String, Object>> res = controller.releaseReservation(token, "RES-1", req);

        assertThat(res.getBody()).isNotNull();
        assertThat(res.getBody().get("status")).isEqualTo("RELEASED");
        verify(inventoryService).releaseReservation("RES-1", req);
    }
}
