package com.nexus.commerce.application.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.nexus.commerce.application.dto.CarrierShippingQuote;
import com.nexus.commerce.application.dto.InventoryReservationResult;
import com.nexus.commerce.application.dto.PaymentSessionResult;
import com.nexus.commerce.application.dto.ShippingAddressDto;
import com.nexus.commerce.application.dto.request.ConfirmShippingRequest;
import com.nexus.commerce.application.dto.request.CreateOrderRequest;
import com.nexus.commerce.application.dto.request.GetShippingOptionsRequest;
import com.nexus.commerce.application.dto.response.CheckoutResponse;
import com.nexus.commerce.application.dto.response.OrderResponse;
import com.nexus.commerce.application.dto.response.ShippingOptionResponse;
import com.nexus.commerce.application.port.out.CartRepositoryPort;
import com.nexus.commerce.application.port.out.CatalogClientPort;
import com.nexus.commerce.application.port.out.CheckoutRepositoryPort;
import com.nexus.commerce.application.port.out.FulfillmentClientPort;
import com.nexus.commerce.application.port.out.UserAddressClientPort;
import com.nexus.commerce.application.port.out.UserAddressClientPort.UserAddressSnapshot;
import com.nexus.commerce.application.port.out.UserWalletClientPort;
import com.nexus.commerce.domain.exception.CommerceErrorCode;
import com.nexus.commerce.domain.model.Checkout;
import com.nexus.commerce.domain.model.CheckoutItem;
import com.nexus.commerce.domain.model.CheckoutStatus;
import com.nexus.commerce.domain.model.Order;
import com.nexus.commerce.domain.model.PaymentProvider;
import com.nexus.commerce.domain.repository.OrderRepository;
import com.nexus.commerce.domain.repository.OrderStatusHistoryRepository;
import com.nexus.commerce.infrastructure.persistence.CouponJpaRepository;
import com.nexus.commerce.infrastructure.persistence.DisputeJpaRepository;
import com.nexus.common.exception.BusinessException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.transaction.support.TransactionCallback;
import org.springframework.transaction.support.TransactionTemplate;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class CheckoutOrderAddressSecurityB4Test {

    @Mock private CheckoutRepositoryPort checkoutRepositoryPort;
    @Mock private CartRepositoryPort cartRepositoryPort;
    @Mock private CatalogClientPort catalogClientPort;
    @Mock private FulfillmentClientPort fulfillmentClientPort;
    @Mock private CouponJpaRepository couponJpaRepository;
    @Mock private UserAddressClientPort userAddressClientPort;
    @Mock private OrderRepository orderRepository;
    @Mock private OrderStatusHistoryRepository orderStatusHistoryRepository;
    @Mock private PaymentApplicationService paymentApplicationService;
    @Mock private CheckoutExpirationHelper checkoutExpirationHelper;
    @Mock private TransactionTemplate transactionTemplate;
    @Mock private UserWalletClientPort userWalletClientPort;
    @Mock private DisputeJpaRepository disputeRepository;

    private final ObjectMapper objectMapper = new ObjectMapper().findAndRegisterModules();
    private CheckoutApplicationService checkoutService;
    private OrderApplicationService orderService;
    private ShipmentApplicationService shipmentService;

    private UUID buyerId;
    private UUID checkoutId;
    private UUID addressId;

    @BeforeEach
    void setUp() {
        buyerId = UUID.randomUUID();
        checkoutId = UUID.randomUUID();
        addressId = UUID.randomUUID();
        checkoutService = new CheckoutApplicationService(
                checkoutRepositoryPort, cartRepositoryPort, catalogClientPort, fulfillmentClientPort,
                couponJpaRepository, objectMapper, userAddressClientPort, "SHADOW"
        );
        orderService = new OrderApplicationService(
                orderRepository, checkoutRepositoryPort, cartRepositoryPort, orderStatusHistoryRepository,
                fulfillmentClientPort, paymentApplicationService, checkoutExpirationHelper, transactionTemplate
        );
        orderService.setUserWalletClientPort(userWalletClientPort);
        orderService.setDisputeRepository(disputeRepository);
        shipmentService = new ShipmentApplicationService(
                orderRepository, orderStatusHistoryRepository, fulfillmentClientPort, objectMapper, catalogClientPort
        );

        lenient().when(checkoutRepositoryPort.save(any(Checkout.class))).thenAnswer(inv -> inv.getArgument(0));
        lenient().when(transactionTemplate.execute(any())).thenAnswer(inv -> {
            TransactionCallback<?> cb = inv.getArgument(0);
            return cb.doInTransaction(null);
        });
    }

    private Checkout openCheckout() {
        Checkout c = Checkout.createNew(UUID.randomUUID(), buyerId, "ck-idemp", Instant.now().plus(15, ChronoUnit.MINUTES));
        c.setCheckoutId(checkoutId);
        c.addItem(CheckoutItem.create(checkoutId, UUID.randomUUID(), UUID.randomUUID(), UUID.randomUUID(),
                "Leica Camera", "SKU-1", "Black", 1, BigDecimal.valueOf(500000)));
        return c;
    }

    private UserAddressSnapshot savedSnapshot(String street, String ward, String province, String verificationStatus) {
        return new UserAddressSnapshot(
                addressId, buyerId, "SHIPPING", "Nhà riêng",
                "Tran Van Server", "0909888777",
                street, null, ward, province, "Vietnam",
                street + ", " + ward + ", " + province,
                street + ", " + ward + ", " + province,
                "79", "26734", 202L, 20101L, "MAPPED", "2025-07-v1",
                verificationStatus, "VIETMAP", "STREET", "NOT_CHECKED",
                Instant.parse("2026-11-20T09:00:00Z"), street,
                null, null, "vm-place-1", "VIETMAP", true
        );
    }

    @Test
    @DisplayName("B4.3: saved shippingAddressId uses authoritative server fields, ignores browser spoofed fields/coords/status")
    void savedAddressId_ignoresClientSpoofing_andPersistsAuthoritativeSnapshot() throws Exception {
        Checkout checkout = openCheckout();
        when(checkoutRepositoryPort.findByIdWithLock(checkoutId)).thenReturn(Optional.of(checkout));
        when(userAddressClientPort.getUserAddress(buyerId, addressId))
                .thenReturn(Optional.of(savedSnapshot("12 Nguyen Hue", "Phường Sài Gòn", "Thành phố Hồ Chí Minh", "VERIFIED")));
        when(fulfillmentClientPort.getShippingQuotes(any(), any(), any()))
                .thenReturn(List.of(CarrierShippingQuote.builder()
                        .quoteId("Q-GHN-1").carrierCode("GHN").carrierName("Giao Hàng Nhanh")
                        .serviceTypeCode("2").serviceTypeName("Standard")
                        .carrierCost(BigDecimal.valueOf(25000)).estimatedDeliveryDays(2)
                        .estimatedDeliveryAt(Instant.now().plus(2, ChronoUnit.DAYS)).build()));

        ShippingAddressDto spoofedClientDto = new ShippingAddressDto(
                "Attacker", "0000", "999 Fake Blvd", "Fake Ward", null, "Hanoi", "Vietnam", "VERIFIED"
        );
        checkoutService.getShippingOptions(buyerId, checkoutId,
                new GetShippingOptionsRequest(spoofedClientDto, null, null, null, null, addressId));

        ArgumentCaptor<ShippingAddressDto> fulfillmentAddrCaptor = ArgumentCaptor.forClass(ShippingAddressDto.class);
        verify(fulfillmentClientPort).getShippingQuotes(eq("WH_001"), fulfillmentAddrCaptor.capture(), any());
        assertThat(fulfillmentAddrCaptor.getValue().street()).isEqualTo("12 Nguyen Hue");
        assertThat(fulfillmentAddrCaptor.getValue().city()).isEqualTo("Thành phố Hồ Chí Minh");
        assertThat(fulfillmentAddrCaptor.getValue().ward()).isEqualTo("Phường Sài Gòn");

        CheckoutResponse confirmed = checkoutService.confirmShipping(buyerId, checkoutId,
                new ConfirmShippingRequest("Q-GHN-1", "GHN", "2", spoofedClientDto, null, addressId));
        JsonNode snap = objectMapper.readTree(confirmed.shippingAddress());
        assertThat(snap.path("shippingAddressId").asText()).isEqualTo(addressId.toString());
        assertThat(snap.path("street").asText()).isEqualTo("12 Nguyen Hue");
        assertThat(snap.path("provinceCode").asText()).isEqualTo("79");
        assertThat(snap.path("wardCode").asText()).isEqualTo("26734");
        assertThat(snap.path("ghnMappingStatus").asText()).isEqualTo("MAPPED");
        assertThat(snap.path("verificationStatus").asText()).isEqualTo("VERIFIED");
        assertThat(snap.path("snapshotSource").asText()).isEqualTo("USER_SERVICE_SAVED");
        assertThat(snap.has("latitude")).isFalse();
        assertThat(snap.has("longitude")).isFalse();
    }

    @Test
    @DisplayName("B4.3: deleted or cross-user shippingAddressId is rejected without calling fulfillment")
    void crossUserOrMissingAddressId_isRejectedFailClosed() {
        Checkout checkout = openCheckout();
        when(checkoutRepositoryPort.findByIdWithLock(checkoutId)).thenReturn(Optional.of(checkout));
        when(userAddressClientPort.getUserAddress(buyerId, addressId)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> checkoutService.getShippingOptions(buyerId, checkoutId,
                new GetShippingOptionsRequest(null, null, null, null, null, addressId)))
                .isInstanceOf(BusinessException.class)
                .extracting(e -> ((BusinessException) e).getErrorCode())
                .isEqualTo(CommerceErrorCode.COM_INVALID_REQUEST);

        verify(fulfillmentClientPort, never()).getShippingQuotes(any(), any(), any());
    }

    @Test
    @DisplayName("B4.3: TOCTOU address change in User Service between getShippingOptions and confirmShipping fails with SHIPPING_ADDRESS_CHANGED")
    void toctouAddressChangeBetweenQuoteAndConfirm_rejectsWithAddressChanged() {
        Checkout checkout = openCheckout();
        when(checkoutRepositoryPort.findByIdWithLock(checkoutId)).thenReturn(Optional.of(checkout));
        when(userAddressClientPort.getUserAddress(buyerId, addressId))
                .thenReturn(Optional.of(savedSnapshot("12 Nguyen Hue", "Phường Sài Gòn", "Thành phố Hồ Chí Minh", "VERIFIED")))
                .thenReturn(Optional.of(savedSnapshot("999 Changed Rd", "Phường Sài Gòn", "Thành phố Hồ Chí Minh", "VERIFIED")));
        when(fulfillmentClientPort.getShippingQuotes(any(), any(), any()))
                .thenReturn(List.of(CarrierShippingQuote.builder()
                        .quoteId("Q-GHN-1").carrierCode("GHN").carrierName("GHN")
                        .serviceTypeCode("2").serviceTypeName("Std")
                        .carrierCost(BigDecimal.valueOf(25000)).estimatedDeliveryDays(2).build()));

        checkoutService.getShippingOptions(buyerId, checkoutId,
                new GetShippingOptionsRequest(null, null, null, null, null, addressId));

        assertThatThrownBy(() -> checkoutService.confirmShipping(buyerId, checkoutId,
                new ConfirmShippingRequest("Q-GHN-1", "GHN", "2", null, null, addressId)))
                .isInstanceOf(BusinessException.class)
                .extracting(e -> ((BusinessException) e).getErrorCode())
                .isEqualTo(CommerceErrorCode.SHIPPING_ADDRESS_CHANGED);
    }

    @Test
    @DisplayName("B4.3: client claiming VERIFIED without shippingAddressId is rejected; ENFORCE blocks unsaved/UNVERIFIED addresses")
    void unsavedClientSpoofedVerifiedRejected_andEnforceModeRejectsUnverified() {
        Checkout checkout = openCheckout();
        when(checkoutRepositoryPort.findByIdWithLock(checkoutId)).thenReturn(Optional.of(checkout));

        ShippingAddressDto spoofedUnsaved = new ShippingAddressDto(
                "Buyer", "0901234567", "12 Nguyen Hue", "Phường Sài Gòn", null, "Thành phố Hồ Chí Minh", "Vietnam", "VERIFIED"
        );
        assertThatThrownBy(() -> checkoutService.getShippingOptions(buyerId, checkoutId,
                new GetShippingOptionsRequest(spoofedUnsaved)))
                .isInstanceOf(BusinessException.class)
                .extracting(e -> ((BusinessException) e).getErrorCode())
                .isEqualTo(CommerceErrorCode.COM_INVALID_REQUEST);

        checkoutService.setAddressVerificationMode("ENFORCE");
        ShippingAddressDto unsaved = new ShippingAddressDto(
                "Buyer", "0901234567", "12 Nguyen Hue", "Phường Sài Gòn", null, "Thành phố Hồ Chí Minh", "Vietnam", null
        );
        assertThatThrownBy(() -> checkoutService.getShippingOptions(buyerId, checkoutId,
                new GetShippingOptionsRequest(unsaved)))
                .isInstanceOf(BusinessException.class)
                .extracting(e -> ((BusinessException) e).getErrorCode())
                .isEqualTo(CommerceErrorCode.COM_INVALID_REQUEST);

        when(userAddressClientPort.getUserAddress(buyerId, addressId))
                .thenReturn(Optional.of(savedSnapshot("12 Nguyen Hue", "Phường Sài Gòn", "Thành phố Hồ Chí Minh", "UNVERIFIED")));
        assertThatThrownBy(() -> checkoutService.getShippingOptions(buyerId, checkoutId,
                new GetShippingOptionsRequest(null, null, null, null, null, addressId)))
                .isInstanceOf(BusinessException.class)
                .extracting(e -> ((BusinessException) e).getErrorCode())
                .isEqualTo(CommerceErrorCode.COM_INVALID_REQUEST);

        // Spoofed raw client PIN_CONFIRMED without saved address is also rejected
        ShippingAddressDto spoofPinDto = new ShippingAddressDto(
                "Buyer", "0901234567", "12 Hem 5 Le Loi", "Phường Bến Thành", null, "Thành phố Hồ Chí Minh", "Vietnam", "PIN_CONFIRMED"
        );
        assertThatThrownBy(() -> checkoutService.getShippingOptions(buyerId, checkoutId,
                new GetShippingOptionsRequest(spoofPinDto)))
                .isInstanceOf(BusinessException.class)
                .extracting(e -> ((BusinessException) e).getErrorCode())
                .isEqualTo(CommerceErrorCode.COM_INVALID_REQUEST);

        // Server-saved PIN_CONFIRMED address owned by buyerId is accepted and snapshotted in ENFORCE
        when(fulfillmentClientPort.getShippingQuotes(any(), any(), any())).thenReturn(List.of(
                CarrierShippingQuote.builder()
                        .quoteId("Q-PIN").carrierCode("GHN").carrierName("Giao Hàng Nhanh")
                        .serviceTypeCode("2").serviceTypeName("Chuẩn")
                        .carrierCost(BigDecimal.valueOf(22000)).estimatedDeliveryDays(2)
                        .estimatedDeliveryAt(Instant.now().plus(2, ChronoUnit.DAYS)).build()
        ));
        when(userAddressClientPort.getUserAddress(buyerId, addressId))
                .thenReturn(Optional.of(savedSnapshot("123/45 Hẻm 12 Lê Lợi", "Phường Bến Thành", "Thành phố Hồ Chí Minh", "PIN_CONFIRMED")));
        List<ShippingOptionResponse> pinOptions = checkoutService.getShippingOptions(buyerId, checkoutId,
                new GetShippingOptionsRequest(null, null, null, null, null, addressId));
        assertThat(pinOptions).hasSize(1);
    }

    @Test
    @DisplayName("B4.3: placeOrder never lets CreateOrderRequest.shippingAddress overwrite finalized checkout snapshot")
    void placeOrder_ignoresSpoofedShippingAddressOverride() {
        Checkout confirmed = openCheckout();
        String authoritativeJson = "{\"shippingAddressId\":\"" + addressId + "\",\"street\":\"12 Nguyen Hue\",\"verificationStatus\":\"VERIFIED\"}";
        confirmed.confirmShipping("Q-1", "GHN", "2", BigDecimal.valueOf(25000),
                Instant.now().plus(2, ChronoUnit.DAYS), BigDecimal.valueOf(25000), authoritativeJson);

        when(orderRepository.findByIdempotencyKey("ord-1")).thenReturn(Optional.empty());
        when(orderRepository.findByCheckoutId(checkoutId)).thenReturn(Optional.empty());
        when(checkoutRepositoryPort.findByIdWithLock(checkoutId)).thenReturn(Optional.of(confirmed));
        when(fulfillmentClientPort.reserveInventory(any(), any(), any(), any()))
                .thenReturn(new InventoryReservationResult(UUID.randomUUID(), "ACTIVE", Instant.now().plusSeconds(600)));
        when(orderRepository.save(any(Order.class))).thenAnswer(inv -> inv.getArgument(0));

        OrderResponse res = orderService.placeOrder(buyerId, new CreateOrderRequest(
                checkoutId, "ord-1", "{\"street\":\"HACKER OVERRIDE\",\"verificationStatus\":\"VERIFIED\"}", "COD", null
        ));

        assertThat(res.shippingAddress()).isEqualTo(authoritativeJson);
        assertThat(confirmed.getShippingAddress()).isEqualTo(authoritativeJson);
    }

    @Test
    @DisplayName("B4.3: placeOrder rejects checkout missing confirmed shipping address even if request passes raw address; shipment blocks incomplete order address")
    void placeOrderAndShipment_rejectMissingStructuredAddress() {
        Checkout confirmedNoAddr = openCheckout();
        confirmedNoAddr.confirmShipping("Q-1", "GHN", "2", BigDecimal.valueOf(25000),
                Instant.now().plus(2, ChronoUnit.DAYS), BigDecimal.valueOf(25000), null);

        when(orderRepository.findByIdempotencyKey("ord-2")).thenReturn(Optional.empty());
        when(orderRepository.findByCheckoutId(checkoutId)).thenReturn(Optional.empty());
        when(checkoutRepositoryPort.findByIdWithLock(checkoutId)).thenReturn(Optional.of(confirmedNoAddr));

        assertThatThrownBy(() -> orderService.placeOrder(buyerId,
                new CreateOrderRequest(checkoutId, "ord-2", "{\"street\":\"Bypass Attempt\"}", "COD", null)))
                .isInstanceOf(BusinessException.class)
                .extracting(e -> ((BusinessException) e).getErrorCode())
                .isEqualTo(CommerceErrorCode.CHECKOUT_NOT_CONFIRMED);

        UUID sellerId = UUID.randomUUID();
        UUID orderId = UUID.randomUUID();
        Order incompleteAuctionOrder = Order.builder()
                .orderId(orderId).orderNumber("ORD-AUC-1").userId(buyerId).status(com.nexus.commerce.domain.model.OrderStatus.PAID)
                .shippingAddress(null)
                .items(List.of(com.nexus.commerce.domain.model.OrderItem.builder().sellerId(sellerId).productName("Lot").skuCode("S").quantity(1).build()))
                .build();
        when(orderRepository.findById(orderId)).thenReturn(Optional.of(incompleteAuctionOrder));

        assertThatThrownBy(() -> shipmentService.createShipment(sellerId, orderId.toString()))
                .isInstanceOf(BusinessException.class)
                .extracting(e -> ((BusinessException) e).getErrorCode())
                .isEqualTo(CommerceErrorCode.COM_INVALID_REQUEST);
    }

    @Test
    @DisplayName("Google Retention Gate: immutable shipping snapshot scrubs Google-derived coords/formattedAddress while keeping Place ID and user-moved pin")
    void shippingSnapshot_scrubsGoogleCoordsAndFormattedAddress_preservingPlaceIdAndUserPin() throws Exception {
        Checkout checkoutGoogle = openCheckout();
        UserAddressSnapshot googleDerivedSnapshot = new UserAddressSnapshot(
                addressId, buyerId, "SHIPPING", "Nhà riêng",
                "Tran Van Server", "0909888777",
                "123 Đường Lê Lợi", null, "Phường Bến Thành", "Thành phố Hồ Chí Minh", "Vietnam",
                "123 Đường Lê Lợi, Phường Bến Thành, TP.HCM",
                "123 Đường Lê Lợi, Phường Bến Thành, Thành phố Hồ Chí Minh",
                "VN-79", "VN-79-26743", 202L, 20102L, "MAPPED", "2025-07-v1",
                "VERIFIED", "GOOGLE_PLACES", "ROOFTOP", "NOT_AVAILABLE",
                Instant.parse("2026-11-23T09:00:00Z"), "123 Đường Lê Lợi",
                new BigDecimal("10.7725100"), new BigDecimal("106.6980200"),
                "ChIJ-keep-place-id", "GOOGLE_PLACES", true
        );
        when(checkoutRepositoryPort.findByIdWithLock(checkoutId)).thenReturn(Optional.of(checkoutGoogle));
        when(userAddressClientPort.getUserAddress(buyerId, addressId)).thenReturn(Optional.of(googleDerivedSnapshot));
        when(fulfillmentClientPort.getShippingQuotes(any(), any(), any()))
                .thenReturn(List.of(CarrierShippingQuote.builder()
                        .quoteId("Q-GHN-G").carrierCode("GHN").carrierName("Giao Hàng Nhanh")
                        .serviceTypeCode("2").serviceTypeName("Standard")
                        .carrierCost(BigDecimal.valueOf(25000)).estimatedDeliveryDays(2)
                        .estimatedDeliveryAt(Instant.now().plus(2, ChronoUnit.DAYS)).build()));

        checkoutService.getShippingOptions(buyerId, checkoutId,
                new GetShippingOptionsRequest(null, null, null, null, null, addressId));
        CheckoutResponse confirmedGoogle = checkoutService.confirmShipping(buyerId, checkoutId,
                new ConfirmShippingRequest("Q-GHN-G", "GHN", "2", null, null, addressId));
        JsonNode googleSnap = objectMapper.readTree(confirmedGoogle.shippingAddress());

        assertThat(googleSnap.path("providerPlaceId").asText()).isEqualTo("ChIJ-keep-place-id");
        assertThat(googleSnap.path("provinceCode").asText()).isEqualTo("VN-79");
        assertThat(googleSnap.path("wardCode").asText()).isEqualTo("VN-79-26743");
        assertThat(googleSnap.path("ghnProvinceId").asLong()).isEqualTo(202L);
        assertThat(googleSnap.path("ghnWardId").asLong()).isEqualTo(20102L);
        assertThat(googleSnap.has("latitude")).isFalse();
        assertThat(googleSnap.has("longitude")).isFalse();
        assertThat(googleSnap.has("formattedAddress")).isFalse();

        // Under conservative default, Google-anchored USER_CONFIRMED_PIN coordinates are also scrubbed until legal sign-off
        UUID checkoutPinId = UUID.randomUUID();
        Checkout checkoutPin = Checkout.createNew(UUID.randomUUID(), buyerId, "ck-pin", Instant.now().plus(15, ChronoUnit.MINUTES));
        checkoutPin.setCheckoutId(checkoutPinId);
        checkoutPin.addItem(CheckoutItem.create(checkoutPinId, UUID.randomUUID(), UUID.randomUUID(), UUID.randomUUID(),
                "Leica Lens", "SKU-2", "Silver", 1, BigDecimal.valueOf(300000)));
        UserAddressSnapshot userPinSnapshot = new UserAddressSnapshot(
                addressId, buyerId, "SHIPPING", "Nhà riêng",
                "Tran Van Server", "0909888777",
                "123 Hẻm 5 Lê Lợi", null, "Phường Bến Thành", "Thành phố Hồ Chí Minh", "Vietnam",
                null, "123 Hẻm 5 Lê Lợi, Phường Bến Thành, Thành phố Hồ Chí Minh",
                "VN-79", "VN-79-26743", 202L, 20102L, "MAPPED", "2025-07-v1",
                "PIN_CONFIRMED", "GOOGLE_PLACES", "USER_PIN_CONFIRMED", "NOT_AVAILABLE",
                Instant.parse("2026-11-23T09:00:00Z"), null,
                new BigDecimal("10.7731500"), new BigDecimal("106.6991200"),
                "ChIJ-pin-ref", "USER_CONFIRMED_PIN", false
        );
        when(checkoutRepositoryPort.findByIdWithLock(checkoutPinId)).thenReturn(Optional.of(checkoutPin));
        when(userAddressClientPort.getUserAddress(buyerId, addressId)).thenReturn(Optional.of(userPinSnapshot));

        checkoutService.getShippingOptions(buyerId, checkoutPinId,
                new GetShippingOptionsRequest(null, null, null, null, null, addressId));
        CheckoutResponse confirmedPinDefault = checkoutService.confirmShipping(buyerId, checkoutPinId,
                new ConfirmShippingRequest("Q-GHN-G", "GHN", "2", null, null, addressId));
        JsonNode pinSnapDefault = objectMapper.readTree(confirmedPinDefault.shippingAddress());
        assertThat(pinSnapDefault.has("latitude")).isFalse();
        assertThat(pinSnapDefault.has("longitude")).isFalse();
        assertThat(pinSnapDefault.path("providerPlaceId").asText()).isEqualTo("ChIJ-pin-ref");
        assertThat(pinSnapDefault.path("ghnProvinceId").asLong()).isEqualTo(202L);
        assertThat(pinSnapDefault.path("ghnWardId").asLong()).isEqualTo(20102L);

        // First-party USER_GPS coordinates are permitted to persist
        UUID checkoutGpsId = UUID.randomUUID();
        Checkout checkoutGps = Checkout.createNew(UUID.randomUUID(), buyerId, "ck-gps", Instant.now().plus(15, ChronoUnit.MINUTES));
        checkoutGps.setCheckoutId(checkoutGpsId);
        checkoutGps.addItem(CheckoutItem.create(checkoutGpsId, UUID.randomUUID(), UUID.randomUUID(), UUID.randomUUID(),
                "Leica Grip", "SKU-3", "Black", 1, BigDecimal.valueOf(200000)));
        UserAddressSnapshot userGpsSnapshot = new UserAddressSnapshot(
                addressId, buyerId, "SHIPPING", "Nhà riêng",
                "Tran Van Server", "0909888777",
                "123 Hẻm 5 Lê Lợi", null, "Phường Bến Thành", "Thành phố Hồ Chí Minh", "Vietnam",
                null, "123 Hẻm 5 Lê Lợi, Phường Bến Thành, Thành phố Hồ Chí Minh",
                "VN-79", "VN-79-26743", 202L, 20102L, "MAPPED", "2025-07-v1",
                "PIN_CONFIRMED", "USER_GPS", "USER_PIN_CONFIRMED", "NOT_AVAILABLE",
                Instant.parse("2026-11-23T09:00:00Z"), null,
                new BigDecimal("10.7731500"), new BigDecimal("106.6991200"),
                null, "USER_GPS", false
        );
        when(checkoutRepositoryPort.findByIdWithLock(checkoutGpsId)).thenReturn(Optional.of(checkoutGps));
        when(userAddressClientPort.getUserAddress(buyerId, addressId)).thenReturn(Optional.of(userGpsSnapshot));

        checkoutService.getShippingOptions(buyerId, checkoutGpsId,
                new GetShippingOptionsRequest(null, null, null, null, null, addressId));
        CheckoutResponse confirmedGps = checkoutService.confirmShipping(buyerId, checkoutGpsId,
                new ConfirmShippingRequest("Q-GHN-G", "GHN", "2", null, null, addressId));
        JsonNode gpsSnap = objectMapper.readTree(confirmedGps.shippingAddress());

        assertThat(gpsSnap.path("latitude").decimalValue()).isEqualByComparingTo("10.7731500");
        assertThat(gpsSnap.path("longitude").decimalValue()).isEqualByComparingTo("106.6991200");
    }

    @Test
    @DisplayName("Google Retention Gate: expired saved address downgraded to UNVERIFIED is rejected during checkout in ENFORCE")
    void checkoutInEnforce_rejectsExpiredAddressDowngradedToUnverified() {
        checkoutService.setAddressVerificationMode("ENFORCE");
        Checkout checkout = openCheckout();
        UserAddressSnapshot purgedExpiredSnapshot = new UserAddressSnapshot(
                addressId, buyerId, "SHIPPING", "Nhà riêng",
                "Tran Van Server", "0909888777",
                "123 Đường Lê Lợi", null, "Phường Bến Thành", "Thành phố Hồ Chí Minh", "Vietnam",
                null, "123 Đường Lê Lợi, Phường Bến Thành, Thành phố Hồ Chí Minh",
                "VN-79", "VN-79-26743", 202L, 20102L, "MAPPED", "2025-07-v1",
                "UNVERIFIED", "GOOGLE_PLACES", "UNKNOWN", "NOT_AVAILABLE",
                null, null, null, null, "ChIJ-keep-place-id", "GOOGLE_PLACES", false
        );
        when(checkoutRepositoryPort.findByIdWithLock(checkoutId)).thenReturn(Optional.of(checkout));
        when(userAddressClientPort.getUserAddress(buyerId, addressId)).thenReturn(Optional.of(purgedExpiredSnapshot));

        assertThatThrownBy(() -> checkoutService.getShippingOptions(buyerId, checkoutId,
                new GetShippingOptionsRequest(null, null, null, null, null, addressId)))
                .isInstanceOf(BusinessException.class)
                .extracting(e -> ((BusinessException) e).getErrorCode())
                .isEqualTo(CommerceErrorCode.COM_INVALID_REQUEST);
        verify(fulfillmentClientPort, never()).getShippingQuotes(any(), any(), any());
    }
}
