package com.nexus.commerce.application.service;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.SerializationFeature;
import com.nexus.commerce.application.dto.CanonicalShippingSnapshot;
import com.nexus.commerce.application.dto.InternalCommerceEventRequest;
import com.nexus.commerce.application.dto.ShippingAddressDto;
import com.nexus.commerce.application.port.out.CatalogClientPort;
import com.nexus.commerce.application.port.out.UserAddressClientPort;
import com.nexus.commerce.application.port.out.UserAddressClientPort.UserAddressSnapshot;
import com.nexus.commerce.domain.model.Order;
import com.nexus.commerce.domain.model.OrderItem;
import com.nexus.commerce.domain.model.OrderStatus;
import com.nexus.commerce.domain.model.OrderStatusHistory;
import com.nexus.commerce.domain.repository.OrderRepository;
import com.nexus.commerce.domain.repository.OrderStatusHistoryRepository;
import java.math.BigDecimal;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.dao.OptimisticLockingFailureException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Transactional Inbox Event Consumer tại {@code commerce-service} cho các sự kiện từ {@code auction-service}:
 * <ul>
 *   <li><b>SRS 3.5.3.4 ({@code auction.settled.v1})</b>: {@code auction-service} không tự tạo Order;
 *       {@code commerce-service} nhận sự kiện {@code auction.settled.v1} và tự động khởi tạo
 *       {@code Order (source='AUCTION', status='PENDING_PAYMENT')} một cách idempotent.</li>
 *   <li><b>Exception Cases E3 & E7 ({@code auction.cancelled.v1}, {@code auction.payment.timeout.v1})</b>:
 *       Tự động chuyển đơn đấu giá đang {@code PENDING_PAYMENT} sang {@code CANCELLED} bằng khóa lạc quan CAS
 *       ({@code @Version}). Nếu khách hàng vừa thanh toán ở giây cuối (Order đã PAID), CAS/Safeguard sẽ giữ nguyên
 *       hoặc kích hoạt luồng Auto-Refund trong {@link PaymentWebhookServiceImpl}.</li>
 * </ul>
 */
@Service
@RequiredArgsConstructor
@Slf4j
public class AuctionOrderEventHandlerService {

    public static final String EVENT_AUCTION_SETTLED = "auction.settled.v1";
    public static final String EVENT_AUCTION_CANCELLED = "auction.cancelled.v1";
    public static final String EVENT_AUCTION_PAYMENT_TIMEOUT = "auction.payment.timeout.v1";

    private final JdbcTemplate jdbcTemplate;
    private final ObjectMapper objectMapper;

    @org.springframework.beans.factory.annotation.Autowired(required = false)
    private OrderStatusEventPublisher orderStatusEventPublisher;
    private final OrderRepository orderRepository;
    private final OrderStatusHistoryRepository orderStatusHistoryRepository;

    @org.springframework.beans.factory.annotation.Autowired(required = false)
    private CatalogClientPort catalogClientPort;

    @org.springframework.beans.factory.annotation.Autowired(required = false)
    private UserAddressClientPort userAddressClientPort;

    public void setUserAddressClientPort(UserAddressClientPort userAddressClientPort) {
        this.userAddressClientPort = userAddressClientPort;
    }

