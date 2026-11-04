package com.nexus.commerce.domain.model;

import com.nexus.commerce.domain.exception.CommerceErrorCode;
import com.nexus.common.exception.BusinessException;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class CheckoutDomainTest {

    @Test
    @DisplayName("createNew should initialize checkout with STARTED status and 0 amounts")
    void createNew_shouldInitializeCorrectly() {
        UUID cartId = UUID.randomUUID();
        UUID userId = UUID.randomUUID();
        Instant expiresAt = Instant.now().plus(15, ChronoUnit.MINUTES);

        Checkout checkout = Checkout.createNew(cartId, userId, "idemp-key-1", expiresAt);

        assertThat(checkout.getCheckoutId()).isNotNull();
        assertThat(checkout.getCartId()).isEqualTo(cartId);
        assertThat(checkout.getUserId()).isEqualTo(userId);
        assertThat(checkout.getIdempotencyKey()).isEqualTo("idemp-key-1");
        assertThat(checkout.getStatus()).isEqualTo(CheckoutStatus.STARTED);
        assertThat(checkout.getCurrency()).isEqualTo("VND");
        assertThat(checkout.getSubtotal()).isEqualByComparingTo(BigDecimal.ZERO);
        assertThat(checkout.getTotalAmount()).isEqualByComparingTo(BigDecimal.ZERO);
        assertThat(checkout.getItems()).isEmpty();
        assertThat(checkout.isOpen()).isTrue();
        assertThat(checkout.isExpired()).isFalse();
        assertThat(checkout.canPlaceOrder()).isTrue();
    }

    @Test
    @DisplayName("addItem should add items and recalculate totals accurately")
    void addItem_shouldCalculateTotals() {
        Checkout checkout = Checkout.createNew(
                UUID.randomUUID(),
                UUID.randomUUID(),
                "idemp-2",
                Instant.now().plus(15, ChronoUnit.MINUTES)
        );

        CheckoutItem item1 = CheckoutItem.create(
                checkout.getCheckoutId(),
                UUID.randomUUID(),
                UUID.randomUUID(),
                UUID.randomUUID(),
                "Product A",
                "SKU-A",
                "Variant A",
                2,
                BigDecimal.valueOf(100000)
        );

        CheckoutItem item2 = CheckoutItem.create(
                checkout.getCheckoutId(),
                UUID.randomUUID(),
                UUID.randomUUID(),
                UUID.randomUUID(),
                "Product B",
                "SKU-B",
                "Variant B",
                1,
                BigDecimal.valueOf(50000)
        );

        checkout.addItem(item1);
        checkout.addItem(item2);

        assertThat(checkout.getItems()).hasSize(2);
        // subtotal = 2*100000 + 1*50000 = 250000
        assertThat(checkout.getSubtotal()).isEqualByComparingTo(BigDecimal.valueOf(250000));
        assertThat(checkout.getTotalAmount()).isEqualByComparingTo(BigDecimal.valueOf(250000));

        // Now set shipping and discount
        checkout.setShippingFee(BigDecimal.valueOf(30000));
        checkout.setDiscountAmount(BigDecimal.valueOf(20000));
        checkout.recalculateTotals();

        // total = 250000 + 30000 - 20000 = 260000
        assertThat(checkout.getTotalAmount()).isEqualByComparingTo(BigDecimal.valueOf(260000));
    }

    @Test
    @DisplayName("confirmShipping should update carrier, shippingFee, address, transition to CONFIRMED and recalculate total")
    void confirmShipping_shouldTransitionToConfirmedAndRecalculate() {
        Checkout checkout = Checkout.createNew(
                UUID.randomUUID(),
                UUID.randomUUID(),
                "idemp-confirm-1",
                Instant.now().plus(15, ChronoUnit.MINUTES)
        );

        CheckoutItem item = CheckoutItem.create(
                checkout.getCheckoutId(),
                UUID.randomUUID(),
                UUID.randomUUID(),
                UUID.randomUUID(),
                "Product A",
                "SKU-A",
                "Variant A",
                1,
                BigDecimal.valueOf(200000)
        );
        checkout.addItem(item);
        assertThat(checkout.getStatus()).isEqualTo(CheckoutStatus.STARTED);
        assertThat(checkout.getTotalAmount()).isEqualByComparingTo(BigDecimal.valueOf(200000));

        Instant eta = Instant.now().plus(3, ChronoUnit.DAYS);
        String addressJson = "{\"fullName\":\"Mai Văn Khánh\",\"street\":\"123 Nguyễn Trãi\"}";

        checkout.confirmShipping("GHN", "STANDARD", eta, BigDecimal.valueOf(25000), addressJson);

        assertThat(checkout.getStatus()).isEqualTo(CheckoutStatus.CONFIRMED);
        assertThat(checkout.getCarrierCode()).isEqualTo("GHN");
        assertThat(checkout.getCarrierServiceCode()).isEqualTo("STANDARD");
        assertThat(checkout.getEstimatedDeliveryAt()).isEqualTo(eta);
        assertThat(checkout.getShippingFee()).isEqualByComparingTo(BigDecimal.valueOf(25000));
        assertThat(checkout.getShippingAddress()).isEqualTo(addressJson);
        // subtotal (200000) + shippingFee (25000) = 225000
        assertThat(checkout.getTotalAmount()).isEqualByComparingTo(BigDecimal.valueOf(225000));
    }

    @Test
    @DisplayName("confirmShipping with quoteId and carrierCost should update snapshot and recalculate total")
    void confirmShipping_withQuoteIdAndCarrierCost_shouldUpdateSnapshot() {
        Checkout checkout = Checkout.createNew(
                UUID.randomUUID(),
                UUID.randomUUID(),
                "idemp-confirm-quote",
                Instant.now().plus(15, ChronoUnit.MINUTES)
        );

        CheckoutItem item = CheckoutItem.create(
                checkout.getCheckoutId(),
                UUID.randomUUID(),
                UUID.randomUUID(),
                UUID.randomUUID(),
                "Product A",
                "SKU-A",
                "Variant A",
                1,
                BigDecimal.valueOf(150000)
        );
        checkout.addItem(item);

        Instant eta = Instant.now().plus(2, ChronoUnit.DAYS);
        String addressJson = "{\"fullName\":\"Trần Văn B\",\"street\":\"456 Lê Lợi\"}";

        checkout.confirmShipping(
                "QUOTE-XYZ-789",
                "GHTK",
                "EXPRESS",
                BigDecimal.valueOf(35000),
                eta,
                BigDecimal.valueOf(35000),
                addressJson
        );

        assertThat(checkout.getStatus()).isEqualTo(CheckoutStatus.CONFIRMED);
        assertThat(checkout.getShippingQuoteId()).isEqualTo("QUOTE-XYZ-789");
        assertThat(checkout.getCarrierCode()).isEqualTo("GHTK");
        assertThat(checkout.getCarrierServiceCode()).isEqualTo("EXPRESS");
        assertThat(checkout.getCarrierCost()).isEqualByComparingTo(BigDecimal.valueOf(35000));
        assertThat(checkout.getShippingFee()).isEqualByComparingTo(BigDecimal.valueOf(35000));
        assertThat(checkout.getEstimatedDeliveryAt()).isEqualTo(eta);
        assertThat(checkout.getShippingAddress()).isEqualTo(addressJson);
        assertThat(checkout.getTotalAmount()).isEqualByComparingTo(BigDecimal.valueOf(185000));
    }

    @Test
    @DisplayName("isExpired should return true when expiresAt is in the past")
    void isExpired_shouldDetectExpiredSession() {
        Checkout checkout = Checkout.createNew(
                UUID.randomUUID(),
                UUID.randomUUID(),
                "idemp-3",
                Instant.now().minus(5, ChronoUnit.MINUTES)
        );

        assertThat(checkout.isExpired()).isTrue();
        assertThat(checkout.canPlaceOrder()).isFalse();
    }

    @Test
    @DisplayName("markCompleted and markExpired should update status and timestamps")
    void statusTransitions_shouldWork() {
        Checkout checkout = Checkout.createNew(
                UUID.randomUUID(),
                UUID.randomUUID(),
                "idemp-4",
                Instant.now().plus(15, ChronoUnit.MINUTES)
        );

        checkout.markCompleted();
        assertThat(checkout.getStatus()).isEqualTo(CheckoutStatus.COMPLETED);
        assertThat(checkout.isOpen()).isFalse();
        assertThat(checkout.canPlaceOrder()).isFalse();

        // COMPLETED checkout is terminal and must not be overwritten to EXPIRED
        checkout.markExpired();
        assertThat(checkout.getStatus()).isEqualTo(CheckoutStatus.COMPLETED);

        Checkout openCheckout = Checkout.createNew(
                UUID.randomUUID(),
                UUID.randomUUID(),
                "idemp-5",
                Instant.now().plus(15, ChronoUnit.MINUTES)
        );
        openCheckout.markExpired();
        assertThat(openCheckout.getStatus()).isEqualTo(CheckoutStatus.EXPIRED);

        Checkout openCheckout2 = Checkout.createNew(
                UUID.randomUUID(),
                UUID.randomUUID(),
                "idemp-6",
                Instant.now().plus(15, ChronoUnit.MINUTES)
        );
        openCheckout2.markCancelled();
        assertThat(openCheckout2.getStatus()).isEqualTo(CheckoutStatus.CANCELLED);
    }

    @Test
    @DisplayName("CheckoutItem.create should reject zero or negative quantity")
    void checkoutItem_shouldValidateQuantity() {
        assertThatThrownBy(() -> CheckoutItem.create(
                UUID.randomUUID(),
                UUID.randomUUID(),
                UUID.randomUUID(),
                UUID.randomUUID(),
                "Product",
                "SKU",
                "Variant",
                0,
                BigDecimal.valueOf(10000)
        )).isInstanceOf(BusinessException.class)
                .hasFieldOrPropertyWithValue("errorCode", CommerceErrorCode.INVALID_QUANTITY);

        assertThatThrownBy(() -> CheckoutItem.create(
                UUID.randomUUID(),
                UUID.randomUUID(),
                UUID.randomUUID(),
                UUID.randomUUID(),
                "Product",
                "SKU",
                "Variant",
                -1,
                BigDecimal.valueOf(10000)
        )).isInstanceOf(BusinessException.class)
                .hasFieldOrPropertyWithValue("errorCode", CommerceErrorCode.INVALID_QUANTITY);
    }

    @Test
    @DisplayName("CheckoutItem.create should reject null or negative unit price")
    void checkoutItem_shouldValidateUnitPrice() {
        assertThatThrownBy(() -> CheckoutItem.create(
                UUID.randomUUID(),
                UUID.randomUUID(),
                UUID.randomUUID(),
                UUID.randomUUID(),
                "Product",
                "SKU",
                "Variant",
                1,
                null
        )).isInstanceOf(IllegalArgumentException.class);

        assertThatThrownBy(() -> CheckoutItem.create(
                UUID.randomUUID(),
                UUID.randomUUID(),
                UUID.randomUUID(),
                UUID.randomUUID(),
                "Product",
                "SKU",
                "Variant",
                1,
                BigDecimal.valueOf(-10)
        )).isInstanceOf(IllegalArgumentException.class);
    }
}
