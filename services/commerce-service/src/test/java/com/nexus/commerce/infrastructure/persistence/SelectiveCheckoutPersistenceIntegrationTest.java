package com.nexus.commerce.infrastructure.persistence;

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
import com.nexus.commerce.application.service.CheckoutApplicationService;
import com.nexus.commerce.application.service.OrderApplicationService;
import com.nexus.commerce.domain.model.CartStatus;
import com.nexus.commerce.domain.model.CheckoutStatus;
import com.nexus.commerce.domain.model.OrderStatus;
import com.nexus.commerce.infrastructure.persistence.entity.CartItemJpaEntity;
import com.nexus.commerce.infrastructure.persistence.entity.CartJpaEntity;
import com.nexus.commerce.infrastructure.persistence.entity.CheckoutJpaEntity;
import com.nexus.commerce.infrastructure.persistence.entity.OrderJpaEntity;
import com.nexus.commerce.infrastructure.persistence.repository.CheckoutSpringDataRepository;
import com.nexus.commerce.infrastructure.persistence.repository.OrderSpringDataRepository;
import com.nexus.commerce.infrastructure.persistence.repository.SpringDataCartItemRepository;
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
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.when;

@SpringBootTest
@Transactional
class SelectiveCheckoutPersistenceIntegrationTest extends AbstractPostgresIntegrationTest {

    @Autowired
    private SpringDataCartRepository cartRepository;

    @Autowired
    private SpringDataCartItemRepository cartItemRepository;

    @Autowired
    private CheckoutSpringDataRepository checkoutRepository;

    @Autowired
    private OrderSpringDataRepository orderRepository;

    @Autowired
    private CheckoutApplicationService checkoutApplicationService;

    @Autowired
    private OrderApplicationService orderApplicationService;

    @Autowired
    private EntityManager entityManager;

    @MockBean
    private CatalogClientPort catalogClientPort;

    @MockBean
    private FulfillmentClientPort fulfillmentClientPort;

