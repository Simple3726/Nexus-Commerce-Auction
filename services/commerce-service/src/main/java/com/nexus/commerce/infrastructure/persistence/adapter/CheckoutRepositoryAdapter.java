package com.nexus.commerce.infrastructure.persistence.adapter;

import com.nexus.commerce.application.port.out.CheckoutRepositoryPort;
import com.nexus.commerce.domain.model.Checkout;
import com.nexus.commerce.domain.model.CheckoutItem;
import com.nexus.commerce.domain.model.CheckoutStatus;
import com.nexus.commerce.infrastructure.persistence.entity.CheckoutItemJpaEntity;
import com.nexus.commerce.infrastructure.persistence.entity.CheckoutJpaEntity;
import com.nexus.commerce.infrastructure.persistence.repository.CheckoutSpringDataRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.*;
import java.util.function.Function;
import java.util.stream.Collectors;

@Component
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class CheckoutRepositoryAdapter implements CheckoutRepositoryPort {

    private final CheckoutSpringDataRepository checkoutRepository;

    @Override
    @Transactional
    public Checkout save(Checkout domainCheckout) {
        CheckoutJpaEntity entity = checkoutRepository.findById(domainCheckout.getCheckoutId())
                .orElseGet(CheckoutJpaEntity::new);

        entity.setCheckoutId(domainCheckout.getCheckoutId());
        entity.setCartId(domainCheckout.getCartId());
        entity.setUserId(domainCheckout.getUserId());
        entity.setCouponId(domainCheckout.getCouponId());
        entity.setIdempotencyKey(domainCheckout.getIdempotencyKey());
        entity.setStatus(domainCheckout.getStatus());
        entity.setExpiresAt(domainCheckout.getExpiresAt());
        entity.setCurrency(domainCheckout.getCurrency() != null ? domainCheckout.getCurrency() : "VND");
        entity.setSubtotal(domainCheckout.getSubtotal());
        entity.setTaxAmount(domainCheckout.getTaxAmount());
        entity.setDiscountAmount(domainCheckout.getDiscountAmount());
        entity.setShippingFee(domainCheckout.getShippingFee());
        entity.setTotalAmount(domainCheckout.getTotalAmount());
        entity.setShippingAddress(domainCheckout.getShippingAddress());
        entity.setPaymentMethod(domainCheckout.getPaymentMethod());
        entity.setShippingQuoteId(domainCheckout.getShippingQuoteId());
        entity.setCarrierCode(domainCheckout.getCarrierCode());
        entity.setCarrierServiceCode(domainCheckout.getCarrierServiceCode());
        entity.setCarrierCost(domainCheckout.getCarrierCost());
        entity.setEstimatedDeliveryAt(domainCheckout.getEstimatedDeliveryAt());
        entity.setInventoryReservationRef(domainCheckout.getInventoryReservationRef());
        entity.setAvailableShippingQuotes(domainCheckout.getAvailableShippingQuotes());
        entity.setCreatedAt(domainCheckout.getCreatedAt());
        entity.setUpdatedAt(domainCheckout.getUpdatedAt());

        if (entity.getItems() == null) {
            entity.setItems(new ArrayList<>());
        }

        Map<UUID, CheckoutItemJpaEntity> existingItemsMap = entity.getItems().stream()
                .collect(Collectors.toMap(CheckoutItemJpaEntity::getCheckoutItemId, Function.identity()));

        Set<UUID> domainItemIds = new HashSet<>();
        if (domainCheckout.getItems() != null) {
            for (CheckoutItem domainItem : domainCheckout.getItems()) {
                domainItemIds.add(domainItem.getCheckoutItemId());
                CheckoutItemJpaEntity itemEntity = existingItemsMap.get(domainItem.getCheckoutItemId());
                if (itemEntity == null) {
                    itemEntity = CheckoutItemJpaEntity.builder()
                            .checkoutItemId(domainItem.getCheckoutItemId())
                            .checkout(entity)
                            .productId(domainItem.getProductId())
                            .skuId(domainItem.getSkuId())
                            .sellerId(domainItem.getSellerId())
                            .productName(domainItem.getProductName())
                            .skuCode(domainItem.getSkuCode())
                            .variantName(domainItem.getVariantName())
                            .quantity(domainItem.getQuantity())
                            .unitPrice(domainItem.getUnitPrice())
                            .subtotal(domainItem.getSubtotal())
                            .build();
                    entity.getItems().add(itemEntity);
                } else {
                    itemEntity.setQuantity(domainItem.getQuantity());
                    itemEntity.setUnitPrice(domainItem.getUnitPrice());
                    itemEntity.setSubtotal(domainItem.getSubtotal());
                    itemEntity.setProductName(domainItem.getProductName());
                    itemEntity.setSkuCode(domainItem.getSkuCode());
                    itemEntity.setVariantName(domainItem.getVariantName());
                }
            }
        }

        // Remove items no longer in domain
        entity.getItems().removeIf(item -> !domainItemIds.contains(item.getCheckoutItemId()));

        CheckoutJpaEntity saved = checkoutRepository.save(entity);
        return toDomain(saved);
    }

    @Override
    @Transactional
    public Checkout saveAndFlush(Checkout domainCheckout) {
        Checkout saved = save(domainCheckout);
        checkoutRepository.flush();
        return saved;
    }

    @Override
    public Optional<Checkout> findById(UUID checkoutId) {
        return checkoutRepository.findById(checkoutId).map(this::toDomain);
    }

    @Override
    public Optional<Checkout> findByIdWithLock(UUID checkoutId) {
        return checkoutRepository.findByIdWithLock(checkoutId).map(this::toDomain);
    }

    @Override
    public Optional<Checkout> findOpenByCartId(UUID cartId) {
        return checkoutRepository.findByCartIdAndStatusInOrderByCreatedAtDesc(cartId, List.of(CheckoutStatus.STARTED, CheckoutStatus.CONFIRMED))
                .stream()
                .findFirst()
                .map(this::toDomain);
    }

    @Override
    public Optional<Checkout> findByIdempotencyKey(String idempotencyKey) {
        return checkoutRepository.findByIdempotencyKey(idempotencyKey).map(this::toDomain);
    }

    @Override
    @Transactional
    public boolean markExpiredIfOpen(UUID checkoutId, Instant now) {
        int updated = checkoutRepository.markExpiredIfOpenAndPastDeadline(
                checkoutId,
                CheckoutStatus.EXPIRED,
                List.of(CheckoutStatus.STARTED, CheckoutStatus.CONFIRMED),
                now
        );
        return updated > 0;
    }

    private Checkout toDomain(CheckoutJpaEntity entity) {
        List<CheckoutItem> domainItems = entity.getItems() != null
                ? entity.getItems().stream()
                .map(i -> CheckoutItem.builder()
                        .checkoutItemId(i.getCheckoutItemId())
                        .checkoutId(entity.getCheckoutId())
                        .productId(i.getProductId())
                        .skuId(i.getSkuId())
                        .sellerId(i.getSellerId())
                        .productName(i.getProductName())
                        .skuCode(i.getSkuCode())
                        .variantName(i.getVariantName())
                        .quantity(i.getQuantity())
                        .unitPrice(i.getUnitPrice())
                        .subtotal(i.getSubtotal())
                        .build())
                .collect(Collectors.toCollection(ArrayList::new))
                : new ArrayList<>();

        return Checkout.builder()
                .checkoutId(entity.getCheckoutId())
                .cartId(entity.getCartId())
                .userId(entity.getUserId())
                .couponId(entity.getCouponId())
                .idempotencyKey(entity.getIdempotencyKey())
                .status(entity.getStatus())
                .expiresAt(entity.getExpiresAt())
                .currency(entity.getCurrency())
                .subtotal(entity.getSubtotal())
                .taxAmount(entity.getTaxAmount())
                .discountAmount(entity.getDiscountAmount())
                .shippingFee(entity.getShippingFee())
                .totalAmount(entity.getTotalAmount())
                .shippingAddress(entity.getShippingAddress())
                .paymentMethod(entity.getPaymentMethod())
                .shippingQuoteId(entity.getShippingQuoteId())
                .carrierCode(entity.getCarrierCode())
                .carrierServiceCode(entity.getCarrierServiceCode())
                .carrierCost(entity.getCarrierCost())
                .estimatedDeliveryAt(entity.getEstimatedDeliveryAt())
                .inventoryReservationRef(entity.getInventoryReservationRef())
                .availableShippingQuotes(entity.getAvailableShippingQuotes())
                .createdAt(entity.getCreatedAt())
                .updatedAt(entity.getUpdatedAt())
                .items(domainItems)
                .build();
    }
}

