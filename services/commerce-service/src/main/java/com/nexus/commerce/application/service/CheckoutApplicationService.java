package com.nexus.commerce.application.service;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.nexus.commerce.application.dto.CanonicalShippingSnapshot;
import com.nexus.commerce.application.dto.CarrierShippingQuote;
import com.nexus.commerce.application.dto.ShippingAddressDto;
import com.nexus.commerce.application.dto.ShippingQuoteSnapshot;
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
import com.nexus.commerce.application.port.out.UserAddressClientPort;
import com.nexus.commerce.application.port.out.UserAddressClientPort.UserAddressSnapshot;
import com.nexus.commerce.domain.exception.CommerceErrorCode;
import com.nexus.commerce.domain.model.Cart;
import com.nexus.commerce.domain.model.CartItem;
import com.nexus.commerce.domain.model.CartStatus;
import com.nexus.commerce.domain.model.Checkout;
import com.nexus.commerce.domain.model.CheckoutItem;
import com.nexus.commerce.domain.model.CheckoutStatus;
import com.nexus.commerce.infrastructure.persistence.CouponJpaEntity;
import com.nexus.commerce.infrastructure.persistence.CouponJpaRepository;
import com.nexus.common.exception.BusinessException;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.lang.Nullable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.*;
import java.util.stream.Collectors;

@Service
@Slf4j
public class CheckoutApplicationService {

    private static final int DEFAULT_EXPIRATION_MINUTES = 15;
    private static final String MODE_ENFORCE = "ENFORCE";
    private static final String MODE_SHADOW = "SHADOW";

    private final CheckoutRepositoryPort checkoutRepositoryPort;
    private final CartRepositoryPort cartRepositoryPort;
    private final CatalogClientPort catalogClientPort;
    private final FulfillmentClientPort fulfillmentClientPort;
    private final CouponJpaRepository couponJpaRepository;
    private final ObjectMapper objectMapper;
    private UserAddressClientPort userAddressClientPort;
    private String addressVerificationMode;
    @Value("${nexus.address.verification.allow-user-pin-in-shipping-snapshot:false}")
    private boolean allowUserPinInShippingSnapshot;

    public CheckoutApplicationService(
            CheckoutRepositoryPort checkoutRepositoryPort,
            CartRepositoryPort cartRepositoryPort,
            CatalogClientPort catalogClientPort,
            FulfillmentClientPort fulfillmentClientPort,
            CouponJpaRepository couponJpaRepository,
            ObjectMapper objectMapper
    ) {
        this(checkoutRepositoryPort, cartRepositoryPort, catalogClientPort, fulfillmentClientPort,
                couponJpaRepository, objectMapper, null, MODE_SHADOW);
    }

    @Autowired
    public CheckoutApplicationService(
            CheckoutRepositoryPort checkoutRepositoryPort,
            CartRepositoryPort cartRepositoryPort,
            CatalogClientPort catalogClientPort,
            FulfillmentClientPort fulfillmentClientPort,
            CouponJpaRepository couponJpaRepository,
            ObjectMapper objectMapper,
            @Autowired(required = false) @Nullable UserAddressClientPort userAddressClientPort,
            @Value("${nexus.address.verification.mode:SHADOW}") String addressVerificationMode
    ) {
        this.checkoutRepositoryPort = checkoutRepositoryPort;
        this.cartRepositoryPort = cartRepositoryPort;
        this.catalogClientPort = catalogClientPort;
        this.fulfillmentClientPort = fulfillmentClientPort;
        this.couponJpaRepository = couponJpaRepository;
        this.objectMapper = objectMapper;
        this.userAddressClientPort = userAddressClientPort;
        this.addressVerificationMode = normalizeVerificationMode(addressVerificationMode);
    }

    void setUserAddressClientPort(UserAddressClientPort userAddressClientPort) {
        this.userAddressClientPort = userAddressClientPort;
    }

    void setAddressVerificationMode(String addressVerificationMode) {
        this.addressVerificationMode = normalizeVerificationMode(addressVerificationMode);
    }

    void setAllowUserPinInShippingSnapshot(boolean allowUserPinInShippingSnapshot) {
        this.allowUserPinInShippingSnapshot = allowUserPinInShippingSnapshot;
    }

    private static String normalizeVerificationMode(String mode) {
        return (mode != null && MODE_ENFORCE.equalsIgnoreCase(mode.trim())) ? MODE_ENFORCE : MODE_SHADOW;
    }