    @Transactional
    public boolean processEvent(InternalCommerceEventRequest request) {
        UUID eventId = request.eventId();
        String eventType = request.eventType();

        // 1. Idempotency guard trên bảng inbox_event của commerce_svc
        List<String> existingStatuses = jdbcTemplate.queryForList(
                "SELECT status FROM inbox_event WHERE event_id = ?",
                String.class,
                eventId
        );
        if (!existingStatuses.isEmpty() && "PROCESSED".equalsIgnoreCase(existingStatuses.get(0))) {
            log.debug("Commerce inbox event [{}] of type [{}] already PROCESSED; skipping", eventId, eventType);
            return false;
        }

        String payloadJson = toJson(request.payload());
        if (existingStatuses.isEmpty()) {
            jdbcTemplate.update(
                    """
                    INSERT INTO inbox_event (event_id, event_type, source_service, payload, trace_id, status, received_at)
                    VALUES (?, ?, ?, ?::jsonb, ?, 'RECEIVED', CURRENT_TIMESTAMP)
                    """,
                    eventId,
                    eventType,
                    request.sourceService(),
                    payloadJson,
                    request.traceId()
            );
        }

        Map<String, Object> payload = request.payload() != null ? request.payload() : Map.of();

        // 2. Điều phối xử lý theo loại sự kiện đấu giá
        if (EVENT_AUCTION_SETTLED.equals(eventType)) {
            handleAuctionSettled(payload);
        } else if (EVENT_AUCTION_CANCELLED.equals(eventType) || EVENT_AUCTION_PAYMENT_TIMEOUT.equals(eventType)) {
            handleAuctionOrderCancellation(eventType, payload);
        } else {
            log.debug("Ignoring unsupported inbound event type [{}] in commerce-service", eventType);
        }

        // 3. Đánh dấu PROCESSED
        jdbcTemplate.update(
                """
                UPDATE inbox_event
                SET status = 'PROCESSED', processed_at = CURRENT_TIMESTAMP, last_error = NULL
                WHERE event_id = ?
                """,
                eventId
        );
        return true;
    }

    private void handleAuctionSettled(Map<String, Object> payload) {
        UUID auctionId = extractUuid(payload, "auctionId");
        UUID winnerId = extractUuid(payload, "winnerId");
        UUID productId = extractUuid(payload, "productId");
        UUID skuId = extractUuid(payload, "skuId");
        UUID sellerId = extractUuid(payload, "sellerId");
        BigDecimal finalPrice = extractBigDecimal(payload, "finalPrice");

        if (auctionId == null || winnerId == null || productId == null || skuId == null || sellerId == null || finalPrice == null) {
            log.warn("Incomplete auction.settled.v1 payload for auctionId [{}]; skipping order creation", auctionId);
            return;
        }

        String idempotencyKey = "AUCTION-" + auctionId;
        Optional<Order> existingByAuction = orderRepository.findByAuctionId(auctionId);
        if (existingByAuction.isPresent()) {
            log.info("Order [{}] already exists for auction [{}]; skipping duplicate creation",
                    existingByAuction.get().getOrderId(), auctionId);
            return;
        }
        Optional<Order> existingByIdemp = orderRepository.findByIdempotencyKey(idempotencyKey);
        if (existingByIdemp.isPresent()) {
            log.info("Order [{}] already exists for idempotencyKey [{}]; skipping duplicate creation",
                    existingByIdemp.get().getOrderId(), idempotencyKey);
            return;
        }

        Instant now = Instant.now();
        Instant paymentDeadlineAt = extractInstant(payload, "paymentDeadlineAt");
        if (paymentDeadlineAt == null) {
            paymentDeadlineAt = now.plus(Duration.ofHours(24));
        }

        String productName = extractString(payload, "productNameSnapshot");
        if (productName == null || productName.isBlank()) {
            productName = "Auction Item #" + auctionId.toString().substring(0, 8);
        }
        String imageUrl = extractString(payload, "imageUrlSnapshot");

        UUID orderId = UUID.randomUUID();
        String dateStr = LocalDate.now().format(DateTimeFormatter.BASIC_ISO_DATE);
        String cleanAuction = auctionId.toString().replace("-", "").toUpperCase();
        String shortTail = cleanAuction.length() >= 8 ? cleanAuction.substring(cleanAuction.length() - 8) : cleanAuction;
        String uniqueSuffix = UUID.randomUUID().toString().substring(0, 6).toUpperCase();
        String orderNumber = "ORD-AUC-" + dateStr + "-" + shortTail + "-" + uniqueSuffix;

        while (orderRepository.findByOrderNumber(orderNumber).isPresent()) {
            uniqueSuffix = UUID.randomUUID().toString().substring(0, 6).toUpperCase();
            orderNumber = "ORD-AUC-" + dateStr + "-" + shortTail + "-" + uniqueSuffix;
        }

        String shippingAddressJson = resolveDefaultShippingAddressSnapshot(winnerId);

        Order order = Order.builder()
                .orderId(orderId)
                .orderNumber(orderNumber)
                .idempotencyKey(idempotencyKey)
                .source("AUCTION")
                .checkoutId(null)
                .userId(winnerId)
                .auctionId(auctionId)
                .status(OrderStatus.PENDING_PAYMENT)
                .currency("VND")
                .subtotal(finalPrice)
                .taxAmount(BigDecimal.ZERO)
                .discountAmount(BigDecimal.ZERO)
                .shippingFee(BigDecimal.ZERO)
                .totalAmount(finalPrice)
                .shippingAddress(shippingAddressJson)
                .paymentDeadlineAt(paymentDeadlineAt)
                .version(0)
                .createdAt(now)
                .updatedAt(now)
                .items(new ArrayList<>())
                .build();

        OrderItem item = OrderItem.create(
                orderId,
                productId,
                skuId,
                sellerId,
                productName,
                null,
                null,
                imageUrl,
                1,
                finalPrice,
                BigDecimal.ZERO
        );
        if (catalogClientPort != null && productId != null) {
            catalogClientPort.getProductCategory(productId).ifPresent(cat -> {
                item.setCategoryId(cat.categoryId());
                item.setCategoryName(cat.categoryName());
            });
        }
        order.addItem(item);

        Order savedOrder = orderRepository.save(order);

        OrderStatusHistory history = OrderStatusHistory.builder()
                .historyId(UUID.randomUUID())
                .orderId(savedOrder.getOrderId())
                .oldStatus(null)
                .newStatus(OrderStatus.PENDING_PAYMENT.name())
                .changedBy(winnerId)
                .changedAt(now)
                .note("Auction order created asynchronously from auction.settled.v1 (auctionId=" + auctionId + ")")
                .build();
        orderStatusHistoryRepository.save(history);

        log.info("Created PENDING_PAYMENT auction order [{}] (orderNumber={}) for settled auction [{}] and winner [{}]",
                savedOrder.getOrderId(), savedOrder.getOrderNumber(), auctionId, winnerId);
    }

