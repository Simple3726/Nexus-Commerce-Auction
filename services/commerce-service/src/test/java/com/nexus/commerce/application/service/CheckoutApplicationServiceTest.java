package com.nexus.commerce.application.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.nexus.commerce.application.dto.CarrierShippingQuote;
import com.nexus.commerce.application.dto.ShippingAddressDto;
import com.nexus.commerce.application.dto.request.ConfirmShippingRequest;
import com.nexus.commerce.application.dto.request.GetShippingOptionsRequest;
import com.nexus.commerce.application.dto.request.InitializeCheckoutRequest;
import com.nexus.commerce.application.dto.response.CheckoutItemResponse;
import com.nexus.commerce.application.dto.response.CheckoutResponse;
import com.nexus.commerce.application.dto.response.ShippingOptionResponse;
import com.nexus.commerce.application.port.out.CartRepositoryPort;
import com.nexus.commerce.application.port.out.CatalogClientPort;
import com.nexus.commerce.application.port.out.CatalogVariantDetails;
import com.nexus.commerce.application.port.out.CheckoutRepositoryPort;
import com.nexus.commerce.application.port.out.FulfillmentClientPort;
import com.nexus.commerce.domain.exception.CommerceErrorCode;
import com.nexus.commerce.domain.model.*;
import com.nexus.commerce.infrastructure.persistence.CouponJpaEntity;
import com.nexus.commerce.infrastructure.persistence.CouponJpaRepository;
import com.nexus.common.exception.BusinessException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.Spy;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.dao.DataIntegrityViolationException;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.Collections;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class CheckoutApplicationServiceTest {

    @Mock
    private CheckoutRepositoryPort checkoutRepositoryPort;

    @Mock
    private CartRepositoryPort cartRepositoryPort;

    @Mock
    private CatalogClientPort catalogClientPort;

    @Mock
    private FulfillmentClientPort fulfillmentClientPort;

    @Mock
    private CouponJpaRepository couponJpaRepository;

    @Spy
    private ObjectMapper objectMapper = new ObjectMapper().findAndRegisterModules();

    @InjectMocks
    private CheckoutApplicationService service;

    private UUID buyerId;
    private UUID cartId;
    private UUID productId1;
    private UUID skuId1;
    private UUID sellerId;

    @BeforeEach
    void setUp() {
        buyerId = UUID.randomUUID();
        cartId = UUID.randomUUID();
        productId1 = UUID.randomUUID();
        skuId1 = UUID.randomUUID();
        sellerId = UUID.randomUUID();
    }

    private Cart createActiveCart(List<CartItem> items) {
        return new Cart(
                cartId,
                buyerId,
                null,
                CartStatus.ACTIVE,
                "VND",
                BigDecimal.ZERO,
                BigDecimal.ZERO,
                BigDecimal.ZERO,
                BigDecimal.ZERO,
                BigDecimal.ZERO,
                null,
                Instant.now(),
                Instant.now(),
                items
        );
    }

    private CartItem createCartItem(UUID productId, UUID skuId, int quantity, BigDecimal unitPrice) {
        return new CartItem(
                UUID.randomUUID(),
                cartId,
                productId,
                skuId,
                sellerId,
                quantity,
                unitPrice,
                unitPrice.multiply(BigDecimal.valueOf(quantity)),
                Instant.now(),
                Instant.now()
        );
    }

    @Test
    @DisplayName("initializeCheckout successfully creates checkout with STARTED status and live catalog prices")
    void initializeCheckout_success() {
        CartItem cartItem = createCartItem(productId1, skuId1, 2, BigDecimal.valueOf(100000));
        Cart cart = createActiveCart(List.of(cartItem));

        when(cartRepositoryPort.findActiveByUserIdWithLock(buyerId)).thenReturn(Optional.of(cart));
        when(checkoutRepositoryPort.findByIdempotencyKey(any())).thenReturn(Optional.empty());
        when(checkoutRepositoryPort.findOpenByCartId(cartId)).thenReturn(Optional.empty());

        CatalogVariantDetails variantDetails = new CatalogVariantDetails(
                productId1,
                skuId1,
                sellerId,
                "SKU-AUDIO-1",
                BigDecimal.valueOf(100000),
                "VND",
                "ACTIVE",
                "ACTIVE",
                "Hi-Fi Headphones",
                "Matte Black"
        );
        when(catalogClientPort.getVariantDetailsById(productId1, skuId1)).thenReturn(Optional.of(variantDetails));
        when(checkoutRepositoryPort.save(any(Checkout.class))).thenAnswer(inv -> inv.getArgument(0));

        InitializeCheckoutRequest request = new InitializeCheckoutRequest(null, "idemp-key-1");
        CheckoutResponse response = service.initializeCheckout(buyerId, request);

        assertThat(response).isNotNull();
        assertThat(response.cartId()).isEqualTo(cartId);
        assertThat(response.userId()).isEqualTo(buyerId);
        assertThat(response.status()).isEqualTo(CheckoutStatus.STARTED);
        assertThat(response.currency()).isEqualTo("VND");
        assertThat(response.subtotal()).isEqualByComparingTo(BigDecimal.valueOf(200000));
        assertThat(response.totalAmount()).isEqualByComparingTo(BigDecimal.valueOf(200000));
        assertThat(response.shippingFee()).isEqualByComparingTo(BigDecimal.ZERO);
        assertThat(response.taxAmount()).isEqualByComparingTo(BigDecimal.ZERO);
        assertThat(response.discountAmount()).isEqualByComparingTo(BigDecimal.ZERO);
        assertThat(response.items()).hasSize(1);

        CheckoutItemResponse itemResp = response.items().get(0);
        assertThat(itemResp.productId()).isEqualTo(productId1);
        assertThat(itemResp.skuId()).isEqualTo(skuId1);
        assertThat(itemResp.quantity()).isEqualTo(2);
        assertThat(itemResp.unitPrice()).isEqualByComparingTo(BigDecimal.valueOf(100000));
        assertThat(itemResp.subtotal()).isEqualByComparingTo(BigDecimal.valueOf(200000));
        assertThat(itemResp.productName()).isEqualTo("Hi-Fi Headphones");
        assertThat(itemResp.variantName()).isEqualTo("Matte Black");

        ArgumentCaptor<Checkout> captor = ArgumentCaptor.forClass(Checkout.class);
        verify(checkoutRepositoryPort).save(captor.capture());
        Checkout saved = captor.getValue();
        assertThat(saved.getExpiresAt()).isAfter(Instant.now());
        assertThat(saved.getStatus()).isEqualTo(CheckoutStatus.STARTED);
    }

    @Test
    @DisplayName("initializeCheckout throws CART_EMPTY when active cart has no items")
    void initializeCheckout_cartEmpty_throwsBusinessException() {
        Cart emptyCart = createActiveCart(Collections.emptyList());
        when(cartRepositoryPort.findActiveByUserIdWithLock(buyerId)).thenReturn(Optional.of(emptyCart));

        assertThatThrownBy(() -> service.initializeCheckout(buyerId, null))
                .isInstanceOf(BusinessException.class)
                .hasFieldOrPropertyWithValue("errorCode", CommerceErrorCode.CART_EMPTY);

        verify(checkoutRepositoryPort, never()).save(any());
    }

    @Test
    @DisplayName("initializeCheckout throws CART_NOT_FOUND when active cart does not exist")
    void initializeCheckout_cartNotFound_throwsBusinessException() {
        when(cartRepositoryPort.findActiveByUserIdWithLock(buyerId)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> service.initializeCheckout(buyerId, null))
                .isInstanceOf(BusinessException.class)
                .hasFieldOrPropertyWithValue("errorCode", CommerceErrorCode.CART_NOT_FOUND);
    }

    @Test
    @DisplayName("initializeCheckout throws CART_NOT_FOUND when cart does not belong to buyer")
    void initializeCheckout_cartDoesNotBelongToBuyer_throwsBusinessException() {
        UUID otherUser = UUID.randomUUID();
        Cart cart = new Cart(
                cartId,
                otherUser,
                null,
                CartStatus.ACTIVE,
                "VND",
                BigDecimal.ZERO,
                BigDecimal.ZERO,
                BigDecimal.ZERO,
                BigDecimal.ZERO,
                BigDecimal.ZERO,
                null,
                Instant.now(),
                Instant.now(),
                List.of(createCartItem(productId1, skuId1, 1, BigDecimal.valueOf(10000)))
        );

        when(cartRepositoryPort.findByIdWithLock(cartId)).thenReturn(Optional.of(cart));

        InitializeCheckoutRequest request = new InitializeCheckoutRequest(cartId, null);
        assertThatThrownBy(() -> service.initializeCheckout(buyerId, request))
                .isInstanceOf(BusinessException.class)
                .hasFieldOrPropertyWithValue("errorCode", CommerceErrorCode.CART_NOT_FOUND);
    }

    @Test
    @DisplayName("initializeCheckout throws CART_NOT_FOUND when cart is not in ACTIVE status")
    void initializeCheckout_cartNotActive_throwsBusinessException() {
        Cart cart = new Cart(
                cartId,
                buyerId,
                null,
                CartStatus.CONVERTED,
                "VND",
                BigDecimal.ZERO,
                BigDecimal.ZERO,
                BigDecimal.ZERO,
                BigDecimal.ZERO,
                BigDecimal.ZERO,
                null,
                Instant.now(),
                Instant.now(),
                List.of(createCartItem(productId1, skuId1, 1, BigDecimal.valueOf(10000)))
        );

        when(cartRepositoryPort.findByIdWithLock(cartId)).thenReturn(Optional.of(cart));

        InitializeCheckoutRequest request = new InitializeCheckoutRequest(cartId, null);
        assertThatThrownBy(() -> service.initializeCheckout(buyerId, request))
                .isInstanceOf(BusinessException.class)
                .hasFieldOrPropertyWithValue("errorCode", CommerceErrorCode.CART_NOT_FOUND);
    }

    @Test
    @DisplayName("initializeCheckout throws VARIANT_NOT_FOUND when variant is not found in catalog")
    void initializeCheckout_variantNotFound_throwsBusinessException() {
        CartItem cartItem = createCartItem(productId1, skuId1, 1, BigDecimal.valueOf(100000));
        Cart cart = createActiveCart(List.of(cartItem));

        when(cartRepositoryPort.findActiveByUserIdWithLock(buyerId)).thenReturn(Optional.of(cart));
        when(catalogClientPort.getVariantDetailsById(productId1, skuId1)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> service.initializeCheckout(buyerId, null))
                .isInstanceOf(BusinessException.class)
                .hasFieldOrPropertyWithValue("errorCode", CommerceErrorCode.VARIANT_NOT_FOUND);
    }

    @Test
    @DisplayName("initializeCheckout throws PRODUCT_NOT_AVAILABLE when product status is not ACTIVE")
    void initializeCheckout_productNotActive_throwsBusinessException() {
        CartItem cartItem = createCartItem(productId1, skuId1, 1, BigDecimal.valueOf(100000));
        Cart cart = createActiveCart(List.of(cartItem));

        when(cartRepositoryPort.findActiveByUserIdWithLock(buyerId)).thenReturn(Optional.of(cart));
        CatalogVariantDetails variantDetails = new CatalogVariantDetails(
                productId1, skuId1, sellerId, "SKU-1", BigDecimal.valueOf(100000), "VND", "DRAFT", "ACTIVE"
        );
        when(catalogClientPort.getVariantDetailsById(productId1, skuId1)).thenReturn(Optional.of(variantDetails));

        assertThatThrownBy(() -> service.initializeCheckout(buyerId, null))
                .isInstanceOf(BusinessException.class)
                .hasFieldOrPropertyWithValue("errorCode", CommerceErrorCode.PRODUCT_NOT_AVAILABLE);
    }

    @Test
    @DisplayName("initializeCheckout throws VARIANT_NOT_FOUND when variant status is not ACTIVE")
    void initializeCheckout_variantNotActive_throwsBusinessException() {
        CartItem cartItem = createCartItem(productId1, skuId1, 1, BigDecimal.valueOf(100000));
        Cart cart = createActiveCart(List.of(cartItem));

        when(cartRepositoryPort.findActiveByUserIdWithLock(buyerId)).thenReturn(Optional.of(cart));
        CatalogVariantDetails variantDetails = new CatalogVariantDetails(
                productId1, skuId1, sellerId, "SKU-1", BigDecimal.valueOf(100000), "VND", "ACTIVE", "INACTIVE"
        );
        when(catalogClientPort.getVariantDetailsById(productId1, skuId1)).thenReturn(Optional.of(variantDetails));

        assertThatThrownBy(() -> service.initializeCheckout(buyerId, null))
                .isInstanceOf(BusinessException.class)
                .hasFieldOrPropertyWithValue("errorCode", CommerceErrorCode.VARIANT_NOT_FOUND);
    }

    @Test
    @DisplayName("initializeCheckout snapshots latest live Catalog price when price has changed")
    void initializeCheckout_catalogPriceChanged_snapshotsLatestCatalogPrice() {
        // Cart item stored price: 100,000 VND
        CartItem cartItem = createCartItem(productId1, skuId1, 3, BigDecimal.valueOf(100000));
        Cart cart = createActiveCart(List.of(cartItem));

        when(cartRepositoryPort.findActiveByUserIdWithLock(buyerId)).thenReturn(Optional.of(cart));
        when(checkoutRepositoryPort.findByIdempotencyKey(any())).thenReturn(Optional.empty());
        when(checkoutRepositoryPort.findOpenByCartId(cartId)).thenReturn(Optional.empty());

        // Live price changed in Catalog to 150,000 VND
        CatalogVariantDetails variantDetails = new CatalogVariantDetails(
                productId1,
                skuId1,
                sellerId,
                "SKU-UPDATED",
                BigDecimal.valueOf(150000),
                "VND",
                "ACTIVE",
                "ACTIVE",
                "Updated Product Name",
                "Updated Variant"
        );
        when(catalogClientPort.getVariantDetailsById(productId1, skuId1)).thenReturn(Optional.of(variantDetails));
        when(checkoutRepositoryPort.save(any(Checkout.class))).thenAnswer(inv -> inv.getArgument(0));

        CheckoutResponse response = service.initializeCheckout(buyerId, null);

        // Snapshot uses 150,000, not 100,000
        assertThat(response.items().get(0).unitPrice()).isEqualByComparingTo(BigDecimal.valueOf(150000));
        assertThat(response.items().get(0).subtotal()).isEqualByComparingTo(BigDecimal.valueOf(450000));
        assertThat(response.subtotal()).isEqualByComparingTo(BigDecimal.valueOf(450000));
        assertThat(response.totalAmount()).isEqualByComparingTo(BigDecimal.valueOf(450000));
    }

    @Test
    @DisplayName("initializeCheckout returns existing open checkout session when one is already active and valid")
    void initializeCheckout_openCheckoutAlreadyExists_returnsExistingSession() {
        CartItem cartItem = createCartItem(productId1, skuId1, 1, BigDecimal.valueOf(100000));
        Cart cart = createActiveCart(List.of(cartItem));

        Checkout existingOpen = Checkout.createNew(
                cartId, buyerId, "existing-idemp", Instant.now().plus(10, ChronoUnit.MINUTES)
        );
        existingOpen.addItem(CheckoutItem.create(
                existingOpen.getCheckoutId(), productId1, skuId1, sellerId, "P1", "SKU1", "V1", 1, BigDecimal.valueOf(100000)
        ));

        when(cartRepositoryPort.findActiveByUserIdWithLock(buyerId)).thenReturn(Optional.of(cart));
        when(checkoutRepositoryPort.findByIdempotencyKey(any())).thenReturn(Optional.empty());
        when(checkoutRepositoryPort.findOpenByCartId(cartId)).thenReturn(Optional.of(existingOpen));

        CheckoutResponse response = service.initializeCheckout(buyerId, null);

        assertThat(response.checkoutId()).isEqualTo(existingOpen.getCheckoutId());
        assertThat(response.status()).isEqualTo(CheckoutStatus.STARTED);
        verify(checkoutRepositoryPort, never()).save(any());
    }

    @Test
    @DisplayName("initializeCheckout marks existing checkout as EXPIRED when cart item SKU changes even if item count is the same")
    void initializeCheckout_cartItemsChangedDifferentSku_marksExpiredAndCreatesNewSession() {
        UUID differentSkuId = UUID.randomUUID();
        CartItem cartItem = createCartItem(productId1, differentSkuId, 1, BigDecimal.valueOf(100000));
        Cart cart = createActiveCart(List.of(cartItem));

        Checkout existingOpen = Checkout.createNew(
                cartId, buyerId, "existing-idemp", Instant.now().plus(10, ChronoUnit.MINUTES)
        );
        existingOpen.addItem(CheckoutItem.create(
                existingOpen.getCheckoutId(), productId1, skuId1, sellerId, "P1", "SKU1", "V1", 1, BigDecimal.valueOf(100000)
        ));

        when(cartRepositoryPort.findActiveByUserIdWithLock(buyerId)).thenReturn(Optional.of(cart));
        when(checkoutRepositoryPort.findByIdempotencyKey(any())).thenReturn(Optional.empty());
        when(checkoutRepositoryPort.findOpenByCartId(cartId)).thenReturn(Optional.of(existingOpen));

        CatalogVariantDetails variantDetails = new CatalogVariantDetails(
                productId1, differentSkuId, sellerId, "SKU-2", BigDecimal.valueOf(100000), "VND", "ACTIVE", "ACTIVE"
        );
        when(catalogClientPort.getVariantDetailsById(productId1, differentSkuId)).thenReturn(Optional.of(variantDetails));
        when(checkoutRepositoryPort.save(any(Checkout.class))).thenAnswer(inv -> inv.getArgument(0));
        when(checkoutRepositoryPort.saveAndFlush(any(Checkout.class))).thenAnswer(inv -> inv.getArgument(0));

        CheckoutResponse response = service.initializeCheckout(buyerId, null);

        assertThat(existingOpen.getStatus()).isEqualTo(CheckoutStatus.EXPIRED);
        verify(checkoutRepositoryPort).saveAndFlush(existingOpen);
        assertThat(response.checkoutId()).isNotEqualTo(existingOpen.getCheckoutId());
        assertThat(response.status()).isEqualTo(CheckoutStatus.STARTED);
    }

    @Test
    @DisplayName("initializeCheckout marks expired checkout as EXPIRED and creates a new session")
    void initializeCheckout_openCheckoutExpired_marksExpiredAndCreatesNewSession() {
        CartItem cartItem = createCartItem(productId1, skuId1, 1, BigDecimal.valueOf(100000));
        Cart cart = createActiveCart(List.of(cartItem));

        // Expired open checkout (expiresAt in the past)
        Checkout expiredCheckout = Checkout.createNew(
                cartId, buyerId, "expired-idemp", Instant.now().minus(5, ChronoUnit.MINUTES)
        );

        when(cartRepositoryPort.findActiveByUserIdWithLock(buyerId)).thenReturn(Optional.of(cart));
        when(checkoutRepositoryPort.findByIdempotencyKey(any())).thenReturn(Optional.empty());
        when(checkoutRepositoryPort.findOpenByCartId(cartId)).thenReturn(Optional.of(expiredCheckout));

        CatalogVariantDetails variantDetails = new CatalogVariantDetails(
                productId1, skuId1, sellerId, "SKU-1", BigDecimal.valueOf(100000), "VND", "ACTIVE", "ACTIVE"
        );
        when(catalogClientPort.getVariantDetailsById(productId1, skuId1)).thenReturn(Optional.of(variantDetails));
        when(checkoutRepositoryPort.save(any(Checkout.class))).thenAnswer(inv -> inv.getArgument(0));
        when(checkoutRepositoryPort.saveAndFlush(any(Checkout.class))).thenAnswer(inv -> inv.getArgument(0));

        CheckoutResponse response = service.initializeCheckout(buyerId, null);

        // Verify expired checkout was marked EXPIRED and saved
        assertThat(expiredCheckout.getStatus()).isEqualTo(CheckoutStatus.EXPIRED);
        verify(checkoutRepositoryPort).saveAndFlush(expiredCheckout);

        // Verify a new session was created and returned
        assertThat(response.checkoutId()).isNotEqualTo(expiredCheckout.getCheckoutId());
        assertThat(response.status()).isEqualTo(CheckoutStatus.STARTED);
    }

    @Test
    @DisplayName("initializeCheckout returns existing checkout when idempotency key matches for same buyer")
    void initializeCheckout_idempotencyKeyExists_returnsExistingCheckout() {
        CartItem cartItem = createCartItem(productId1, skuId1, 1, BigDecimal.valueOf(100000));
        Cart cart = createActiveCart(List.of(cartItem));

        Checkout existing = Checkout.createNew(
                cartId, buyerId, "repeat-idemp", Instant.now().plus(10, ChronoUnit.MINUTES)
        );

        when(cartRepositoryPort.findActiveByUserIdWithLock(buyerId)).thenReturn(Optional.of(cart));
        when(checkoutRepositoryPort.findByIdempotencyKey("repeat-idemp")).thenReturn(Optional.of(existing));

        InitializeCheckoutRequest request = new InitializeCheckoutRequest(null, "repeat-idemp");
        CheckoutResponse response = service.initializeCheckout(buyerId, request);

        assertThat(response.checkoutId()).isEqualTo(existing.getCheckoutId());
        verify(checkoutRepositoryPort, never()).save(any());
    }

    @Test
    @DisplayName("initializeCheckout throws ORDER_IDEMPOTENCY_CONFLICT when idempotency key belongs to another user")
    void initializeCheckout_idempotencyKeyConflict_throwsBusinessException() {
        CartItem cartItem = createCartItem(productId1, skuId1, 1, BigDecimal.valueOf(100000));
        Cart cart = createActiveCart(List.of(cartItem));

        UUID otherUser = UUID.randomUUID();
        Checkout otherUserCheckout = Checkout.createNew(
                cartId, otherUser, "shared-idemp", Instant.now().plus(10, ChronoUnit.MINUTES)
        );

        when(cartRepositoryPort.findActiveByUserIdWithLock(buyerId)).thenReturn(Optional.of(cart));
        when(checkoutRepositoryPort.findByIdempotencyKey("shared-idemp")).thenReturn(Optional.of(otherUserCheckout));

        InitializeCheckoutRequest request = new InitializeCheckoutRequest(null, "shared-idemp");
        assertThatThrownBy(() -> service.initializeCheckout(buyerId, request))
                .isInstanceOf(BusinessException.class)
                .hasFieldOrPropertyWithValue("errorCode", CommerceErrorCode.ORDER_IDEMPOTENCY_CONFLICT);
    }

    @Test
    @DisplayName("initializeCheckout throws CATALOG_SERVICE_UNAVAILABLE when variant price is null or negative")
    void initializeCheckout_catalogPriceUnavailable_throwsBusinessException() {
        CartItem cartItem = createCartItem(productId1, skuId1, 1, BigDecimal.valueOf(100000));
        Cart cart = createActiveCart(List.of(cartItem));

        when(cartRepositoryPort.findActiveByUserIdWithLock(buyerId)).thenReturn(Optional.of(cart));
        CatalogVariantDetails variantDetails = new CatalogVariantDetails(
                productId1, skuId1, sellerId, "SKU-1", null, "VND", "ACTIVE", "ACTIVE"
        );
        when(catalogClientPort.getVariantDetailsById(productId1, skuId1)).thenReturn(Optional.of(variantDetails));

        assertThatThrownBy(() -> service.initializeCheckout(buyerId, null))
                .isInstanceOf(BusinessException.class)
                .hasFieldOrPropertyWithValue("errorCode", CommerceErrorCode.CATALOG_SERVICE_UNAVAILABLE);
    }

    @Test
    @DisplayName("initializeCheckout throws FORBIDDEN_BUYER_ONLY when buyerId is null")
    void initializeCheckout_nullBuyerId_throwsBusinessException() {
        assertThatThrownBy(() -> service.initializeCheckout(null, null))
                .isInstanceOf(BusinessException.class)
                .hasFieldOrPropertyWithValue("errorCode", CommerceErrorCode.FORBIDDEN_BUYER_ONLY);
    }

    @Test
    @DisplayName("initializeCheckout handles idempotency unique constraint violation and throws ORDER_IDEMPOTENCY_CONFLICT")
    void initializeCheckout_idempotencyUniqueConstraintViolation_throwsBusinessException() {
        CartItem cartItem = createCartItem(productId1, skuId1, 1, BigDecimal.valueOf(100000));
        Cart cart = createActiveCart(List.of(cartItem));

        when(cartRepositoryPort.findActiveByUserIdWithLock(buyerId)).thenReturn(Optional.of(cart));
        when(checkoutRepositoryPort.findByIdempotencyKey(any())).thenReturn(Optional.empty());
        when(checkoutRepositoryPort.findOpenByCartId(cartId)).thenReturn(Optional.empty());

        CatalogVariantDetails variantDetails = new CatalogVariantDetails(
                productId1, skuId1, sellerId, "SKU-1", BigDecimal.valueOf(100000), "VND", "ACTIVE", "ACTIVE"
        );
        when(catalogClientPort.getVariantDetailsById(productId1, skuId1)).thenReturn(Optional.of(variantDetails));
        when(checkoutRepositoryPort.save(any(Checkout.class)))
                .thenThrow(new DataIntegrityViolationException("duplicate key value violates unique constraint \"uq_checkout_idempotency\""));

        assertThatThrownBy(() -> service.initializeCheckout(buyerId, null))
                .isInstanceOf(BusinessException.class)
                .hasFieldOrPropertyWithValue("errorCode", CommerceErrorCode.ORDER_IDEMPOTENCY_CONFLICT);
    }

    @Test
    @DisplayName("initializeCheckout handles open checkout unique constraint violation and throws ORDER_IDEMPOTENCY_CONFLICT")
    void initializeCheckout_openCheckoutUniqueConstraintViolation_throwsBusinessException() {
        CartItem cartItem = createCartItem(productId1, skuId1, 1, BigDecimal.valueOf(100000));
        Cart cart = createActiveCart(List.of(cartItem));

        when(cartRepositoryPort.findActiveByUserIdWithLock(buyerId)).thenReturn(Optional.of(cart));
        when(checkoutRepositoryPort.findByIdempotencyKey(any())).thenReturn(Optional.empty());
        when(checkoutRepositoryPort.findOpenByCartId(cartId)).thenReturn(Optional.empty());

        CatalogVariantDetails variantDetails = new CatalogVariantDetails(
                productId1, skuId1, sellerId, "SKU-1", BigDecimal.valueOf(100000), "VND", "ACTIVE", "ACTIVE"
        );
        when(catalogClientPort.getVariantDetailsById(productId1, skuId1)).thenReturn(Optional.of(variantDetails));
        when(checkoutRepositoryPort.save(any(Checkout.class)))
                .thenThrow(new DataIntegrityViolationException("duplicate key value violates unique constraint \"ux_checkout_one_open_per_cart\""));

        assertThatThrownBy(() -> service.initializeCheckout(buyerId, null))
                .isInstanceOf(BusinessException.class)
                .hasFieldOrPropertyWithValue("errorCode", CommerceErrorCode.ORDER_IDEMPOTENCY_CONFLICT);
    }

    // ==========================================
    // Phase 4B.3: Shipping Options & Confirmation Tests
    // ==========================================

    private Checkout createCheckoutWithItem(CheckoutStatus status, Instant expiresAt) {
        Checkout checkout = Checkout.createNew(cartId, buyerId, "idemp-ship-1", expiresAt);
        checkout.setStatus(status);
        CheckoutItem item = CheckoutItem.create(
                checkout.getCheckoutId(), productId1, skuId1, sellerId, "Headphones", "SKU-1", "Black", 1, BigDecimal.valueOf(100000)
        );
        checkout.addItem(item);
        return checkout;
    }

    private ShippingAddressDto createShippingAddressDto() {
        return ShippingAddressDto.builder()
                .fullName("Nguyễn Văn A")
                .phone("0901234567")
                .street("123 Lê Lợi")
                .ward("Bến Nghé")
                .district("Quận 1")
                .city("Hồ Chí Minh")
                .country("Vietnam")
                .build();
    }

    @Test
    @DisplayName("getShippingOptions obeys TD-06: marks GHN as default even when another carrier has lower fee")
    void getShippingOptions_success() {
        Checkout checkout = createCheckoutWithItem(CheckoutStatus.STARTED, Instant.now().plus(15, ChronoUnit.MINUTES));
        UUID checkoutId = checkout.getCheckoutId();
        ShippingAddressDto addressDto = createShippingAddressDto();
        GetShippingOptionsRequest request = new GetShippingOptionsRequest(addressDto);

        // GHN Standard has cost 25,000
        CarrierShippingQuote ghnQuote = CarrierShippingQuote.builder()
                .quoteId("QUOTE-STANDARD-1")
                .carrierCode("GHN")
                .carrierName("Giao Hàng Nhanh")
                .serviceTypeCode("STANDARD")
                .serviceTypeName("Standard Delivery")
                .carrierCost(BigDecimal.valueOf(25000))
                .estimatedDeliveryDays(3)
                .estimatedDeliveryAt(Instant.now().plus(3, ChronoUnit.DAYS))
                .build();

        // GHN Express option
        CarrierShippingQuote ghnExpressQuote = CarrierShippingQuote.builder()
                .quoteId("QUOTE-EXPRESS-1")
                .carrierCode("GHN_EXPRESS")
                .carrierName("Giao Hàng Nhanh Express")
                .serviceTypeCode("EXPRESS")
                .serviceTypeName("Express Delivery")
                .carrierCost(BigDecimal.valueOf(18000))
                .estimatedDeliveryDays(2)
                .estimatedDeliveryAt(Instant.now().plus(2, ChronoUnit.DAYS))
                .build();

        when(checkoutRepositoryPort.findByIdWithLock(checkoutId)).thenReturn(Optional.of(checkout));
        when(fulfillmentClientPort.getShippingQuotes(eq("WH_001"), any(), any()))
                .thenReturn(List.of(ghnExpressQuote, ghnQuote));
        when(checkoutRepositoryPort.save(any(Checkout.class))).thenAnswer(inv -> inv.getArgument(0));

        List<ShippingOptionResponse> options = service.getShippingOptions(buyerId, checkoutId, request);

        assertThat(options).hasSize(2);
        ShippingOptionResponse defaultOption = options.stream().filter(ShippingOptionResponse::isDefault).findFirst().orElse(null);
        assertThat(defaultOption).isNotNull();
        // TD-06: GHN is default
        assertThat(defaultOption.quoteId()).isEqualTo("QUOTE-STANDARD-1");
        assertThat(defaultOption.carrierCode()).isEqualTo("GHN");
        assertThat(defaultOption.customerShippingFee()).isEqualByComparingTo(BigDecimal.valueOf(25000));

        ArgumentCaptor<Checkout> checkoutCaptor = ArgumentCaptor.forClass(Checkout.class);
        verify(checkoutRepositoryPort).save(checkoutCaptor.capture());
        Checkout savedCheckout = checkoutCaptor.getValue();
        assertThat(savedCheckout.getAvailableShippingQuotes()).isNotNull();
        assertThat(savedCheckout.getAvailableShippingQuotes()).contains("QUOTE-STANDARD-1");
        assertThat(savedCheckout.getAvailableShippingQuotes()).contains("QUOTE-EXPRESS-1");
    }

    @Test
    @DisplayName("getShippingOptions falls back to first carrier option when GHN is not available")
    void getShippingOptions_noGhnOption_fallsBackToFirstOption() {
        Checkout checkout = createCheckoutWithItem(CheckoutStatus.STARTED, Instant.now().plus(15, ChronoUnit.MINUTES));
        UUID checkoutId = checkout.getCheckoutId();
        ShippingAddressDto addressDto = createShippingAddressDto();
        GetShippingOptionsRequest request = new GetShippingOptionsRequest(addressDto);

        CarrierShippingQuote singleQuote = CarrierShippingQuote.builder()
                .quoteId("QUOTE-GHN-HEAVY-1")
                .carrierCode("GHN_HEAVY")
                .carrierName("Giao Hàng Nhanh Hàng Nặng")
                .serviceTypeCode("HEAVY")
                .serviceTypeName("Heavy Delivery")
                .carrierCost(BigDecimal.valueOf(22000))
                .estimatedDeliveryDays(2)
                .estimatedDeliveryAt(Instant.now().plus(2, ChronoUnit.DAYS))
                .build();

        when(checkoutRepositoryPort.findByIdWithLock(checkoutId)).thenReturn(Optional.of(checkout));
        when(fulfillmentClientPort.getShippingQuotes(eq("WH_001"), any(), any()))
                .thenReturn(List.of(singleQuote));
        when(checkoutRepositoryPort.save(any(Checkout.class))).thenAnswer(inv -> inv.getArgument(0));

        List<ShippingOptionResponse> options = service.getShippingOptions(buyerId, checkoutId, request);

        assertThat(options).hasSize(1);
        assertThat(options.get(0).isDefault()).isTrue();
        assertThat(options.get(0).carrierCode()).isEqualTo("GHN_HEAVY");
    }

    @Test
    @DisplayName("getShippingOptions returns an invalid GHN address error instead of fabricating a fallback quote")
    void getShippingOptions_invalidAddress_isNotReplacedByFallbackQuote() {
        Checkout checkout = createCheckoutWithItem(CheckoutStatus.STARTED, Instant.now().plus(15, ChronoUnit.MINUTES));
        UUID checkoutId = checkout.getCheckoutId();
        GetShippingOptionsRequest request = new GetShippingOptionsRequest(createShippingAddressDto());

        when(checkoutRepositoryPort.findByIdWithLock(checkoutId)).thenReturn(Optional.of(checkout));
        when(fulfillmentClientPort.getShippingQuotes(eq("WH_001"), any(), any()))
                .thenThrow(new BusinessException(CommerceErrorCode.COM_INVALID_REQUEST,
                        "Phường/Xã không thuộc Tỉnh/Thành phố đã chọn"));

        assertThatThrownBy(() -> service.getShippingOptions(buyerId, checkoutId, request))
                .isInstanceOf(BusinessException.class)
                .hasFieldOrPropertyWithValue("errorCode", CommerceErrorCode.COM_INVALID_REQUEST);
        verify(checkoutRepositoryPort, never()).save(any(Checkout.class));
    }

    @Test
    @DisplayName("getShippingOptions throws FULFILLMENT_SERVICE_UNAVAILABLE when fulfillment returns empty without fabricating fake fallback quote")
    void getShippingOptions_carrierReturnsEmpty_throwsFulfillmentServiceUnavailable() {
        Checkout checkout = createCheckoutWithItem(CheckoutStatus.STARTED, Instant.now().plus(15, ChronoUnit.MINUTES));
        UUID checkoutId = checkout.getCheckoutId();
        GetShippingOptionsRequest request = new GetShippingOptionsRequest(createShippingAddressDto());

        when(checkoutRepositoryPort.findByIdWithLock(checkoutId)).thenReturn(Optional.of(checkout));
        when(fulfillmentClientPort.getShippingQuotes(eq("WH_001"), any(), any()))
                .thenReturn(List.of());

        assertThatThrownBy(() -> service.getShippingOptions(buyerId, checkoutId, request))
                .isInstanceOf(BusinessException.class)
                .hasFieldOrPropertyWithValue("errorCode", CommerceErrorCode.FULFILLMENT_SERVICE_UNAVAILABLE);
        verify(checkoutRepositoryPort, never()).save(any(Checkout.class));
    }

    @Test
    @DisplayName("getShippingOptions throws CHECKOUT_EXPIRED when checkout session has expired")
    void getShippingOptions_checkoutExpired_throwsCheckoutExpired() {
        Checkout checkout = createCheckoutWithItem(CheckoutStatus.STARTED, Instant.now().minus(5, ChronoUnit.MINUTES));
        UUID checkoutId = checkout.getCheckoutId();
        GetShippingOptionsRequest request = new GetShippingOptionsRequest(createShippingAddressDto());

        when(checkoutRepositoryPort.findByIdWithLock(checkoutId)).thenReturn(Optional.of(checkout));

        assertThatThrownBy(() -> service.getShippingOptions(buyerId, checkoutId, request))
                .isInstanceOf(BusinessException.class)
                .hasFieldOrPropertyWithValue("errorCode", CommerceErrorCode.CHECKOUT_EXPIRED);

        verify(checkoutRepositoryPort).save(checkout);
        assertThat(checkout.getStatus()).isEqualTo(CheckoutStatus.EXPIRED);
    }

    @Test
    @DisplayName("getShippingOptions throws CHECKOUT_NOT_FOUND when buyer does not own checkout")
    void getShippingOptions_notOwner_throwsCheckoutNotFound() {
        Checkout checkout = createCheckoutWithItem(CheckoutStatus.STARTED, Instant.now().plus(15, ChronoUnit.MINUTES));
        UUID checkoutId = checkout.getCheckoutId();
        UUID otherBuyer = UUID.randomUUID();
        GetShippingOptionsRequest request = new GetShippingOptionsRequest(createShippingAddressDto());

        when(checkoutRepositoryPort.findByIdWithLock(checkoutId)).thenReturn(Optional.of(checkout));

        assertThatThrownBy(() -> service.getShippingOptions(otherBuyer, checkoutId, request))
                .isInstanceOf(BusinessException.class)
                .hasFieldOrPropertyWithValue("errorCode", CommerceErrorCode.CHECKOUT_NOT_FOUND);
    }

    @Test
    @DisplayName("confirmShipping successfully matches quote, recalculates totals, transitions to CONFIRMED")
    void confirmShipping_success() {
        Checkout checkout = createCheckoutWithItem(CheckoutStatus.STARTED, Instant.now().plus(15, ChronoUnit.MINUTES));
        UUID checkoutId = checkout.getCheckoutId();
        ShippingAddressDto addressDto = createShippingAddressDto();

        // First simulate getShippingOptions to populate availableShippingQuotes
        GetShippingOptionsRequest optionsRequest = new GetShippingOptionsRequest(addressDto);
        CarrierShippingQuote standardQuote = CarrierShippingQuote.builder()
                .quoteId("QUOTE-GHN-001")
                .carrierCode("GHN")
                .carrierName("Giao Hàng Nhanh")
                .serviceTypeCode("STANDARD")
                .serviceTypeName("Standard Delivery")
                .carrierCost(BigDecimal.valueOf(25000))
                .estimatedDeliveryDays(3)
                .estimatedDeliveryAt(Instant.now().plus(3, ChronoUnit.DAYS))
                .build();

        when(checkoutRepositoryPort.findByIdWithLock(checkoutId)).thenReturn(Optional.of(checkout));
        when(fulfillmentClientPort.getShippingQuotes(eq("WH_001"), any(), any())).thenReturn(List.of(standardQuote));
        when(checkoutRepositoryPort.save(any(Checkout.class))).thenAnswer(inv -> inv.getArgument(0));

        service.getShippingOptions(buyerId, checkoutId, optionsRequest);

        // Now confirm shipping
        ConfirmShippingRequest confirmRequest = new ConfirmShippingRequest(
                "QUOTE-GHN-001", "GHN", "STANDARD", addressDto
        );

        CheckoutResponse response = service.confirmShipping(buyerId, checkoutId, confirmRequest);

        assertThat(response).isNotNull();
        assertThat(response.status()).isEqualTo(CheckoutStatus.CONFIRMED);
        assertThat(response.shippingFee()).isEqualByComparingTo(BigDecimal.valueOf(25000));
        // subtotal 100000 + shippingFee 25000 = 125000
        assertThat(response.totalAmount()).isEqualByComparingTo(BigDecimal.valueOf(125000));
        assertThat(response.carrierCode()).isEqualTo("GHN");
        assertThat(response.carrierServiceCode()).isEqualTo("STANDARD");
    }

    @Test
    @DisplayName("confirmShipping throws SHIPPING_ADDRESS_CHANGED when address does not match quote snapshot")
    void confirmShipping_addressChanged_throwsShippingAddressChanged() {
        Checkout checkout = createCheckoutWithItem(CheckoutStatus.STARTED, Instant.now().plus(15, ChronoUnit.MINUTES));
        UUID checkoutId = checkout.getCheckoutId();
        ShippingAddressDto addressDto = createShippingAddressDto();

        GetShippingOptionsRequest optionsRequest = new GetShippingOptionsRequest(addressDto);
        CarrierShippingQuote standardQuote = CarrierShippingQuote.builder()
                .quoteId("QUOTE-GHN-001")
                .carrierCode("GHN")
                .carrierName("Giao Hàng Nhanh")
                .serviceTypeCode("STANDARD")
                .serviceTypeName("Standard Delivery")
                .carrierCost(BigDecimal.valueOf(25000))
                .estimatedDeliveryDays(3)
                .estimatedDeliveryAt(Instant.now().plus(3, ChronoUnit.DAYS))
                .build();

        when(checkoutRepositoryPort.findByIdWithLock(checkoutId)).thenReturn(Optional.of(checkout));
        when(fulfillmentClientPort.getShippingQuotes(eq("WH_001"), any(), any())).thenReturn(List.of(standardQuote));
        when(checkoutRepositoryPort.save(any(Checkout.class))).thenAnswer(inv -> inv.getArgument(0));

        service.getShippingOptions(buyerId, checkoutId, optionsRequest);

        // Client changes address without refreshing quotes
        ShippingAddressDto alteredAddress = ShippingAddressDto.builder()
                .fullName("Nguyễn Văn A")
                .phone("0901234567")
                .street("999 Cách Mạng Tháng 8") // Changed street
                .district("Quận 3")
                .city("Hồ Chí Minh")
                .build();

        ConfirmShippingRequest confirmRequest = new ConfirmShippingRequest(
                "QUOTE-GHN-001", "GHN", "STANDARD", alteredAddress
        );

        assertThatThrownBy(() -> service.confirmShipping(buyerId, checkoutId, confirmRequest))
                .isInstanceOf(BusinessException.class)
                .hasFieldOrPropertyWithValue("errorCode", CommerceErrorCode.SHIPPING_ADDRESS_CHANGED);
    }

    @Test
    @DisplayName("confirmShipping throws SHIPPING_QUOTE_EXPIRED when quoteId does not exist in snapshot")
    void confirmShipping_invalidQuoteId_throwsShippingQuoteExpired() {
        Checkout checkout = createCheckoutWithItem(CheckoutStatus.STARTED, Instant.now().plus(15, ChronoUnit.MINUTES));
        UUID checkoutId = checkout.getCheckoutId();
        ShippingAddressDto addressDto = createShippingAddressDto();

        GetShippingOptionsRequest optionsRequest = new GetShippingOptionsRequest(addressDto);
        CarrierShippingQuote standardQuote = CarrierShippingQuote.builder()
                .quoteId("QUOTE-GHN-001")
                .carrierCode("GHN")
                .carrierName("Giao Hàng Nhanh")
                .serviceTypeCode("STANDARD")
                .serviceTypeName("Standard Delivery")
                .carrierCost(BigDecimal.valueOf(25000))
                .estimatedDeliveryDays(3)
                .estimatedDeliveryAt(Instant.now().plus(3, ChronoUnit.DAYS))
                .build();

        when(checkoutRepositoryPort.findByIdWithLock(checkoutId)).thenReturn(Optional.of(checkout));
        when(fulfillmentClientPort.getShippingQuotes(eq("WH_001"), any(), any())).thenReturn(List.of(standardQuote));
        when(checkoutRepositoryPort.save(any(Checkout.class))).thenAnswer(inv -> inv.getArgument(0));

        service.getShippingOptions(buyerId, checkoutId, optionsRequest);

        ConfirmShippingRequest confirmRequest = new ConfirmShippingRequest(
                "QUOTE-NONEXISTENT", "GHN", "STANDARD", addressDto
        );

        assertThatThrownBy(() -> service.confirmShipping(buyerId, checkoutId, confirmRequest))
                .isInstanceOf(BusinessException.class)
                .hasFieldOrPropertyWithValue("errorCode", CommerceErrorCode.SHIPPING_QUOTE_EXPIRED);
    }

    @Test
    @DisplayName("confirmShipping applies SHIPPING coupon up to shippingFee and recalculates totals")
    void confirmShipping_withShippingCoupon_appliesDiscount() {
        Checkout checkout = createCheckoutWithItem(CheckoutStatus.STARTED, Instant.now().plus(15, ChronoUnit.MINUTES));
        UUID checkoutId = checkout.getCheckoutId();
        ShippingAddressDto addressDto = createShippingAddressDto();

        GetShippingOptionsRequest optionsRequest = new GetShippingOptionsRequest(addressDto);
        CarrierShippingQuote standardQuote = CarrierShippingQuote.builder()
                .quoteId("QUOTE-GHN-001")
                .carrierCode("GHN")
                .carrierName("Giao Hàng Nhanh")
                .serviceTypeCode("STANDARD")
                .serviceTypeName("Standard Delivery")
                .carrierCost(BigDecimal.valueOf(25000))
                .estimatedDeliveryDays(3)
                .estimatedDeliveryAt(Instant.now().plus(3, ChronoUnit.DAYS))
                .build();

        when(checkoutRepositoryPort.findByIdWithLock(checkoutId)).thenReturn(Optional.of(checkout));
        when(fulfillmentClientPort.getShippingQuotes(eq("WH_001"), any(), any())).thenReturn(List.of(standardQuote));
        when(checkoutRepositoryPort.save(any(Checkout.class))).thenAnswer(inv -> inv.getArgument(0));

        service.getShippingOptions(buyerId, checkoutId, optionsRequest);

        CouponJpaEntity coupon = CouponJpaEntity.builder()
                .couponId(UUID.randomUUID())
                .code("FREESHIP20K")
                .name("Free 20k Shipping")
                .discountType("SHIPPING")
                .discountValue(BigDecimal.valueOf(20000))
                .minSpend(BigDecimal.valueOf(50000))
                .status("ACTIVE")
                .build();

        when(couponJpaRepository.findByCodeIgnoreCase("FREESHIP20K")).thenReturn(Optional.of(coupon));

        ConfirmShippingRequest confirmRequest = new ConfirmShippingRequest(
                "QUOTE-GHN-001", "GHN", "STANDARD", addressDto, "FREESHIP20K"
        );

        CheckoutResponse response = service.confirmShipping(buyerId, checkoutId, confirmRequest);

        assertThat(response).isNotNull();
        assertThat(response.status()).isEqualTo(CheckoutStatus.CONFIRMED);
        assertThat(response.shippingFee()).isEqualByComparingTo(BigDecimal.valueOf(25000));
        assertThat(response.discountAmount()).isEqualByComparingTo(BigDecimal.valueOf(20000));
        // subtotal (100000) + shippingFee (25000) - discount (20000) = 105000
        assertThat(response.totalAmount()).isEqualByComparingTo(BigDecimal.valueOf(105000));
    }

    @Test
    @DisplayName("confirmShipping applies FREE_SHIPPING coupon with zero value up to shippingFee")
    void confirmShipping_withFreeShippingCoupon_appliesFullShippingDiscount() {
        Checkout checkout = createCheckoutWithItem(CheckoutStatus.STARTED, Instant.now().plus(15, ChronoUnit.MINUTES));
        UUID checkoutId = checkout.getCheckoutId();
        ShippingAddressDto addressDto = createShippingAddressDto();

        GetShippingOptionsRequest optionsRequest = new GetShippingOptionsRequest(addressDto);
        CarrierShippingQuote standardQuote = CarrierShippingQuote.builder()
                .quoteId("QUOTE-GHN-001")
                .carrierCode("GHN")
                .carrierName("Giao Hàng Nhanh")
                .serviceTypeCode("STANDARD")
                .serviceTypeName("Standard Delivery")
                .carrierCost(BigDecimal.valueOf(25000))
                .estimatedDeliveryDays(3)
                .estimatedDeliveryAt(Instant.now().plus(3, ChronoUnit.DAYS))
                .build();

        when(checkoutRepositoryPort.findByIdWithLock(checkoutId)).thenReturn(Optional.of(checkout));
        when(fulfillmentClientPort.getShippingQuotes(eq("WH_001"), any(), any())).thenReturn(List.of(standardQuote));
        when(checkoutRepositoryPort.save(any(Checkout.class))).thenAnswer(inv -> inv.getArgument(0));

        service.getShippingOptions(buyerId, checkoutId, optionsRequest);

        CouponJpaEntity coupon = CouponJpaEntity.builder()
                .couponId(UUID.randomUUID())
                .code("FREESHIP_FULL")
                .name("Free 100% Shipping")
                .discountType("FREE_SHIPPING")
                .discountValue(BigDecimal.ZERO)
                .minSpend(BigDecimal.valueOf(50000))
                .status("ACTIVE")
                .build();

        when(couponJpaRepository.findByCodeIgnoreCase("FREESHIP_FULL")).thenReturn(Optional.of(coupon));

        ConfirmShippingRequest confirmRequest = new ConfirmShippingRequest(
                "QUOTE-GHN-001", "GHN", "STANDARD", addressDto, "FREESHIP_FULL"
        );

        CheckoutResponse response = service.confirmShipping(buyerId, checkoutId, confirmRequest);

        assertThat(response).isNotNull();
        assertThat(response.status()).isEqualTo(CheckoutStatus.CONFIRMED);
        assertThat(response.shippingFee()).isEqualByComparingTo(BigDecimal.valueOf(25000));
        assertThat(response.discountAmount()).isEqualByComparingTo(BigDecimal.valueOf(25000));
        // subtotal (100000) + shippingFee (25000) - discount (25000) = 100000
        assertThat(response.totalAmount()).isEqualByComparingTo(BigDecimal.valueOf(100000));
    }

    @Test
    @DisplayName("confirmShipping throws COUPON_MIN_SPEND_NOT_MET when subtotal is below coupon minSpend")
    void confirmShipping_couponMinSpendNotMet_throwsCouponMinSpendNotMet() {
        Checkout checkout = createCheckoutWithItem(CheckoutStatus.STARTED, Instant.now().plus(15, ChronoUnit.MINUTES));
        UUID checkoutId = checkout.getCheckoutId();
        ShippingAddressDto addressDto = createShippingAddressDto();

        GetShippingOptionsRequest optionsRequest = new GetShippingOptionsRequest(addressDto);
        CarrierShippingQuote standardQuote = CarrierShippingQuote.builder()
                .quoteId("QUOTE-GHN-001")
                .carrierCode("GHN")
                .carrierName("Giao Hàng Nhanh")
                .serviceTypeCode("STANDARD")
                .serviceTypeName("Standard Delivery")
                .carrierCost(BigDecimal.valueOf(25000))
                .estimatedDeliveryDays(3)
                .estimatedDeliveryAt(Instant.now().plus(3, ChronoUnit.DAYS))
                .build();

        when(checkoutRepositoryPort.findByIdWithLock(checkoutId)).thenReturn(Optional.of(checkout));
        when(fulfillmentClientPort.getShippingQuotes(eq("WH_001"), any(), any())).thenReturn(List.of(standardQuote));
        when(checkoutRepositoryPort.save(any(Checkout.class))).thenAnswer(inv -> inv.getArgument(0));

        service.getShippingOptions(buyerId, checkoutId, optionsRequest);

        CouponJpaEntity coupon = CouponJpaEntity.builder()
                .couponId(UUID.randomUUID())
                .code("BIGSPENDER")
                .name("Big Spender")
                .discountType("FIXED")
                .discountValue(BigDecimal.valueOf(50000))
                .minSpend(BigDecimal.valueOf(500000)) // higher than subtotal (100000)
                .status("ACTIVE")
                .build();

        when(couponJpaRepository.findByCodeIgnoreCase("BIGSPENDER")).thenReturn(Optional.of(coupon));

        ConfirmShippingRequest confirmRequest = new ConfirmShippingRequest(
                "QUOTE-GHN-001", "GHN", "STANDARD", addressDto, "BIGSPENDER"
        );

        assertThatThrownBy(() -> service.confirmShipping(buyerId, checkoutId, confirmRequest))
                .isInstanceOf(BusinessException.class)
                .hasFieldOrPropertyWithValue("errorCode", CommerceErrorCode.COUPON_MIN_SPEND_NOT_MET);
    }

    @Test
    @DisplayName("initializeCheckout with selected cartItemIds includes ONLY selected items and selected subtotal")
    void initializeCheckout_selectiveCartItemIds_includesOnlySelectedItems() {
        UUID productId2 = UUID.randomUUID();
        UUID skuId2 = UUID.randomUUID();
        CartItem itemA = createCartItem(productId1, skuId1, 2, BigDecimal.valueOf(100000));
        CartItem itemB = createCartItem(productId2, skuId2, 3, BigDecimal.valueOf(300000));
        Cart cart = createActiveCart(List.of(itemA, itemB));

        when(cartRepositoryPort.findActiveByUserIdWithLock(buyerId)).thenReturn(Optional.of(cart));
        when(checkoutRepositoryPort.findByIdempotencyKey(any())).thenReturn(Optional.empty());
        when(checkoutRepositoryPort.findOpenByCartId(cartId)).thenReturn(Optional.empty());
        when(catalogClientPort.getVariantDetailsById(productId1, skuId1)).thenReturn(Optional.of(
                new CatalogVariantDetails(productId1, skuId1, sellerId, "SKU-A", BigDecimal.valueOf(100000), "VND", "ACTIVE", "ACTIVE")
        ));
        when(checkoutRepositoryPort.save(any(Checkout.class))).thenAnswer(inv -> inv.getArgument(0));

        InitializeCheckoutRequest request = new InitializeCheckoutRequest(
                null, "idemp-selective-a", List.of(itemA.getCartItemId()), true
        );
        CheckoutResponse response = service.initializeCheckout(buyerId, request);

        assertThat(response.items()).hasSize(1);
        assertThat(response.items().get(0).productId()).isEqualTo(productId1);
        assertThat(response.subtotal()).isEqualByComparingTo(BigDecimal.valueOf(200000));
        assertThat(response.totalAmount()).isEqualByComparingTo(BigDecimal.valueOf(200000));
    }

    @Test
    @DisplayName("initializeCheckout rejects empty selection or selective=true without cartItemIds (no fallback to full cart)")
    void initializeCheckout_emptySelection_throwsNoItemsSelected() {
        CartItem itemA = createCartItem(productId1, skuId1, 1, BigDecimal.valueOf(100000));
        Cart cart = createActiveCart(List.of(itemA));
        when(cartRepositoryPort.findActiveByUserIdWithLock(buyerId)).thenReturn(Optional.of(cart));

        assertThatThrownBy(() -> service.initializeCheckout(
                buyerId, new InitializeCheckoutRequest(null, "k1", List.of(), true)
        ))
                .isInstanceOf(BusinessException.class)
                .hasFieldOrPropertyWithValue("errorCode", CommerceErrorCode.NO_ITEMS_SELECTED);

        assertThatThrownBy(() -> service.initializeCheckout(
                buyerId, new InitializeCheckoutRequest(null, "k2", null, true)
        ))
                .isInstanceOf(BusinessException.class)
                .hasFieldOrPropertyWithValue("errorCode", CommerceErrorCode.NO_ITEMS_SELECTED);
    }

    @Test
    @DisplayName("initializeCheckout rejects duplicate or foreign/non-existent cartItemIds")
    void initializeCheckout_duplicateOrMissingCartItemIds_throwsException() {
        CartItem itemA = createCartItem(productId1, skuId1, 1, BigDecimal.valueOf(100000));
        Cart cart = createActiveCart(List.of(itemA));
        when(cartRepositoryPort.findActiveByUserIdWithLock(buyerId)).thenReturn(Optional.of(cart));

        assertThatThrownBy(() -> service.initializeCheckout(
                buyerId, new InitializeCheckoutRequest(null, "k-dup", List.of(itemA.getCartItemId(), itemA.getCartItemId()), true)
        ))
                .isInstanceOf(BusinessException.class)
                .hasFieldOrPropertyWithValue("errorCode", CommerceErrorCode.COM_INVALID_REQUEST);

        assertThatThrownBy(() -> service.initializeCheckout(
                buyerId, new InitializeCheckoutRequest(null, "k-foreign", List.of(UUID.randomUUID()), true)
        ))
                .isInstanceOf(BusinessException.class)
                .hasFieldOrPropertyWithValue("errorCode", CommerceErrorCode.CART_ITEM_NOT_FOUND);
    }

    @Test
    @DisplayName("initializeCheckout expires previous open checkout when selected cart items change")
    void initializeCheckout_changedSelection_expiresPreviousOpenSession() {
        UUID productId2 = UUID.randomUUID();
        UUID skuId2 = UUID.randomUUID();
        CartItem itemA = createCartItem(productId1, skuId1, 1, BigDecimal.valueOf(100000));
        CartItem itemB = createCartItem(productId2, skuId2, 1, BigDecimal.valueOf(250000));
        Cart cart = createActiveCart(List.of(itemA, itemB));

        Checkout openCheckoutForA = Checkout.createNew(cartId, buyerId, "old-key", Instant.now().plusSeconds(900));
        openCheckoutForA.addItem(CheckoutItem.create(
                openCheckoutForA.getCheckoutId(), productId1, skuId1, sellerId,
                "Product A", "SKU-A", "Default", 1, BigDecimal.valueOf(100000)
        ));

        when(cartRepositoryPort.findActiveByUserIdWithLock(buyerId)).thenReturn(Optional.of(cart));
        when(checkoutRepositoryPort.findByIdempotencyKey(any())).thenReturn(Optional.empty());
        when(checkoutRepositoryPort.findOpenByCartId(cartId)).thenReturn(Optional.of(openCheckoutForA));
        when(catalogClientPort.getVariantDetailsById(productId2, skuId2)).thenReturn(Optional.of(
                new CatalogVariantDetails(productId2, skuId2, sellerId, "SKU-B", BigDecimal.valueOf(250000), "VND", "ACTIVE", "ACTIVE")
        ));
        when(checkoutRepositoryPort.save(any(Checkout.class))).thenAnswer(inv -> inv.getArgument(0));

        CheckoutResponse response = service.initializeCheckout(
                buyerId, new InitializeCheckoutRequest(null, "new-key-b", List.of(itemB.getCartItemId()), true)
        );

        assertThat(openCheckoutForA.getStatus()).isEqualTo(CheckoutStatus.EXPIRED);
        assertThat(response.items()).hasSize(1);
        assertThat(response.items().get(0).productId()).isEqualTo(productId2);
        assertThat(response.subtotal()).isEqualByComparingTo(BigDecimal.valueOf(250000));
    }

    @Test
    @DisplayName("initializeCheckout expires open session when same item unit price changed in cart")
    void initializeCheckout_openCheckoutSameIdsButPriceChanged_expiresAndRefreshes() {
        CartItem cartItem = createCartItem(productId1, skuId1, 2, BigDecimal.valueOf(120000));
        Cart cart = createActiveCart(List.of(cartItem));

        Checkout openCheckout = Checkout.createNew(cartId, buyerId, "old-price-key", Instant.now().plusSeconds(900));
        openCheckout.addItem(CheckoutItem.create(
                openCheckout.getCheckoutId(), productId1, skuId1, sellerId,
                "Product A", "SKU-A", "Default", 2, BigDecimal.valueOf(100000)
        ));

        when(cartRepositoryPort.findActiveByUserIdWithLock(buyerId)).thenReturn(Optional.of(cart));
        when(checkoutRepositoryPort.findByIdempotencyKey(any())).thenReturn(Optional.empty());
        when(checkoutRepositoryPort.findOpenByCartId(cartId)).thenReturn(Optional.of(openCheckout));
        when(catalogClientPort.getVariantDetailsById(productId1, skuId1)).thenReturn(Optional.of(
                new CatalogVariantDetails(productId1, skuId1, sellerId, "SKU-A", BigDecimal.valueOf(120000), "VND", "ACTIVE", "ACTIVE")
        ));
        when(checkoutRepositoryPort.saveAndFlush(any(Checkout.class))).thenAnswer(inv -> inv.getArgument(0));
        when(checkoutRepositoryPort.save(any(Checkout.class))).thenAnswer(inv -> inv.getArgument(0));

        CheckoutResponse response = service.initializeCheckout(
                buyerId, new InitializeCheckoutRequest(null, "new-price-key", List.of(cartItem.getCartItemId()), true)
        );

        assertThat(openCheckout.getStatus()).isEqualTo(CheckoutStatus.EXPIRED);
        assertThat(response.subtotal()).isEqualByComparingTo(BigDecimal.valueOf(240000));
    }

    @Test
    @DisplayName("multi-seller selective checkout with 2 SKUs of same product quotes & validates coupon strictly on selected SKU")
    @SuppressWarnings("unchecked")
    void selectiveCheckout_multiSellerAndMultiSku_calculatesQuotesAndCouponFromSelectedOnly() {
        UUID skuId2SameProduct = UUID.randomUUID();
        UUID sellerBProduct = UUID.randomUUID();
        UUID sellerBSku = UUID.randomUUID();
        UUID sellerB = UUID.randomUUID();

        CartItem sku1SellerA = createCartItem(productId1, skuId1, 1, BigDecimal.valueOf(150000));
        CartItem sku2SellerA = createCartItem(productId1, skuId2SameProduct, 1, BigDecimal.valueOf(200000));
        CartItem itemSellerB = new CartItem(
                UUID.randomUUID(), cartId, sellerBProduct, sellerBSku, sellerB,
                1, BigDecimal.valueOf(400000), BigDecimal.valueOf(400000), Instant.now(), Instant.now()
        );
        Cart cart = createActiveCart(List.of(sku1SellerA, sku2SellerA, itemSellerB));

        when(cartRepositoryPort.findActiveByUserIdWithLock(buyerId)).thenReturn(Optional.of(cart));
        when(checkoutRepositoryPort.findByIdempotencyKey(any())).thenReturn(Optional.empty());
        when(checkoutRepositoryPort.findOpenByCartId(cartId)).thenReturn(Optional.empty());
        when(catalogClientPort.getVariantDetailsById(productId1, skuId1)).thenReturn(Optional.of(
                new CatalogVariantDetails(productId1, skuId1, sellerId, "SKU-A1", BigDecimal.valueOf(150000), "VND", "ACTIVE", "ACTIVE")
        ));
        when(checkoutRepositoryPort.save(any(Checkout.class))).thenAnswer(inv -> inv.getArgument(0));

        CheckoutResponse initRes = service.initializeCheckout(
                buyerId, new InitializeCheckoutRequest(null, "multi-seller-key", List.of(sku1SellerA.getCartItemId()), true)
        );
        assertThat(initRes.items()).hasSize(1);
        assertThat(initRes.items().get(0).skuId()).isEqualTo(skuId1);
        assertThat(initRes.subtotal()).isEqualByComparingTo(BigDecimal.valueOf(150000));

        Checkout persistedCheckout = Checkout.createNew(cartId, buyerId, "multi-seller-key", Instant.now().plusSeconds(900));
        persistedCheckout.setCheckoutId(initRes.checkoutId());
        persistedCheckout.addItem(CheckoutItem.create(
                initRes.checkoutId(), productId1, skuId1, sellerId,
                "Product A", "SKU-A1", "Red", 1, BigDecimal.valueOf(150000)
        ));
        persistedCheckout.recalculateTotals();

        ShippingAddressDto addr = ShippingAddressDto.builder()
                .fullName("Buyer").phone("0901234567").street("123 Le Loi").district("Q1").city("HCMC").build();
        when(checkoutRepositoryPort.findByIdWithLock(initRes.checkoutId())).thenReturn(Optional.of(persistedCheckout));
        when(fulfillmentClientPort.getShippingQuotes(any(), any(), any())).thenReturn(List.of(
                CarrierShippingQuote.builder().quoteId("Q1").carrierCode("GHN").carrierName("GHN")
                        .serviceTypeCode("STANDARD").serviceTypeName("Standard").carrierCost(BigDecimal.valueOf(25000)).build()
        ));

        service.getShippingOptions(buyerId, initRes.checkoutId(), new GetShippingOptionsRequest(addr));

        ArgumentCaptor<List<CheckoutItem>> quotedItemsCaptor = ArgumentCaptor.forClass(List.class);
        verify(fulfillmentClientPort).getShippingQuotes(any(), any(), quotedItemsCaptor.capture());
        assertThat(quotedItemsCaptor.getValue()).hasSize(1);
        assertThat(quotedItemsCaptor.getValue().get(0).getSkuId()).isEqualTo(skuId1);

        CouponJpaEntity coupon = CouponJpaEntity.builder()
                .couponId(UUID.randomUUID()).code("SAVE300K").name("Min 300k")
                .discountType("FIXED").discountValue(BigDecimal.valueOf(30000))
                .minSpend(BigDecimal.valueOf(300000)).status("ACTIVE").build();
        when(couponJpaRepository.findByCodeIgnoreCase("SAVE300K")).thenReturn(Optional.of(coupon));

        assertThatThrownBy(() -> service.confirmShipping(
                buyerId, initRes.checkoutId(), new ConfirmShippingRequest("Q1", "GHN", "STANDARD", addr, "SAVE300K")
        ))
                .isInstanceOf(BusinessException.class)
                .hasFieldOrPropertyWithValue("errorCode", CommerceErrorCode.COUPON_MIN_SPEND_NOT_MET);
    }
}