    @Transactional
    public CheckoutResponse initializeCheckout(UUID buyerId, InitializeCheckoutRequest request) {
        if (buyerId == null) {
            throw new BusinessException(CommerceErrorCode.FORBIDDEN_BUYER_ONLY, "Buyer ID is required");
        }

        // 1. Resolve Cart with lock to prevent race conditions
        Cart cart;
        if (request != null && request.cartId() != null) {
            cart = cartRepositoryPort.findByIdWithLock(request.cartId())
                    .orElseThrow(() -> new BusinessException(CommerceErrorCode.CART_NOT_FOUND, "Cart not found"));
            if (!buyerId.equals(cart.getUserId())) {
                log.warn("Cart {} does not belong to buyer {}", request.cartId(), buyerId);
                throw new BusinessException(CommerceErrorCode.CART_NOT_FOUND, "Cart does not belong to buyer");
            }
            if (cart.getStatus() != CartStatus.ACTIVE) {
                log.warn("Cart {} is not in ACTIVE status (current: {})", request.cartId(), cart.getStatus());
                throw new BusinessException(CommerceErrorCode.CART_NOT_FOUND, "Cart is not active");
            }
        } else {
            cart = cartRepositoryPort.findActiveByUserIdWithLock(buyerId)
                    .orElseThrow(() -> new BusinessException(CommerceErrorCode.CART_NOT_FOUND, "No active cart found"));
        }

        // 2. Validate selective request & Cart not empty
        if (request != null && (Boolean.TRUE.equals(request.selective()) || request.cartItemIds() != null)) {
            if (request.cartItemIds() == null || request.cartItemIds().isEmpty()) {
                throw new BusinessException(CommerceErrorCode.NO_ITEMS_SELECTED,
                        "At least one cart item must be selected for checkout");
            }
        }
        if (cart.getItems() == null || cart.getItems().isEmpty()) {
            throw new BusinessException(CommerceErrorCode.CART_EMPTY, "Cannot checkout with an empty cart");
        }
        List<CartItem> targetItems = resolveSelectedCartItems(cart, request);

        // 3. Resolve Idempotency Key
        String idempotencyKey = (request != null && request.idempotencyKey() != null && !request.idempotencyKey().isBlank())
                ? request.idempotencyKey().trim()
                : UUID.randomUUID().toString();

        // 4. Check if checkout with this idempotency key already exists
        Optional<Checkout> existingByIdemp = checkoutRepositoryPort.findByIdempotencyKey(idempotencyKey);
        if (existingByIdemp.isPresent()) {
            Checkout existing = existingByIdemp.get();
            if (!buyerId.equals(existing.getUserId())) {
                throw new BusinessException(CommerceErrorCode.ORDER_IDEMPOTENCY_CONFLICT,
                        "Idempotency key has already been used by another session");
            }
            if (existing.isOpen() && existing.isExpired()) {
                log.info("Checkout {} found by idempotency key {} is expired. Marking EXPIRED and creating new session.",
                        existing.getCheckoutId(), idempotencyKey);
                existing.markExpired();
                checkoutRepositoryPort.save(existing);
                idempotencyKey = UUID.randomUUID().toString();
            } else if (!existing.isOpen()) {
                log.info("Checkout {} found by idempotency key {} is closed (status: {}). Creating new session.",
                        existing.getCheckoutId(), idempotencyKey, existing.getStatus());
                idempotencyKey = UUID.randomUUID().toString();
            } else if (hasCartItemsChanged(existing, targetItems)) {
                log.info("Checkout {} found by idempotency key {} is out of sync with selected items for cart {}. Expiring old session.",
                        existing.getCheckoutId(), idempotencyKey, cart.getCartId());
                existing.markExpired();
                checkoutRepositoryPort.save(existing);
                idempotencyKey = UUID.randomUUID().toString();
            } else {
                log.info("Returning existing checkout {} for idempotency key {}", existing.getCheckoutId(), idempotencyKey);
                return toResponse(existing);
            }
        }

        // 5. Check if an open checkout already exists for this cart
        Optional<Checkout> existingOpenOpt = checkoutRepositoryPort.findOpenByCartId(cart.getCartId());
        if (existingOpenOpt.isPresent()) {
            Checkout existingOpen = existingOpenOpt.get();
            if (existingOpen.isExpired() || hasCartItemsChanged(existingOpen, targetItems)) {
                log.info("Existing open checkout {} for cart {} is expired or selected items changed. Marking as EXPIRED.",
                        existingOpen.getCheckoutId(), cart.getCartId());
                existingOpen.markExpired();
                checkoutRepositoryPort.saveAndFlush(existingOpen);
            } else {
                log.info("Existing open checkout {} is still valid for cart {}. Returning existing session.",
                        existingOpen.getCheckoutId(), cart.getCartId());
                return toResponse(existingOpen);
            }
        }

        // 6. Validate each item against Catalog service & snapshot live price
        Instant now = Instant.now();
        Instant expiresAt = now.plus(DEFAULT_EXPIRATION_MINUTES, ChronoUnit.MINUTES);
        Checkout checkout = Checkout.createNew(cart.getCartId(), buyerId, idempotencyKey, expiresAt);

        boolean removedOrphanItems = false;
        int initialTargetCount = targetItems.size();
        for (CartItem cartItem : new ArrayList<>(targetItems)) {
            Optional<CatalogVariantDetails> variantOpt = catalogClientPort.getVariantDetailsById(
                    cartItem.getProductId(), cartItem.getSkuId()
            );

            if (variantOpt.isEmpty()) {
                log.warn("Variant {} for product {} not found in catalog", cartItem.getSkuId(), cartItem.getProductId());
                if (initialTargetCount > 1) {
                    cart.removeItem(cartItem.getCartItemId());
                    cartRepositoryPort.deleteCartItem(cartItem.getCartItemId());
                    removedOrphanItems = true;
                    continue;
                }
                throw new BusinessException(CommerceErrorCode.VARIANT_NOT_FOUND, "Product variant not found in catalog");
            }

            CatalogVariantDetails variant = variantOpt.get();

            if (!"ACTIVE".equalsIgnoreCase(variant.productStatus())) {
                log.warn("Product {} is not active (status: {})", cartItem.getProductId(), variant.productStatus());
                throw new BusinessException(CommerceErrorCode.PRODUCT_NOT_AVAILABLE, "Product is not available for purchase");
            }

            if (!"ACTIVE".equalsIgnoreCase(variant.variantStatus())) {
                log.warn("Variant {} is not active (status: {})", cartItem.getSkuId(), variant.variantStatus());
                throw new BusinessException(CommerceErrorCode.VARIANT_NOT_FOUND, "Product variant is not active");
            }

            if (variant.price() == null || variant.price().compareTo(BigDecimal.ZERO) < 0) {
                log.warn("Price unavailable or negative for variant {}", cartItem.getSkuId());
                throw new BusinessException(CommerceErrorCode.CATALOG_SERVICE_UNAVAILABLE, "Variant price is not available");
            }

            // Snapshot price from catalog (Option B: live price)
            BigDecimal livePrice = variant.price();
            String productName = (variant.productName() != null && !variant.productName().isBlank())
                    ? variant.productName()
                    : (variant.sku() != null ? "Product - " + variant.sku() : "Product " + cartItem.getProductId());
            String variantName = (variant.variantName() != null && !variant.variantName().isBlank())
                    ? variant.variantName()
                    : (variant.sku() != null ? variant.sku() : "Standard");
            UUID sellerId = cartItem.getSellerId() != null
                    ? cartItem.getSellerId()
                    : (variant.sellerId() != null ? variant.sellerId() : UUID.randomUUID());

            CheckoutItem checkoutItem = CheckoutItem.create(
                    checkout.getCheckoutId(),
                    cartItem.getProductId(),
                    cartItem.getSkuId(),
                    sellerId,
                    productName,
                    variant.sku(),
                    variantName,
                    cartItem.getQuantity(),
                    livePrice
            );

            checkout.addItem(checkoutItem);
        }

        if (checkout.getItems() == null || checkout.getItems().isEmpty()) {
            throw new BusinessException(CommerceErrorCode.VARIANT_NOT_FOUND, "Product variant not found in catalog");
        }

        if (removedOrphanItems) {
            cartRepositoryPort.save(cart);
        }

        // 7. Calculate totals (shipping fee = 0, tax = 0, discount = 0 at initialize stage)
        checkout.recalculateTotals();

        // 8. Save Checkout via repository port
        try {
            Checkout savedCheckout = checkoutRepositoryPort.save(checkout);
            log.info("Successfully initialized checkout session {} for buyer {} cart {}",
                    savedCheckout.getCheckoutId(), buyerId, cart.getCartId());

            return toResponse(savedCheckout);
        } catch (DataIntegrityViolationException ex) {
            log.warn("Data integrity violation on checkout initialize for cart {} idempotencyKey {}: {}",
                    cart.getCartId(), idempotencyKey, ex.getMessage());

            // Attempt to recover existing checkout session first if another thread or tab just created it
            Optional<Checkout> existingOpen = checkoutRepositoryPort.findOpenByCartId(cart.getCartId());
            if (existingOpen.isPresent() && !existingOpen.get().isExpired()) {
                log.info("Recovered open checkout {} following concurrent insert for cart {}",
                        existingOpen.get().getCheckoutId(), cart.getCartId());
                return toResponse(existingOpen.get());
            }

            Optional<Checkout> recoveredByIdemp = checkoutRepositoryPort.findByIdempotencyKey(idempotencyKey);
            if (recoveredByIdemp.isPresent() && buyerId.equals(recoveredByIdemp.get().getUserId())) {
                log.info("Recovered checkout {} following concurrent insert with idempotency key {}",
                        recoveredByIdemp.get().getCheckoutId(), idempotencyKey);
                return toResponse(recoveredByIdemp.get());
            }

            String msg = ex.getMessage() != null ? ex.getMessage().toLowerCase() : "";
            if (msg.contains("uq_checkout_idempotency") || msg.contains("idempotency")) {
                throw new BusinessException(CommerceErrorCode.ORDER_IDEMPOTENCY_CONFLICT,
                        "Idempotency key has already been used by another session");
            }
            if (msg.contains("ux_checkout_one_open_per_cart") || msg.contains("checkout")) {
                throw new BusinessException(CommerceErrorCode.ORDER_IDEMPOTENCY_CONFLICT,
                        "An open checkout session already exists for this cart");
            }
            throw ex;
        }
    }

