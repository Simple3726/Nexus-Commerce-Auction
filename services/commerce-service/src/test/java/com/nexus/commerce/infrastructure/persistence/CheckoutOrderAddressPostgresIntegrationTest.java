package com.nexus.commerce.infrastructure.persistence;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.nexus.commerce.application.dto.CarrierShippingQuote;
import com.nexus.commerce.application.dto.InventoryReservationResult;
import com.nexus.commerce.application.dto.ShippingAddressDto;
import com.nexus.commerce.application.dto.request.ConfirmShippingRequest;
import com.nexus.commerce.application.dto.request.CreateOrderRequest;
import com.nexus.commerce.application.dto.request.GetShippingOptionsRequest;
import com.nexus.commerce.application.dto.request.InitializeCheckoutRequest;
import com.nexus.commerce.application.dto.response.CheckoutResponse;
import com.nexus.commerce.application.dto.response.OrderResponse;
import com.nexus.commerce.application.port.out.CatalogClientPort;
import com.nexus.commerce.application.port.out.CatalogVariantDetails;
import com.nexus.commerce.application.port.out.FulfillmentClientPort;
import com.nexus.commerce.application.port.out.UserAddressClientPort;
import com.nexus.commerce.application.port.out.UserAddressClientPort.UserAddressSnapshot;
import com.nexus.commerce.application.service.CheckoutApplicationService;
import com.nexus.commerce.application.service.OrderApplicationService;
import com.nexus.commerce.domain.model.CartStatus;
import com.nexus.commerce.infrastructure.persistence.entity.CartItemJpaEntity;
import com.nexus.commerce.infrastructure.persistence.entity.CartJpaEntity;
import com.nexus.commerce.infrastructure.persistence.entity.OrderJpaEntity;
import com.nexus.commerce.infrastructure.persistence.repository.OrderSpringDataRepository;
import com.nexus.commerce.infrastructure.persistence.repository.SpringDataCartRepository;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;

@SpringBootTest
@Transactional
class CheckoutOrderAddressPostgresIntegrationTest extends AbstractPostgresIntegrationTest {

    @Autowired private SpringDataCartRepository cartRepository;
    @Autowired private OrderSpringDataRepository orderRepository;
    @Autowired private CheckoutApplicationService checkoutService;
    @Autowired private OrderApplicationService orderService;
    @Autowired private EntityManager entityManager;
    @Autowired private ObjectMapper objectMapper;

    @MockBean private CatalogClientPort catalogClientPort;
    @MockBean private FulfillmentClientPort fulfillmentClientPort;
    @MockBean private UserAddressClientPort userAddressClientPort;