    @Test
    @DisplayName("PostgreSQL end-to-end: selective checkout & order remove ONLY purchased item A and keep unselected item B in ACTIVE cart")
    void selectiveCheckoutAndOrder_persistsOnlySelectedItemAndKeepsUncheckedInActiveCart() {
        UUID buyerId = UUID.randomUUID();
        UUID sellerId = UUID.randomUUID();
        UUID productIdA = UUID.randomUUID();
        UUID skuIdA = UUID.randomUUID();
        UUID productIdB = UUID.randomUUID();
        UUID skuIdB = UUID.randomUUID();

        // 1. Seed ACTIVE Cart with Item A (qty 2 @ 100,000) and Item B (qty 3 @ 200,000)
        CartJpaEntity cart = new CartJpaEntity();
        cart.setCartId(UUID.randomUUID());
        cart.setUserId(buyerId);
        cart.setStatus(CartStatus.ACTIVE);
        cart.setCurrency("VND");
        cart.setSubtotal(BigDecimal.valueOf(800000));
        cart.setTaxAmount(BigDecimal.ZERO);
        cart.setDiscountAmount(BigDecimal.ZERO);
        cart.setShippingFee(BigDecimal.ZERO);
        cart.setTotalAmount(BigDecimal.valueOf(800000));
        cart.setCreatedAt(Instant.now());
        cart.setUpdatedAt(Instant.now());
        cart.setItems(new ArrayList<>());

        CartItemJpaEntity itemA = new CartItemJpaEntity();
        itemA.setCartItemId(UUID.randomUUID());
        itemA.setCart(cart);
        itemA.setProductId(productIdA);
        itemA.setSkuId(skuIdA);
        itemA.setSellerId(sellerId);
        itemA.setQuantity(2);
        itemA.setUnitPrice(BigDecimal.valueOf(100000));
        itemA.setSubtotal(BigDecimal.valueOf(200000));
        itemA.setCreatedAt(Instant.now());
        itemA.setUpdatedAt(Instant.now());
        cart.getItems().add(itemA);

        CartItemJpaEntity itemB = new CartItemJpaEntity();
        itemB.setCartItemId(UUID.randomUUID());
        itemB.setCart(cart);
        itemB.setProductId(productIdB);
        itemB.setSkuId(skuIdB);
        itemB.setSellerId(sellerId);
        itemB.setQuantity(3);
        itemB.setUnitPrice(BigDecimal.valueOf(200000));
        itemB.setSubtotal(BigDecimal.valueOf(600000));
        itemB.setCreatedAt(Instant.now());
        itemB.setUpdatedAt(Instant.now());
        cart.getItems().add(itemB);

        cartRepository.saveAndFlush(cart);

        when(catalogClientPort.getVariantDetailsById(eq(productIdA), eq(skuIdA))).thenReturn(Optional.of(
                new CatalogVariantDetails(productIdA, skuIdA, sellerId, "SKU-A",
                        BigDecimal.valueOf(100000), "VND", "ACTIVE", "ACTIVE", "Product A", "Red")
        ));

        // 2. Selective Initialize Checkout (only item A)
        InitializeCheckoutRequest initReq = new InitializeCheckoutRequest(
                cart.getCartId(), "pg-sel-chk-1", List.of(itemA.getCartItemId()), true
        );
        CheckoutResponse checkoutRes = checkoutApplicationService.initializeCheckout(buyerId, initReq);

        assertThat(checkoutRes.items()).hasSize(1);
        assertThat(checkoutRes.items().get(0).productId()).isEqualTo(productIdA);
        assertThat(checkoutRes.subtotal()).isEqualByComparingTo(BigDecimal.valueOf(200000));

        // 3. Query & confirm shipping
        ShippingAddressDto address = ShippingAddressDto.builder()
                .fullName("Nguyen Van A")
                .phone("0901234567")
                .street("123 Le Loi")
                .district("Quan 1")
                .city("Ho Chi Minh")
                .build();

        when(fulfillmentClientPort.getShippingQuotes(any(), any(), any()))
                .thenReturn(List.of(CarrierShippingQuote.builder()
                        .quoteId("QUOTE-PG-SEL")
                        .carrierCode("GHN")
                        .carrierName("GHN")
                        .serviceTypeCode("STANDARD")
                        .serviceTypeName("Standard")
                        .carrierCost(BigDecimal.valueOf(25000))
                        .estimatedDeliveryDays(2)
                        .estimatedDeliveryAt(Instant.now().plusSeconds(172800))
                        .build()));
        when(fulfillmentClientPort.reserveInventory(any(), any(), any(), any()))
                .thenReturn(new InventoryReservationResult(UUID.randomUUID(), "ACTIVE", Instant.now().plusSeconds(900)));

        checkoutApplicationService.getShippingOptions(
                buyerId, checkoutRes.checkoutId(), new GetShippingOptionsRequest(address)
        );
        checkoutApplicationService.confirmShipping(
                buyerId,
                checkoutRes.checkoutId(),
                new ConfirmShippingRequest("QUOTE-PG-SEL", "GHN", "STANDARD", address)
        );

        // 4. Place COD Order
        OrderResponse orderRes = orderApplicationService.placeOrder(
                buyerId,
                new CreateOrderRequest(
                        checkoutRes.checkoutId(),
                        "pg-sel-ord-1",
                        "{\"street\":\"123 Le Loi\"}",
                        "COD",
                        "Selective order PG test"
                )
        );

        assertThat(orderRes.status()).isEqualTo(OrderStatus.PENDING_PAYMENT);
        assertThat(orderRes.items()).hasSize(1);
        assertThat(orderRes.items().get(0).productId()).isEqualTo(productIdA);
        assertThat(orderRes.subtotal()).isEqualByComparingTo(BigDecimal.valueOf(200000));

        // Flush and clear persistence context to inspect real DB state
        entityManager.flush();
        entityManager.clear();

        // 5. Verify DB state: Checkout COMPLETED, Order saved with ONLY A, Cart ACTIVE with ONLY B (qty 3)
        CheckoutJpaEntity persistedCheckout = checkoutRepository.findById(checkoutRes.checkoutId()).orElseThrow();
        assertThat(persistedCheckout.getStatus()).isEqualTo(CheckoutStatus.COMPLETED);
        assertThat(persistedCheckout.getItems()).hasSize(1);

        OrderJpaEntity persistedOrder = orderRepository.findById(orderRes.orderId()).orElseThrow();
        assertThat(persistedOrder.getItems()).hasSize(1);
        assertThat(persistedOrder.getItems().get(0).getProductId()).isEqualTo(productIdA);

        CartJpaEntity persistedCart = cartRepository.findById(cart.getCartId()).orElseThrow();
        assertThat(persistedCart.getStatus()).isEqualTo(CartStatus.ACTIVE);
        assertThat(persistedCart.getItems()).hasSize(1);
        assertThat(persistedCart.getItems().get(0).getCartItemId()).isEqualTo(itemB.getCartItemId());
        assertThat(persistedCart.getItems().get(0).getQuantity()).isEqualTo(3);
        assertThat(persistedCart.getSubtotal()).isEqualByComparingTo(BigDecimal.valueOf(600000));

        assertThat(cartItemRepository.findById(itemA.getCartItemId())).isEmpty();
        assertThat(cartItemRepository.findById(itemB.getCartItemId())).isPresent();
    }