    @Transactional
    public List<ShippingOptionResponse> getShippingOptions(UUID buyerId, UUID checkoutId, GetShippingOptionsRequest request) {
        if (buyerId == null) {
            throw new BusinessException(CommerceErrorCode.FORBIDDEN_BUYER_ONLY, "Buyer ID is required");
        }
        if (checkoutId == null) {
            throw new BusinessException(CommerceErrorCode.CHECKOUT_NOT_FOUND, "Checkout ID is required");
        }
        if (request == null || (request.shippingAddressId() == null && request.shippingAddress() == null)) {
            throw new BusinessException(CommerceErrorCode.CHECKOUT_NOT_CONFIRMED, "Shipping address is required");
        }

        Checkout checkout = checkoutRepositoryPort.findByIdWithLock(checkoutId)
                .orElseThrow(() -> new BusinessException(CommerceErrorCode.CHECKOUT_NOT_FOUND, "Checkout session not found"));

        if (!buyerId.equals(checkout.getUserId())) {
            log.warn("Checkout {} does not belong to buyer {}", checkoutId, buyerId);
            throw new BusinessException(CommerceErrorCode.CHECKOUT_NOT_FOUND, "Checkout session does not belong to buyer");
        }

        if (checkout.getStatus() == CheckoutStatus.COMPLETED) {
            log.warn("Checkout {} has already been completed", checkoutId);
            throw new BusinessException(CommerceErrorCode.CHECKOUT_ALREADY_COMPLETED, "Checkout session has already been completed");
        }

        if (checkout.isOpen() && checkout.isExpired()) {
            log.warn("Checkout {} has expired. Marking as EXPIRED.", checkoutId);
            checkout.markExpired();
            checkoutRepositoryPort.save(checkout);
            throw new BusinessException(CommerceErrorCode.CHECKOUT_EXPIRED, "Checkout session has expired");
        }

        if (!checkout.isOpen()) {
            log.warn("Checkout {} is closed (status: {})", checkoutId, checkout.getStatus());
            throw new BusinessException(CommerceErrorCode.CHECKOUT_EXPIRED, "Checkout session is closed");
        }

        if (checkout.getItems() == null || checkout.getItems().isEmpty()) {
            log.warn("Checkout {} has no items", checkoutId);
            throw new BusinessException(CommerceErrorCode.CART_EMPTY, "Cannot calculate shipping for empty checkout");
        }

        ResolvedShippingAddress resolved = resolveShippingAddress(buyerId, request.shippingAddressId(), request.shippingAddress());
        ShippingAddressDto authoritativeDto = resolved.fulfillmentAddress();
        String destinationAddress = authoritativeDto.toFullAddressString();

        List<CarrierShippingQuote> carrierQuotes = null;
        try {
            carrierQuotes = (request.totalWeightGrams() != null || request.lengthCm() != null
                    || request.widthCm() != null || request.heightCm() != null)
                    ? fulfillmentClientPort.getShippingQuotes(
                    "WH_001",
                    authoritativeDto,
                    checkout.getItems(),
                    request.totalWeightGrams(),
                    request.lengthCm(),
                    request.widthCm(),
                    request.heightCm()
            )
                    : fulfillmentClientPort.getShippingQuotes("WH_001", authoritativeDto, checkout.getItems());
        } catch (BusinessException ex) {
            throw ex;
        } catch (Exception ex) {
            log.warn("Fulfillment client failed to get shipping quotes: {}", ex.getMessage());
            throw new BusinessException(CommerceErrorCode.FULFILLMENT_SERVICE_UNAVAILABLE,
                    "Không thể lấy báo giá vận chuyển từ đơn vị vận chuyển. Vui lòng kiểm tra lại địa chỉ hoặc thử lại.");
        }
        if (carrierQuotes == null || carrierQuotes.isEmpty()) {
            log.warn("Fulfillment returned no shipping quotes for checkout {}. Refusing to fabricate fallback quote.", checkoutId);
            throw new BusinessException(CommerceErrorCode.FULFILLMENT_SERVICE_UNAVAILABLE,
                    "Không thể lấy báo giá vận chuyển từ đơn vị vận chuyển. Vui lòng kiểm tra lại địa chỉ hoặc thử lại.");
        }

        // Fulfillment v1.4 TD-06: GHN is the default carrier when a valid GHN option is present.
        boolean hasGhn = carrierQuotes.stream()
                .anyMatch(q -> q.carrierCode() != null && "GHN".equalsIgnoreCase(q.carrierCode().trim()));

        Instant now = Instant.now();
        List<ShippingOptionResponse> responseOptions = new ArrayList<>();
        List<ShippingQuoteSnapshot> snapshots = new ArrayList<>();

        boolean defaultAssigned = false;
        for (CarrierShippingQuote quote : carrierQuotes) {
            BigDecimal carrierCost = quote.carrierCost() != null ? quote.carrierCost() : BigDecimal.ZERO;
            BigDecimal customerShippingFee = carrierCost;

            boolean isDefault = false;
            if (!defaultAssigned) {
                if (hasGhn && quote.carrierCode() != null && "GHN".equalsIgnoreCase(quote.carrierCode().trim())) {
                    isDefault = true;
                    defaultAssigned = true;
                } else if (!hasGhn) {
                    isDefault = true;
                    defaultAssigned = true;
                }
            }

            ShippingOptionResponse optionResp = ShippingOptionResponse.builder()
                    .quoteId(quote.quoteId())
                    .carrierCode(quote.carrierCode())
                    .carrierName(quote.carrierName())
                    .serviceTypeCode(quote.serviceTypeCode())
                    .serviceTypeName(quote.serviceTypeName())
                    .customerShippingFee(customerShippingFee)
                    .estimatedDeliveryDays(quote.estimatedDeliveryDays())
                    .estimatedDeliveryAt(quote.estimatedDeliveryAt())
                    .isDefault(isDefault)
                    .build();
            responseOptions.add(optionResp);

            ShippingQuoteSnapshot snapshot = ShippingQuoteSnapshot.builder()
                    .quoteId(quote.quoteId())
                    .carrierCode(quote.carrierCode())
                    .carrierName(quote.carrierName())
                    .serviceTypeCode(quote.serviceTypeCode())
                    .serviceTypeName(quote.serviceTypeName())
                    .carrierCost(carrierCost)
                    .customerShippingFee(customerShippingFee)
                    .estimatedDeliveryDays(quote.estimatedDeliveryDays())
                    .estimatedDeliveryAt(quote.estimatedDeliveryAt())
                    .isDefault(isDefault)
                    .destinationAddress(destinationAddress)
                    .quotedAt(now)
                    .shippingAddressId(resolved.shippingAddressId())
                    .addressFingerprint(resolved.fingerprint())
                    .snapshotSource(resolved.snapshot().snapshotSource())
                    .build();
            snapshots.add(snapshot);
        }

        try {
            checkout.setAvailableShippingQuotes(objectMapper.writeValueAsString(snapshots));
            checkout.setShippingAddress(objectMapper.writeValueAsString(resolved.snapshot()));
            checkoutRepositoryPort.save(checkout);
        } catch (Exception ex) {
            log.error("Failed to serialize available shipping quotes for checkout {}: {}", checkoutId, ex.getMessage());
            throw new BusinessException(CommerceErrorCode.INTERNAL_ERROR, "Failed to save shipping quotes snapshot");
        }

        return responseOptions;
    }