    private String resolveDefaultShippingAddressSnapshot(UUID winnerId) {
        if (winnerId == null || userAddressClientPort == null) {
            return null;
        }
        try {
            Optional<UserAddressSnapshot> opt = userAddressClientPort.getDefaultUserAddress(winnerId);
            if (opt.isEmpty()) {
                return null;
            }
            UserAddressSnapshot saved = opt.get();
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
            boolean userOwnedCoordinates = "USER_GPS".equalsIgnoreCase(saved.mapProvider());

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
                    .snapshotSource("USER_SERVICE_DEFAULT")
                    .resolvedAt(Instant.now())
                    .build();
            ObjectMapper mapper = objectMapper.copy()
                    .findAndRegisterModules()
                    .disable(SerializationFeature.WRITE_DATES_AS_TIMESTAMPS);
            return mapper.writeValueAsString(snapshot);
        } catch (Exception ex) {
            log.warn("Could not resolve default shipping address for auction winner [{}]: {}", winnerId, ex.getMessage());
            return null;
        }
    }

    private void handleAuctionOrderCancellation(String eventType, Map<String, Object> payload) {
        UUID auctionId = extractUuid(payload, "auctionId");
        if (auctionId == null) {
            return;
        }

        Optional<Order> opt = orderRepository.findByAuctionId(auctionId);
        if (opt.isEmpty()) {
            log.debug("No order found for auction [{}] on event [{}]; nothing to cancel", auctionId, eventType);
            return;
        }

        Order order = opt.get();
        if (order.getStatus() != OrderStatus.PENDING_PAYMENT) {
            log.info("Order [{}] for auction [{}] is already in status [{}] on event [{}]; skipping cancellation",
                    order.getOrderId(), auctionId, order.getStatus(), eventType);
            return;
        }

        try {
            Instant now = Instant.now();
            String reason = extractString(payload, "cancelReason");
            if (reason == null || reason.isBlank()) {
                reason = EVENT_AUCTION_PAYMENT_TIMEOUT.equals(eventType)
                        ? "Auction payment deadline (24h) expired"
                        : "Auction cancelled (" + eventType + ")";
            }

            order.setStatus(OrderStatus.CANCELLED);
            order.setCancelledAt(now);
            order.setCancelReason(reason);
            order.setUpdatedAt(now);
            Order saved = orderRepository.save(order);

            OrderStatusHistory history = OrderStatusHistory.builder()
                    .historyId(UUID.randomUUID())
                    .orderId(saved.getOrderId())
                    .oldStatus(OrderStatus.PENDING_PAYMENT.name())
                    .newStatus(OrderStatus.CANCELLED.name())
                    .changedAt(now)
                    .note(reason)
                    .build();
            orderStatusHistoryRepository.save(history);

            if (orderStatusEventPublisher != null) {
                orderStatusEventPublisher.publish(saved, OrderStatus.PENDING_PAYMENT, OrderStatus.CANCELLED, "SYSTEM", reason);
            }

            log.info("Cancelled PENDING_PAYMENT auction order [{}] for auction [{}] due to [{}]",
                    saved.getOrderId(), auctionId, eventType);
        } catch (OptimisticLockingFailureException ex) {
            // E3 / E7 CAS Guard: Nếu VNPAY IPN vừa cập nhật đơn sang PAID ở cùng mili-giây, rút lui an toàn
            log.warn("Optimistic lock conflict while cancelling order [{}] for auction [{}] (concurrent payment won)",
                    order.getOrderId(), auctionId);
        }
    }

