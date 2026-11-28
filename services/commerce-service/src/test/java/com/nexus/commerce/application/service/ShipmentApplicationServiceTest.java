package com.nexus.commerce.application.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.nexus.commerce.application.port.out.CatalogClientPort;
import com.nexus.commerce.application.port.out.CatalogVariantDetails;
import com.nexus.commerce.application.port.out.FulfillmentClientPort;
import com.nexus.commerce.domain.model.Order;
import com.nexus.commerce.domain.model.OrderItem;
import com.nexus.commerce.domain.model.OrderStatus;
import com.nexus.commerce.domain.model.Payment;
import com.nexus.commerce.domain.repository.OrderRepository;
import com.nexus.commerce.domain.repository.OrderStatusHistoryRepository;
import com.nexus.commerce.domain.repository.PaymentRepository;
import com.nexus.common.exception.BusinessException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class ShipmentApplicationServiceTest {

    @Mock OrderRepository orderRepository;
    @Mock OrderStatusHistoryRepository historyRepository;
    @Mock FulfillmentClientPort fulfillmentClientPort;
    @Mock CatalogClientPort catalogClientPort;
    @Mock OrderApplicationService orderApplicationService;

    ShipmentApplicationService service;
    UUID sellerId = UUID.randomUUID();
    UUID orderId = UUID.randomUUID();

    @BeforeEach
    void setUp() {
        service = new ShipmentApplicationService(orderRepository, historyRepository, fulfillmentClientPort, new ObjectMapper(), catalogClientPort);
        service.setOrderApplicationService(orderApplicationService);
    }

    private Order order(OrderStatus status) {
        return Order.builder().orderId(orderId).orderNumber("ORD-1").userId(UUID.randomUUID()).status(status)
                .shippingAddress("{\"fullName\":\"A\",\"phone\":\"0987654321\",\"street\":\"12 Nguyen Hue\",\"ward\":\"Phường Sài Gòn\",\"city\":\"Hồ Chí Minh\"}")
                .items(List.of(OrderItem.builder().sellerId(sellerId).productName("P").skuCode("S").quantity(1).build()))
                .build();
    }

    @Test
    void callbackMovesOrderForward() {
        Order o = order(OrderStatus.PROCESSING);
        when(orderRepository.findById(orderId)).thenReturn(Optional.of(o));
        when(orderRepository.save(any())).thenAnswer(i -> i.getArgument(0));

        service.applyShipmentCallback(orderId, "SHIPPED", "in transit");

        assertEquals(OrderStatus.SHIPPED, o.getStatus());
        verify(historyRepository).save(any());
    }

    @Test
    void callbackNeverMovesBackwardsOrTouchesCancelled() {
        Order shipped = order(OrderStatus.SHIPPED);
        when(orderRepository.findById(orderId)).thenReturn(Optional.of(shipped));
        service.applyShipmentCallback(orderId, "PROCESSING", "late callback");
        assertEquals(OrderStatus.SHIPPED, shipped.getStatus());

        Order cancelled = order(OrderStatus.CANCELLED);
        when(orderRepository.findById(orderId)).thenReturn(Optional.of(cancelled));
        service.applyShipmentCallback(orderId, "DELIVERED", "x");
        assertEquals(OrderStatus.CANCELLED, cancelled.getStatus());
        verify(orderRepository, never()).save(any());
    }

    @Test
    void deliveredSetsCompletedAt() {
        Order o = order(OrderStatus.SHIPPED);
        when(orderRepository.findById(orderId)).thenReturn(Optional.of(o));
        when(orderRepository.save(any())).thenAnswer(i -> i.getArgument(0));
        service.applyShipmentCallback(orderId, "DELIVERED", null);
        assertEquals(OrderStatus.DELIVERED, o.getStatus());
        assertNotNull(o.getCompletedAt());
        verify(orderApplicationService).disburseOrderToSeller(o);
    }

    @Test
    void shipmentOnlyEventsDoNotChangeOrder() {
        service.applyShipmentCallback(orderId, null, "delivery failed");
        verifyNoInteractions(orderRepository);
    }

    @Test
    void sellerCannotShipUnpaidOrder() {
        when(orderRepository.findById(orderId)).thenReturn(Optional.of(order(OrderStatus.PENDING_PAYMENT)));
        assertThrows(BusinessException.class, () -> service.createShipment(sellerId, orderId.toString()));
        verifyNoInteractions(fulfillmentClientPort);
    }

    @Test
    void otherSellerForbidden() {
        when(orderRepository.findById(orderId)).thenReturn(Optional.of(order(OrderStatus.PAID)));
        assertThrows(BusinessException.class, () -> service.createShipment(UUID.randomUUID(), orderId.toString()));
    }

    @Test
    void createShipmentSendsTwoLevelReceiverAndMovesOrderToProcessing() {
        Order o = order(OrderStatus.PAID);
        when(orderRepository.findById(orderId)).thenReturn(Optional.of(o));
        when(orderRepository.save(any())).thenAnswer(i -> i.getArgument(0));
        when(fulfillmentClientPort.createShipment(any())).thenReturn(Map.of("trackingNumber", "LYFMFL"));

        Map<String, Object> res = service.createShipment(sellerId, orderId.toString());

        assertEquals("LYFMFL", res.get("trackingNumber"));
        assertEquals(OrderStatus.PROCESSING, o.getStatus());
        verify(fulfillmentClientPort).createShipment(argThat(p -> {
            @SuppressWarnings("unchecked") Map<String, Object> r = (Map<String, Object>) p.get("receiver");
            return "Phường Sài Gòn".equals(r.get("ward")) && "Hồ Chí Minh".equals(r.get("city")) && !r.containsKey("district");
        }));
    }

    @Test
    void createShipmentResolvesPlaceholderProductNamesFromCatalog() {
        UUID prodId = UUID.randomUUID();
        UUID skuId = UUID.randomUUID();
        OrderItem placeholderItem = OrderItem.builder()
                .sellerId(sellerId)
                .productId(prodId)
                .skuId(skuId)
                .productName("Product - SKU-123456")
                .skuCode("SKU-123456")
                .quantity(1)
                .build();

        Order o = Order.builder().orderId(orderId).orderNumber("ORD-1").userId(UUID.randomUUID()).status(OrderStatus.PAID)
                .shippingAddress("{\"fullName\":\"A\",\"phone\":\"0987654321\",\"street\":\"12 Nguyen Hue\",\"ward\":\"Phường Sài Gòn\",\"city\":\"Hồ Chí Minh\"}")
                .items(List.of(placeholderItem))
                .build();

        when(orderRepository.findById(orderId)).thenReturn(Optional.of(o));
        when(orderRepository.save(any())).thenAnswer(i -> i.getArgument(0));
        when(fulfillmentClientPort.createShipment(any())).thenReturn(Map.of("trackingNumber", "LYFMFL"));
        when(catalogClientPort.getVariantDetailsById(prodId, skuId)).thenReturn(Optional.of(new CatalogVariantDetails(
                prodId, skuId, sellerId, "SKU-123456", BigDecimal.valueOf(100000), "VND", "ACTIVE", "ACTIVE",
                "Keychron Mechanical Keyboard", "Standard"
        )));

        Map<String, Object> res = service.createShipment(sellerId, orderId.toString());

        assertEquals("LYFMFL", res.get("trackingNumber"));
        assertEquals("Keychron Mechanical Keyboard", placeholderItem.getProductName());
        verify(fulfillmentClientPort).createShipment(argThat(p -> {
            @SuppressWarnings("unchecked") List<Map<String, Object>> items = (List<Map<String, Object>>) p.get("items");
            return items != null && items.size() == 1 && "Keychron Mechanical Keyboard".equals(items.get(0).get("name"));
        }));
    }

    @Test
    void createShipmentOmitsCodAmountForConfirmedWalletOrder() {
        PaymentRepository paymentRepository = mock(PaymentRepository.class);
        service.setPaymentRepository(paymentRepository);

        Order o = Order.builder()
                .orderId(orderId)
                .orderNumber("ORD-WALLET")
                .userId(UUID.randomUUID())
                .status(OrderStatus.CONFIRMED)
                .paidAt(Instant.now())
                .subtotal(BigDecimal.valueOf(200000))
                .shippingFee(BigDecimal.valueOf(38600))
                .totalAmount(BigDecimal.valueOf(238600))
                .shippingAddress("{\"fullName\":\"A\",\"phone\":\"0987654321\",\"street\":\"12 Nguyen Hue\",\"ward\":\"Phường Sài Gòn\",\"city\":\"Hồ Chí Minh\"}")
                .items(List.of(OrderItem.builder().sellerId(sellerId).productName("P").skuCode("S").quantity(1).build()))
                .build();

        when(orderRepository.findById(orderId)).thenReturn(Optional.of(o));
        when(orderRepository.save(any())).thenAnswer(i -> i.getArgument(0));
        when(paymentRepository.findLatestByOrderId(orderId)).thenReturn(Optional.of(
                Payment.builder().orderId(orderId).method("WALLET").provider("WALLET").build()
        ));
        when(fulfillmentClientPort.createShipment(any())).thenReturn(Map.of("trackingNumber", "LYVBM9"));

        service.createShipment(sellerId, orderId.toString());

        verify(fulfillmentClientPort).createShipment(argThat(p -> !p.containsKey("codAmount")));
    }

    @Test
    void createShipmentSendsFullCheckoutTotalAsCodAmountForConfirmedCodOrder() {
        PaymentRepository paymentRepository = mock(PaymentRepository.class);
        service.setPaymentRepository(paymentRepository);

        Order o = Order.builder()
                .orderId(orderId)
                .orderNumber("ORD-COD")
                .userId(UUID.randomUUID())
                .status(OrderStatus.CONFIRMED)
                .paidAt(null)
                .subtotal(BigDecimal.valueOf(200000))
                .shippingFee(BigDecimal.valueOf(38600))
                .totalAmount(BigDecimal.valueOf(238600))
                .shippingAddress("{\"fullName\":\"A\",\"phone\":\"0987654321\",\"street\":\"12 Nguyen Hue\",\"ward\":\"Phường Sài Gòn\",\"city\":\"Hồ Chí Minh\"}")
                .items(List.of(OrderItem.builder().sellerId(sellerId).productName("P").skuCode("S").quantity(1).build()))
                .build();

        when(orderRepository.findById(orderId)).thenReturn(Optional.of(o));
        when(orderRepository.save(any())).thenAnswer(i -> i.getArgument(0));
        when(paymentRepository.findLatestByOrderId(orderId)).thenReturn(Optional.of(
                Payment.builder().orderId(orderId).method("COD").provider("COD").build()
        ));
        when(fulfillmentClientPort.createShipment(any())).thenReturn(Map.of("trackingNumber", "LYCOD1"));

        service.createShipment(sellerId, orderId.toString());

        verify(fulfillmentClientPort).createShipment(argThat(p ->
                p.get("codAmount") instanceof BigDecimal cod && cod.compareTo(BigDecimal.valueOf(238600)) == 0
        ));
    }
}