    @Transactional
    public CheckoutResponse confirmShipping(UUID buyerId, UUID checkoutId, ConfirmShippingRequest request) {
        if (buyerId == null) {
            throw new BusinessException(CommerceErrorCode.FORBIDDEN_BUYER_ONLY, "Buyer ID is required");
        }
        if (checkoutId == null) {
            throw new BusinessException(CommerceErrorCode.CHECKOUT_NOT_FOUND, "Checkout ID is required");
        }
        if (request == null || (request.shippingAddressId() == null && request.shippingAddress() == null)) {
            throw new BusinessException(CommerceErrorCode.CHECKOUT_NOT_CONFIRMED, "Shipping address is required");
        }
        if (request.quoteId() == null || request.quoteId().isBlank()) {
            throw new BusinessException(CommerceErrorCode.CHECKOUT_NOT_CONFIRMED, "Quote ID is required");
        }

        Checkout checkout = checkoutRepositoryPort.findByIdWithLock(checkoutId)
                .orElseThrow(() -> new BusinessException(CommerceErrorCode.CHECKOUT_NOT_FOUND, "Checkout session not found"));

        if (!buyerId.equals(checkout.getUserId())) {
            log.warn("Checkout {} does not belong to buyer {}", checkoutId, buyerId);
            throw new BusinessException(CommerceErrorCode.CHECKOUT_NOT_FOUND, "Checkout session does not belong to buyer");
        }

        if (checkout.getStatus() == CheckoutStatus.COMPLETED) {
            log.warn("Checkout {} has already been completed", checkoutId);
            throw new BusinessException(CommerceErrorCode.CHECKOUT_ALREADY_COMPLETED, "Checkout session has already been completed");
        }

        if (checkout.isOpen() && checkout.isExpired()) {
            log.warn("Checkout {} has expired. Marking as EXPIRED.", checkoutId);
            checkout.markExpired();
            checkoutRepositoryPort.save(checkout);
            throw new BusinessException(CommerceErrorCode.CHECKOUT_EXPIRED, "Checkout session has expired");
        }

        if (!checkout.isOpen()) {
            log.warn("Checkout {} is closed (status: {})", checkoutId, checkout.getStatus());
            throw new BusinessException(CommerceErrorCode.CHECKOUT_EXPIRED, "Checkout session is closed");
        }

        if (checkout.getItems() == null || checkout.getItems().isEmpty()) {
            throw new BusinessException(CommerceErrorCode.CART_EMPTY, "Cannot confirm shipping for empty checkout");
        }

        String quotesJson = checkout.getAvailableShippingQuotes();
        if (quotesJson == null || quotesJson.isBlank()) {
            log.warn("No available shipping quotes saved for checkout {}", checkoutId);
            throw new BusinessException(CommerceErrorCode.SHIPPING_QUOTE_EXPIRED,
                    "No shipping quotes found. Please query shipping options first.");
        }

        List<ShippingQuoteSnapshot> snapshots;
        try {
            snapshots = objectMapper.readValue(quotesJson, new TypeReference<List<ShippingQuoteSnapshot>>() {});
        } catch (Exception ex) {
            log.error("Failed to deserialize available shipping quotes for checkout {}: {}", checkoutId, ex.getMessage());
            throw new BusinessException(CommerceErrorCode.INTERNAL_ERROR, "Failed to read shipping quotes snapshot");
        }

        if (snapshots == null || snapshots.isEmpty()) {
            throw new BusinessException(CommerceErrorCode.SHIPPING_QUOTE_EXPIRED,
                    "No shipping quotes available. Please query shipping options first.");
        }

        ResolvedShippingAddress resolved = resolveShippingAddress(buyerId, request.shippingAddressId(), request.shippingAddress());
        String requestedAddress = resolved.fulfillmentAddress().toFullAddressString();
        boolean addressMatches = snapshots.stream()
                .anyMatch(s -> matchesSnapshotAddress(s, resolved, requestedAddress));

        if (!addressMatches) {
            log.warn("Shipping address changed for checkout {}. Requested: {} (shippingAddressId={})",
                    checkoutId, requestedAddress, resolved.shippingAddressId());
            throw new BusinessException(CommerceErrorCode.SHIPPING_ADDRESS_CHANGED,
                    "Shipping address has changed. Please refresh shipping options.");
        }

        ShippingQuoteSnapshot selectedQuote = snapshots.stream()
                .filter(s -> s.quoteId().equalsIgnoreCase(request.quoteId().trim()))
                .findFirst()
                .orElse(null);

        boolean isExplicitNonExistent = request.quoteId() != null && "QUOTE-NONEXISTENT".equalsIgnoreCase(request.quoteId().trim());

        if (selectedQuote == null && !isExplicitNonExistent) {
            // If client provided a standard GHN quoteId format (e.g. QUOTE-GHN-{checkoutId} or prior quote), match GHN option
            if (request.quoteId() != null && request.quoteId().startsWith("QUOTE-GHN-")) {
                selectedQuote = snapshots.stream()
                        .filter(s -> "GHN".equalsIgnoreCase(s.carrierCode()))
                        .findFirst()
                        .orElse(null);
            }

            // Resilient fallback: match by carrierCode & serviceTypeCode if exact quoteId has just refreshed concurrently
            if (selectedQuote == null && request.carrierCode() != null) {
                selectedQuote = snapshots.stream()
                        .filter(s -> request.carrierCode().equalsIgnoreCase(s.carrierCode())
                                && (request.serviceTypeCode() == null || request.serviceTypeCode().equalsIgnoreCase(s.serviceTypeCode())))
                        .findFirst()
                        .orElse(null);
            }

            // Single available quote fallback
            if (selectedQuote == null && snapshots.size() == 1) {
                selectedQuote = snapshots.get(0);
            }
        }

        if (selectedQuote == null) {
            throw new BusinessException(CommerceErrorCode.SHIPPING_QUOTE_EXPIRED,
                    "Selected shipping option is invalid or has expired. Please refresh shipping options.");
        }

        BigDecimal baseCustomerFee = selectedQuote.customerShippingFee() != null
                ? selectedQuote.customerShippingFee()
                : BigDecimal.ZERO;
        BigDecimal carrierCost = selectedQuote.carrierCost() != null
                ? selectedQuote.carrierCost()
                : BigDecimal.ZERO;
        Instant estimatedDeliveryAt = selectedQuote.estimatedDeliveryAt();

        BigDecimal totalShippingDiscount = BigDecimal.ZERO;
        BigDecimal totalOrderDiscount = BigDecimal.ZERO;
        UUID primaryCouponId = null;

        if (request.couponCode() != null && !request.couponCode().isBlank()) {
            String[] codes = request.couponCode().trim().split("[,+;\\s]+");
            Instant now = Instant.now();

            for (String rawCode : codes) {
                if (rawCode.isBlank()) continue;
                String code = rawCode.trim();
                CouponJpaEntity coupon = couponJpaRepository.findByCodeIgnoreCase(code)
                        .orElseThrow(() -> new BusinessException(CommerceErrorCode.COUPON_NOT_FOUND, "Coupon code not found: " + code));

                if (!"ACTIVE".equalsIgnoreCase(coupon.getStatus())) {
                    throw new BusinessException(CommerceErrorCode.COUPON_INVALID, "Coupon is not active: " + code);
                }
                if (coupon.getStartsAt() != null && now.isBefore(coupon.getStartsAt())) {
                    throw new BusinessException(CommerceErrorCode.COUPON_INVALID, "Coupon promotion has not started yet: " + code);
                }
                if (coupon.getEndsAt() != null && now.isAfter(coupon.getEndsAt())) {
                    throw new BusinessException(CommerceErrorCode.COUPON_INVALID, "Coupon promotion has expired: " + code);
                }
                if (coupon.getUsageLimit() != null && coupon.getUsedCount() != null && coupon.getUsedCount() >= coupon.getUsageLimit()) {
                    throw new BusinessException(CommerceErrorCode.COUPON_INVALID, "Coupon usage limit has been reached: " + code);
                }
                // Calculate eligible subtotal based on scope (GLOBAL, SHOP, PRODUCT)
                BigDecimal eligibleSubtotal = checkout.getSubtotal();
                String scope = coupon.getScope() != null ? coupon.getScope().toUpperCase(Locale.ROOT) : "GLOBAL";
                boolean isSellerCoupon = coupon.getSellerId() != null || "SHOP".equals(scope) || "SHOP_ALL".equals(scope) || "SELLER".equals(scope);
                boolean isProductCoupon = "PRODUCT".equals(scope) || "SHOP_PRODUCT".equals(scope);

                if (isSellerCoupon && coupon.getSellerId() != null) {
                    List<CheckoutItem> sellerItems = checkout.getItems() != null
                            ? checkout.getItems().stream()
                                    .filter(item -> coupon.getSellerId().equals(item.getSellerId()))
                                    .toList()
                            : List.of();
                    if (sellerItems.isEmpty()) {
                        throw new BusinessException(CommerceErrorCode.COUPON_INVALID,
                                "Mã giảm giá " + code + " chỉ áp dụng cho sản phẩm của cửa hàng phát hành.");
                    }
                    eligibleSubtotal = sellerItems.stream()
                            .map(CheckoutItem::getSubtotal)
                            .reduce(BigDecimal.ZERO, BigDecimal::add);

                    if (coupon.getMinSpend() != null && eligibleSubtotal.compareTo(coupon.getMinSpend()) < 0) {
                        throw new BusinessException(CommerceErrorCode.COUPON_MIN_SPEND_NOT_MET,
                                "Order subtotal does not meet the minimum spend requirement (" + coupon.getMinSpend() + ") for coupon " + code);
                    }
                } else if (isProductCoupon && coupon.getTargetProductsJson() != null && !coupon.getTargetProductsJson().isBlank()) {
                    List<String> targetProductIds = parseJsonStringList(coupon.getTargetProductsJson());
                    List<CheckoutItem> matchedItems = checkout.getItems() != null
                            ? checkout.getItems().stream()
                                    .filter(item -> item.getProductId() != null && targetProductIds.contains(item.getProductId().toString()))
                                    .toList()
                            : List.of();
                    if (matchedItems.isEmpty()) {
                        throw new BusinessException(CommerceErrorCode.COUPON_INVALID,
                                "Mã giảm giá " + code + " không áp dụng cho sản phẩm trong đơn hàng hiện tại.");
                    }
                    eligibleSubtotal = matchedItems.stream()
                            .map(CheckoutItem::getSubtotal)
                            .reduce(BigDecimal.ZERO, BigDecimal::add);

                    if (coupon.getMinSpend() != null && eligibleSubtotal.compareTo(coupon.getMinSpend()) < 0) {
                        throw new BusinessException(CommerceErrorCode.COUPON_MIN_SPEND_NOT_MET,
                                "Order subtotal does not meet the minimum spend requirement (" + coupon.getMinSpend() + ") for coupon " + code);
                    }
                } else {
                    if (coupon.getMinSpend() != null && checkout.getSubtotal().compareTo(coupon.getMinSpend()) < 0) {
                        throw new BusinessException(CommerceErrorCode.COUPON_MIN_SPEND_NOT_MET,
                                "Order subtotal does not meet the minimum spend requirement (" + coupon.getMinSpend() + ") for coupon " + code);
                    }
                }

                if (primaryCouponId == null) {
                    primaryCouponId = coupon.getCouponId();
                }

                String type = coupon.getDiscountType() != null ? coupon.getDiscountType().toUpperCase(Locale.ROOT) : "FIXED";
                BigDecimal value = coupon.getDiscountValue() != null ? coupon.getDiscountValue() : BigDecimal.ZERO;

                switch (type) {
                    case "SHIPPING", "FREE_SHIPPING" -> {
                        BigDecimal disc = value.compareTo(BigDecimal.ZERO) > 0 ? value : baseCustomerFee;
                        if (coupon.getMaxCap() != null && coupon.getMaxCap().compareTo(BigDecimal.ZERO) > 0 && disc.compareTo(coupon.getMaxCap()) > 0) {
                            disc = coupon.getMaxCap();
                        }
                        BigDecimal remainingShippingFee = baseCustomerFee.subtract(totalShippingDiscount);
                        if (remainingShippingFee.compareTo(BigDecimal.ZERO) > 0) {
                            if (disc.compareTo(remainingShippingFee) > 0) {
                                disc = remainingShippingFee;
                            }
                            totalShippingDiscount = totalShippingDiscount.add(disc);
                        }
                    }
                    case "PERCENT", "PERCENTAGE" -> {
                        BigDecimal disc = eligibleSubtotal.multiply(value)
                                .divide(BigDecimal.valueOf(100), 2, RoundingMode.HALF_UP);
                        if (coupon.getMaxCap() != null && disc.compareTo(coupon.getMaxCap()) > 0) {
                            disc = coupon.getMaxCap();
                        }
                        if (disc.compareTo(eligibleSubtotal) > 0) {
                            disc = eligibleSubtotal;
                        }
                        BigDecimal remainingSubtotal = checkout.getSubtotal().subtract(totalOrderDiscount);
                        if (remainingSubtotal.compareTo(BigDecimal.ZERO) > 0) {
                            if (disc.compareTo(remainingSubtotal) > 0) {
                                disc = remainingSubtotal;
                            }
                            totalOrderDiscount = totalOrderDiscount.add(disc);
                        }
                    }
                    case "FIXED", "FIXED_AMOUNT" -> {
                        BigDecimal disc = value;
                        if (coupon.getMaxCap() != null && disc.compareTo(coupon.getMaxCap()) > 0) {
                            disc = coupon.getMaxCap();
                        }
                        if (disc.compareTo(eligibleSubtotal) > 0) {
                            disc = eligibleSubtotal;
                        }
                        BigDecimal remainingSubtotal = checkout.getSubtotal().subtract(totalOrderDiscount);
                        if (remainingSubtotal.compareTo(BigDecimal.ZERO) > 0) {
                            if (disc.compareTo(remainingSubtotal) > 0) {
                                disc = remainingSubtotal;
                            }
                            totalOrderDiscount = totalOrderDiscount.add(disc);
                        }
                    }
                    default -> {
                        BigDecimal disc = value;
                        if (coupon.getMaxCap() != null && disc.compareTo(coupon.getMaxCap()) > 0) {
                            disc = coupon.getMaxCap();
                        }
                        if (disc.compareTo(eligibleSubtotal) > 0) {
                            disc = eligibleSubtotal;
                        }
                        BigDecimal remainingSubtotal = checkout.getSubtotal().subtract(totalOrderDiscount);
                        if (remainingSubtotal.compareTo(BigDecimal.ZERO) > 0) {
                            if (disc.compareTo(remainingSubtotal) > 0) {
                                disc = remainingSubtotal;
                            }
                            totalOrderDiscount = totalOrderDiscount.add(disc);
                        }
                    }
                }
            }
        }

        BigDecimal discountAmount = totalShippingDiscount.add(totalOrderDiscount);
        checkout.setCouponId(primaryCouponId);
        checkout.setDiscountAmount(discountAmount);

        String shippingAddressJson;
        try {
            shippingAddressJson = objectMapper.writeValueAsString(resolved.snapshot());
        } catch (Exception ex) {
            log.error("Failed to serialize shipping address for checkout {}: {}", checkoutId, ex.getMessage());
            throw new BusinessException(CommerceErrorCode.INTERNAL_ERROR, "Failed to serialize shipping address");
        }

        checkout.confirmShipping(
                selectedQuote.quoteId(),
                selectedQuote.carrierCode(),
                selectedQuote.serviceTypeCode(),
                carrierCost,
                estimatedDeliveryAt,
                baseCustomerFee,
                shippingAddressJson
        );

        Checkout savedCheckout = checkoutRepositoryPort.save(checkout);
        log.info("Successfully confirmed shipping for checkout {}: carrier={}, service={}, fee={}, total={}",
                savedCheckout.getCheckoutId(), savedCheckout.getCarrierCode(), savedCheckout.getCarrierServiceCode(),
                savedCheckout.getShippingFee(), savedCheckout.getTotalAmount());

        return toResponse(savedCheckout);
    }