    @Test
    @DisplayName("PostgreSQL integration: buying multiple selected items across sellers keeps remaining unselected item in ACTIVE cart")
    void selectiveCheckoutAndOrder_multipleSelectedItemsAcrossSellers_preservesUnselectedInActiveCart() {
        UUID buyerId = UUID.randomUUID();
        UUID seller1 = UUID.randomUUID();
        UUID seller2 = UUID.randomUUID();
        UUID productA = UUID.randomUUID();
        UUID skuA = UUID.randomUUID();
        UUID productB = UUID.randomUUID();
        UUID skuB = UUID.randomUUID();
        UUID productC = UUID.randomUUID();
        UUID skuC = UUID.randomUUID();

        CartJpaEntity cart = new CartJpaEntity();
        cart.setCartId(UUID.randomUUID());
        cart.setUserId(buyerId);
        cart.setStatus(CartStatus.ACTIVE);
        cart.setCurrency("VND");
        cart.setSubtotal(BigDecimal.valueOf(1100000));
        cart.setTaxAmount(BigDecimal.ZERO);
        cart.setDiscountAmount(BigDecimal.ZERO);
        cart.setShippingFee(BigDecimal.ZERO);
        cart.setTotalAmount(BigDecimal.valueOf(1100000));
        cart.setCreatedAt(Instant.now());
        cart.setUpdatedAt(Instant.now());
        cart.setItems(new ArrayList<>());

        CartItemJpaEntity itemA = new CartItemJpaEntity();
        itemA.setCartItemId(UUID.randomUUID());
        itemA.setCart(cart);
        itemA.setProductId(productA);
        itemA.setSkuId(skuA);
        itemA.setSellerId(seller1);
        itemA.setQuantity(2);
        itemA.setUnitPrice(BigDecimal.valueOf(100000));
        itemA.setSubtotal(BigDecimal.valueOf(200000));
        itemA.setCreatedAt(Instant.now());
        itemA.setUpdatedAt(Instant.now());
        cart.getItems().add(itemA);

        CartItemJpaEntity itemB = new CartItemJpaEntity();
        itemB.setCartItemId(UUID.randomUUID());
        itemB.setCart(cart);
        itemB.setProductId(productB);
        itemB.setSkuId(skuB);
        itemB.setSellerId(seller1);
        itemB.setQuantity(3);
        itemB.setUnitPrice(BigDecimal.valueOf(200000));
        itemB.setSubtotal(BigDecimal.valueOf(600000));
        itemB.setCreatedAt(Instant.now());
        itemB.setUpdatedAt(Instant.now());
        cart.getItems().add(itemB);

        CartItemJpaEntity itemC = new CartItemJpaEntity();
        itemC.setCartItemId(UUID.randomUUID());
        itemC.setCart(cart);
        itemC.setProductId(productC);
        itemC.setSkuId(skuC);
        itemC.setSellerId(seller2);
        itemC.setQuantity(1);
        itemC.setUnitPrice(BigDecimal.valueOf(300000));
        itemC.setSubtotal(BigDecimal.valueOf(300000));
        itemC.setCreatedAt(Instant.now());
        itemC.setUpdatedAt(Instant.now());
        cart.getItems().add(itemC);

        cartRepository.saveAndFlush(cart);

        when(catalogClientPort.getVariantDetailsById(eq(productA), eq(skuA))).thenReturn(Optional.of(
                new CatalogVariantDetails(productA, skuA, seller1, "SKU-A",
                        BigDecimal.valueOf(100000), "VND", "ACTIVE", "ACTIVE", "Product A", "Red")
        ));
        when(catalogClientPort.getVariantDetailsById(eq(productC), eq(skuC))).thenReturn(Optional.of(
                new CatalogVariantDetails(productC, skuC, seller2, "SKU-C",
                        BigDecimal.valueOf(300000), "VND", "ACTIVE", "ACTIVE", "Product C", "Blue")
        ));

        CheckoutResponse checkoutRes = checkoutApplicationService.initializeCheckout(
                buyerId,
                new InitializeCheckoutRequest(cart.getCartId(), "pg-sel-multi-1", List.of(itemA.getCartItemId(), itemC.getCartItemId()), true)
        );
        assertThat(checkoutRes.items()).hasSize(2);
        assertThat(checkoutRes.subtotal()).isEqualByComparingTo(BigDecimal.valueOf(500000));

        ShippingAddressDto address = ShippingAddressDto.builder()
                .fullName("Nguyen Van A").phone("0901234567").street("123 Le Loi").district("Quan 1").city("Ho Chi Minh").build();

        when(fulfillmentClientPort.getShippingQuotes(any(), any(), any())).thenReturn(List.of(
                CarrierShippingQuote.builder().quoteId("QUOTE-PG-MULTI").carrierCode("GHN").carrierName("GHN")
                        .serviceTypeCode("STANDARD").serviceTypeName("Standard").carrierCost(BigDecimal.valueOf(30000))
                        .estimatedDeliveryDays(2).build()
        ));
        when(fulfillmentClientPort.reserveInventory(any(), any(), any(), any()))
                .thenReturn(new InventoryReservationResult(UUID.randomUUID(), "ACTIVE", Instant.now().plusSeconds(900)));

        checkoutApplicationService.getShippingOptions(buyerId, checkoutRes.checkoutId(), new GetShippingOptionsRequest(address));
        checkoutApplicationService.confirmShipping(buyerId, checkoutRes.checkoutId(), new ConfirmShippingRequest("QUOTE-PG-MULTI", "GHN", "STANDARD", address));

        OrderResponse orderRes = orderApplicationService.placeOrder(
                buyerId,
                new CreateOrderRequest(checkoutRes.checkoutId(), "pg-ord-multi-1", "{\"street\":\"123 Le Loi\"}", "COD", null)
        );
        assertThat(orderRes.items()).hasSize(2);
        assertThat(orderRes.subtotal()).isEqualByComparingTo(BigDecimal.valueOf(500000));

        entityManager.flush();
        entityManager.clear();

        OrderJpaEntity persistedOrder = orderRepository.findById(orderRes.orderId()).orElseThrow();
        assertThat(persistedOrder.getItems()).hasSize(2);
        assertThat(persistedOrder.getItems()).extracting(i -> i.getProductId()).containsExactlyInAnyOrder(productA, productC);

        CartJpaEntity persistedCart = cartRepository.findById(cart.getCartId()).orElseThrow();
        assertThat(persistedCart.getStatus()).isEqualTo(CartStatus.ACTIVE);
        assertThat(persistedCart.getItems()).hasSize(1);
        assertThat(persistedCart.getItems().get(0).getCartItemId()).isEqualTo(itemB.getCartItemId());
        assertThat(persistedCart.getItems().get(0).getQuantity()).isEqualTo(3);
        assertThat(persistedCart.getSubtotal()).isEqualByComparingTo(BigDecimal.valueOf(600000));

        assertThat(cartItemRepository.findById(itemA.getCartItemId())).isEmpty();
        assertThat(cartItemRepository.findById(itemC.getCartItemId())).isEmpty();
        assertThat(cartItemRepository.findById(itemB.getCartItemId())).isPresent();
    }
}