    @Test
    @DisplayName("PostgreSQL IT: Checkout + Order persist authoritative UserAddressSnapshot and resist placeOrder override")
    void endToEndCheckoutAndOrder_persistsAuthoritativeAddressSnapshotInPostgres() throws Exception {
        UUID buyerId = UUID.randomUUID();
        UUID cartId = UUID.randomUUID();
        UUID productId = UUID.randomUUID();
        UUID skuId = UUID.randomUUID();
        UUID sellerId = UUID.randomUUID();
        UUID savedAddressId = UUID.randomUUID();

        CartJpaEntity cart = new CartJpaEntity();
        cart.setCartId(cartId);
        cart.setUserId(buyerId);
        cart.setStatus(CartStatus.ACTIVE);
        cart.setCurrency("VND");
        cart.setSubtotal(BigDecimal.valueOf(300000));
        cart.setTaxAmount(BigDecimal.ZERO);
        cart.setDiscountAmount(BigDecimal.ZERO);
        cart.setShippingFee(BigDecimal.ZERO);
        cart.setTotalAmount(BigDecimal.valueOf(300000));
        cart.setCreatedAt(Instant.now());
        cart.setUpdatedAt(Instant.now());
        cart.setItems(new ArrayList<>());

        CartItemJpaEntity item = new CartItemJpaEntity();
        item.setCartItemId(UUID.randomUUID());
        item.setCart(cart);
        item.setProductId(productId);
        item.setSkuId(skuId);
        item.setSellerId(sellerId);
        item.setQuantity(1);
        item.setUnitPrice(BigDecimal.valueOf(300000));
        item.setSubtotal(BigDecimal.valueOf(300000));
        item.setCreatedAt(Instant.now());
        item.setUpdatedAt(Instant.now());
        cart.getItems().add(item);
        cartRepository.saveAndFlush(cart);

        when(catalogClientPort.getVariantDetailsById(productId, skuId))
                .thenReturn(Optional.of(new CatalogVariantDetails(
                        productId, skuId, sellerId, "WATCH-1",
                        BigDecimal.valueOf(300000), "VND", "ACTIVE", "ACTIVE", "Auction Watch", "Steel"
                )));
        when(userAddressClientPort.getUserAddress(buyerId, savedAddressId))
                .thenReturn(Optional.of(new UserAddressSnapshot(
                        savedAddressId, buyerId, "SHIPPING", "Office",
                        "Nguyen Thi Buyer", "0912345678",
                        "123 Le Loi", null, "Phường Bến Thành", "Thành phố Hồ Chí Minh", "Vietnam",
                        "123 Le Loi, Phường Bến Thành, Thành phố Hồ Chí Minh",
                        "123 Le Loi, Phường Bến Thành, Thành phố Hồ Chí Minh",
                        "79", "26740", 202L, 20102L, "MAPPED", "2025-07-v1",
                        "VERIFIED", "VIETMAP", "STREET", "NOT_CHECKED",
                        Instant.parse("2026-11-20T08:00:00Z"), "123 Le Loi",
                        null, null, "place-leloi", "VIETMAP", true
                )));
        when(fulfillmentClientPort.getShippingQuotes(any(), any(), any()))
                .thenReturn(List.of(CarrierShippingQuote.builder()
                        .quoteId("QUOTE-PG-AUTH").carrierCode("GHN").carrierName("GHN")
                        .serviceTypeCode("2").serviceTypeName("Standard")
                        .carrierCost(BigDecimal.valueOf(22000)).estimatedDeliveryDays(2)
                        .estimatedDeliveryAt(Instant.now().plus(2, ChronoUnit.DAYS)).build()));
        when(fulfillmentClientPort.reserveInventory(any(), any(), any(), any()))
                .thenReturn(new InventoryReservationResult(UUID.randomUUID(), "ACTIVE", Instant.now().plusSeconds(900)));

        CheckoutResponse init = checkoutService.initializeCheckout(buyerId, new InitializeCheckoutRequest(cartId, "ck-auth-1"));
        checkoutService.getShippingOptions(buyerId, init.checkoutId(), new GetShippingOptionsRequest(
                new ShippingAddressDto("Spoofed", "000", "999 Spoof", "Fake", null, "Hanoi", "Vietnam", "VERIFIED"),
                null, null, null, null, savedAddressId
        ));
        checkoutService.confirmShipping(buyerId, init.checkoutId(), new ConfirmShippingRequest(
                "QUOTE-PG-AUTH", "GHN", "2", null, null, savedAddressId
        ));

        OrderResponse order = orderService.placeOrder(buyerId, new CreateOrderRequest(
                init.checkoutId(), "ord-auth-1", "{\"street\":\"MUTATE ATTEMPT\"}", "COD", "Handle carefully"
        ));

        entityManager.flush();
        entityManager.clear();

        OrderJpaEntity persisted = orderRepository.findById(order.orderId()).orElseThrow();
        JsonNode snap = objectMapper.readTree(persisted.getShippingAddress());
        assertThat(snap.path("shippingAddressId").asText()).isEqualTo(savedAddressId.toString());
        assertThat(snap.path("street").asText()).isEqualTo("123 Le Loi");
        assertThat(snap.path("city").asText()).isEqualTo("Thành phố Hồ Chí Minh");
        assertThat(snap.path("provinceCode").asText()).isEqualTo("79");
        assertThat(snap.path("wardCode").asText()).isEqualTo("26740");
        assertThat(snap.path("ghnMappingStatus").asText()).isEqualTo("MAPPED");
        assertThat(snap.path("verificationStatus").asText()).isEqualTo("VERIFIED");
        assertThat(snap.has("latitude")).isFalse();
        assertThat(snap.has("longitude")).isFalse();
    }
}