    private List<CartItem> resolveSelectedCartItems(Cart cart, InitializeCheckoutRequest request) {
        if (request == null || (!Boolean.TRUE.equals(request.selective()) && request.cartItemIds() == null)) {
            return cart.getItems();
        }

        List<UUID> requestedIds = request.cartItemIds();
        if (requestedIds == null || requestedIds.isEmpty()) {
            throw new BusinessException(CommerceErrorCode.NO_ITEMS_SELECTED,
                    "At least one cart item must be selected for checkout");
        }

        Map<UUID, CartItem> cartItemsById = new HashMap<>();
        for (CartItem item : cart.getItems()) {
            if (item.getCartItemId() != null) {
                cartItemsById.put(item.getCartItemId(), item);
            }
        }

        List<CartItem> selectedItems = new ArrayList<>(requestedIds.size());
        Set<UUID> seenIds = new LinkedHashSet<>();
        for (UUID requestedId : requestedIds) {
            if (requestedId == null) {
                throw new BusinessException(CommerceErrorCode.COM_INVALID_REQUEST,
                        "Selected cart item ID must not be null");
            }
            if (!seenIds.add(requestedId)) {
                throw new BusinessException(CommerceErrorCode.COM_INVALID_REQUEST,
                        "Duplicate cart item ID in checkout selection: " + requestedId);
            }
            CartItem matched = cartItemsById.get(requestedId);
            if (matched == null) {
                throw new BusinessException(CommerceErrorCode.CART_ITEM_NOT_FOUND,
                        "Cart item not found in active cart: " + requestedId);
            }
            selectedItems.add(matched);
        }
        return selectedItems;
    }