    private UUID extractUuid(Map<String, Object> payload, String key) {
        Object raw = payload.get(key);
        if (raw == null) {
            return null;
        }
        if (raw instanceof UUID u) {
            return u;
        }
        String str = raw.toString().trim();
        if (str.isEmpty()) {
            return null;
        }
        try {
            return UUID.fromString(str);
        } catch (IllegalArgumentException e) {
            return null;
        }
    }

    private BigDecimal extractBigDecimal(Map<String, Object> payload, String key) {
        Object raw = payload.get(key);
        if (raw == null) {
            return null;
        }
        if (raw instanceof BigDecimal bd) {
            return bd;
        }
        if (raw instanceof Number n) {
            return BigDecimal.valueOf(n.doubleValue());
        }
        try {
            return new BigDecimal(raw.toString().trim());
        } catch (NumberFormatException e) {
            return null;
        }
    }

    private Instant extractInstant(Map<String, Object> payload, String key) {
        Object raw = payload.get(key);
        if (raw == null) {
            return null;
        }
        if (raw instanceof Instant inst) {
            return inst;
        }
        if (raw instanceof Number n) {
            // Jackson can serialize Instant as epoch seconds (decimal) or epoch millis
            double val = n.doubleValue();
            long seconds = (long) val;
            long nanos = (long) ((val - seconds) * 1_000_000_000L);
            return Instant.ofEpochSecond(seconds, nanos);
        }
        try {
            return Instant.parse(raw.toString().trim());
        } catch (Exception e) {
            return null;
        }
    }

    private String extractString(Map<String, Object> payload, String key) {
        Object raw = payload.get(key);
        return raw != null ? raw.toString().trim() : null;
    }

    private String toJson(Map<String, Object> payload) {
        try {
            return objectMapper.writeValueAsString(payload != null ? payload : Map.of());
        } catch (JsonProcessingException e) {
            return "{}";
        }
    }
}