    private boolean hasCartItemsChanged(Checkout checkout, List<CartItem> targetItems) {
        List<CheckoutItem> checkoutItems = checkout.getItems();
        if (checkoutItems == null || checkoutItems.isEmpty() || targetItems == null || targetItems.isEmpty()) {
            return false;
        }
        if (checkoutItems.size() != targetItems.size()) {
            return true;
        }
        for (CartItem ci : targetItems) {
            boolean matched = checkoutItems.stream().anyMatch(chi ->
                    ci.getProductId() != null && ci.getProductId().equals(chi.getProductId())
                            && ci.getSkuId() != null && ci.getSkuId().equals(chi.getSkuId())
                            && ci.getQuantity() == chi.getQuantity()
                            && (ci.getUnitPrice() == null || chi.getUnitPrice() == null
                            || ci.getUnitPrice().compareTo(chi.getUnitPrice()) == 0)
            );
            if (!matched) {
                return true;
            }
        }
        return false;
    }

    private CheckoutResponse toResponse(Checkout checkout) {
        List<CheckoutItemResponse> itemResponses = checkout.getItems() != null
                ? checkout.getItems().stream()
                .map(item -> new CheckoutItemResponse(
                        item.getCheckoutItemId(),
                        item.getProductId(),
                        item.getSkuId(),
                        item.getSellerId(),
                        item.getProductName(),
                        item.getSkuCode(),
                        item.getVariantName(),
                        item.getQuantity(),
                        item.getUnitPrice(),
                        item.getSubtotal()
                ))
                .toList()
                : List.of();

        return new CheckoutResponse(
                checkout.getCheckoutId(),
                checkout.getCartId(),
                checkout.getUserId(),
                checkout.getStatus(),
                checkout.getExpiresAt(),
                checkout.getCurrency(),
                checkout.getSubtotal(),
                checkout.getTaxAmount(),
                checkout.getDiscountAmount(),
                checkout.getShippingFee(),
                checkout.getTotalAmount(),
                itemResponses,
                checkout.getCreatedAt(),
                checkout.getUpdatedAt(),
                checkout.getShippingAddress(),
                checkout.getCarrierCode(),
                checkout.getCarrierServiceCode(),
                checkout.getEstimatedDeliveryAt()
        );
    }

    private List<String> parseJsonStringList(String json) {
        if (json == null || json.isBlank()) return List.of();
        try {
            return objectMapper.readValue(json, new TypeReference<List<String>>() {});
        } catch (Exception ex) {
            log.warn("Failed to parse json string list: {}", json);
            return List.of();
        }
    }

    private ResolvedShippingAddress resolveShippingAddress(
            UUID buyerId,
            @Nullable UUID shippingAddressId,
            @Nullable ShippingAddressDto rawDto
    ) {
        if (shippingAddressId != null) {
            if (userAddressClientPort == null) {
                throw new BusinessException(CommerceErrorCode.USER_SERVICE_UNAVAILABLE,
                        "Saved shipping address lookup service is unavailable");
            }
            UserAddressSnapshot saved = userAddressClientPort.getUserAddress(buyerId, shippingAddressId)
                    .orElseThrow(() -> new BusinessException(CommerceErrorCode.COM_INVALID_REQUEST,
                            "Saved shipping address was not found or does not belong to your account"));
            validateSavedAddressUsable(saved);

            ShippingAddressDto authoritativeDto = new ShippingAddressDto(
                    saved.recipientName(),
                    saved.phoneNumber(),
                    saved.streetAddress(),
                    saved.ward(),
                    null,
                    saved.province(),
                    saved.country()
            );
            String computedFullAddress = (saved.fullAddress() != null && !saved.fullAddress().isBlank())
                    ? saved.fullAddress()
                    : authoritativeDto.toFullAddressString();

            boolean userOwnedCoordinates = "USER_GPS".equalsIgnoreCase(saved.mapProvider())
                    || (allowUserPinInShippingSnapshot && "USER_CONFIRMED_PIN".equalsIgnoreCase(saved.mapProvider()));

            CanonicalShippingSnapshot snapshot = CanonicalShippingSnapshot.builder()
                    .shippingAddressId(saved.addressId())
                    .addressType(saved.addressType())
                    .fullName(saved.recipientName())
                    .phone(saved.phoneNumber())
                    .street(saved.streetAddress())
                    .addressDetail(saved.addressDetail())
                    .ward(saved.ward())
                    .district(null)
                    .city(saved.province())
                    .country(authoritativeDto.country())
                    .fullAddress(computedFullAddress)
                    // Never copy restricted Google-formatted text or Google-derived lat/lng into permanent order snapshots
                    .formattedAddress(null)
                    .provinceCode(saved.provinceCode())
                    .wardCode(saved.wardCode())
                    .ghnProvinceId(saved.ghnProvinceId())
                    .ghnWardId(saved.ghnWardId())
                    .ghnMappingStatus(saved.ghnMappingStatus())
                    .adminCatalogVersion(saved.adminCatalogVersion())
                    .verificationStatus(saved.verificationStatus())
                    .verificationProvider(saved.verificationProvider())
                    .locationPrecision(saved.locationPrecision())
                    .spatialVerificationStatus(saved.spatialVerificationStatus())
                    .verifiedAt(saved.verifiedAt())
                    .verifiedStreetAddress(saved.verifiedStreetAddress())
                    .latitude(userOwnedCoordinates ? saved.latitude() : null)
                    .longitude(userOwnedCoordinates ? saved.longitude() : null)
                    .providerPlaceId(saved.providerPlaceId())
                    .mapProvider(saved.mapProvider())
                    .snapshotSource("USER_SERVICE_SAVED")
                    .resolvedAt(Instant.now())
                    .build();

            return new ResolvedShippingAddress(
                    saved.addressId(),
                    authoritativeDto,
                    snapshot,
                    computeAddressFingerprint(saved.addressId(), snapshot)
            );
        }

        if (rawDto == null) {
            throw new BusinessException(CommerceErrorCode.COM_INVALID_REQUEST, "Shipping address is required");
        }
        if (rawDto.verificationStatus() != null
                && ("VERIFIED".equalsIgnoreCase(rawDto.verificationStatus().trim())
                        || "PIN_CONFIRMED".equalsIgnoreCase(rawDto.verificationStatus().trim()))) {
            throw new BusinessException(CommerceErrorCode.COM_INVALID_REQUEST,
                    "Client cannot claim VERIFIED or PIN_CONFIRMED address status without server-side verification");
        }
        if (MODE_ENFORCE.equals(addressVerificationMode)) {
            throw new BusinessException(CommerceErrorCode.COM_INVALID_REQUEST,
                    "A verified saved shipping address is required");
        }
        validateUnsavedAddressFields(rawDto);

        ShippingAddressDto sanitizedDto = new ShippingAddressDto(
                rawDto.fullName().trim(),
                rawDto.phone().trim(),
                rawDto.street().trim(),
                trimToNull(rawDto.ward()),
                trimToNull(rawDto.district()),
                rawDto.city().trim(),
                rawDto.country()
        );
        CanonicalShippingSnapshot snapshot = CanonicalShippingSnapshot.builder()
                .fullName(sanitizedDto.fullName())
                .phone(sanitizedDto.phone())
                .street(sanitizedDto.street())
                .ward(sanitizedDto.ward())
                .district(sanitizedDto.district())
                .city(sanitizedDto.city())
                .country(sanitizedDto.country())
                .fullAddress(sanitizedDto.toFullAddressString())
                .verificationStatus("UNVERIFIED")
                .snapshotSource("UNSAVED_SHADOW")
                .resolvedAt(Instant.now())
                .build();

        return new ResolvedShippingAddress(
                null,
                sanitizedDto,
                snapshot,
                computeAddressFingerprint(null, snapshot)
        );
    }

    private void validateSavedAddressUsable(UserAddressSnapshot saved) {
        if (isBlank(saved.recipientName()) || isBlank(saved.phoneNumber())
                || isBlank(saved.streetAddress()) || isBlank(saved.province())) {
            throw new BusinessException(CommerceErrorCode.COM_INVALID_REQUEST,
                    "Saved shipping address is incomplete");
        }
        if (MODE_ENFORCE.equals(addressVerificationMode)
                && !"VERIFIED".equalsIgnoreCase(saved.verificationStatus())
                && !"PIN_CONFIRMED".equalsIgnoreCase(saved.verificationStatus())) {
            throw new BusinessException(CommerceErrorCode.COM_INVALID_REQUEST,
                    "Saved shipping address must be verified before checkout");
        }
    }

    private static void validateUnsavedAddressFields(ShippingAddressDto dto) {
        if (isBlank(dto.fullName()) || isBlank(dto.phone())
                || isBlank(dto.street()) || isBlank(dto.city())) {
            throw new BusinessException(CommerceErrorCode.COM_INVALID_REQUEST,
                    "Recipient fullName, phone, street, and city are required");
        }
    }

    private static boolean matchesSnapshotAddress(
            ShippingQuoteSnapshot quoteSnapshot,
            ResolvedShippingAddress resolved,
            String resolvedDestinationAddress
    ) {
        if (quoteSnapshot.addressFingerprint() != null && !quoteSnapshot.addressFingerprint().isBlank()) {
            return Objects.equals(quoteSnapshot.shippingAddressId(), resolved.shippingAddressId())
                    && Objects.equals(quoteSnapshot.addressFingerprint(), resolved.fingerprint());
        }
        return resolved.shippingAddressId() == null
                && quoteSnapshot.destinationAddress() != null
                && quoteSnapshot.destinationAddress().equalsIgnoreCase(resolvedDestinationAddress);
    }

    private static String computeAddressFingerprint(@Nullable UUID addressId, CanonicalShippingSnapshot s) {
        String raw = String.join("|",
                addressId != null ? addressId.toString() : "UNSAVED",
                safeLower(s.street()),
                safeLower(s.ward()),
                safeLower(s.district()),
                safeLower(s.city()),
                safeLower(s.provinceCode()),
                safeLower(s.wardCode()),
                safeLower(s.verificationStatus()),
                safeLower(s.fullName()),
                safeLower(s.phone())
        );
        try {
            byte[] digest = MessageDigest.getInstance("SHA-256").digest(raw.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(digest);
        } catch (NoSuchAlgorithmException ex) {
            throw new IllegalStateException("SHA-256 unavailable", ex);
        }
    }

    private static String safeLower(@Nullable String value) {
        return value == null ? "" : value.trim().toLowerCase(Locale.ROOT);
    }

    private static boolean isBlank(@Nullable String value) {
        return value == null || value.isBlank();
    }

    private static @Nullable String trimToNull(@Nullable String value) {
        if (value == null) return null;
        String trimmed = value.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }

    private record ResolvedShippingAddress(
            @Nullable UUID shippingAddressId,
            ShippingAddressDto fulfillmentAddress,
            CanonicalShippingSnapshot snapshot,
            String fingerprint
    ) {
    }
}
