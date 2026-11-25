package com.nexus.auction.application.service;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.nexus.auction.application.dto.AuctionRealtimeUpdate;
import com.nexus.auction.application.port.out.AuctionRealtimePublisher;
import com.nexus.auction.application.port.out.AuctionRepository;
import com.nexus.auction.application.port.out.AuctionRoomCache;
import com.nexus.auction.application.port.out.DomainEventPublisher;
import com.nexus.auction.domain.event.AuctionCancelled;
import com.nexus.auction.domain.event.AuctionCompleted;
import com.nexus.auction.domain.event.AuctionPaymentTimeout;
import com.nexus.auction.domain.model.Auction;
import com.nexus.auction.domain.model.AuctionStatus;
import com.nexus.auction.interfaces.rest.dto.InternalEventRequest;
import com.nexus.auction.worker.DatabaseTimeProvider;
import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Transactional Inbox Event Consumer cho {@code auction-service}.
 * <ul>
 *   <li>Chống xử lý trùng (Idempotency) thông qua bảng {@code inbox_event} (event_id PK).</li>
 *   <li>Xử lý {@code order.paid.v1}: Chuyển phiên {@code SETTLED -> COMPLETED} (Luồng 3, Phase 5) và phát {@code auction.completed.v1}.</li>
 *   <li>Xử lý {@code order.cancelled.v1}: Khi Winner bấm hủy đơn (Luồng 4), chuyển thẳng {@code SETTLED -> UNPAID}
 *       (không đôn Runner-up) và phát {@code auction.payment.timeout.v1} để nhả kho + phạt uy tín.</li>
 *   <li>Xử lý {@code product.deleted.v1} / {@code product.status_changed.v1} (Exception Case E8):
 *       Tự động force-cancel các phiên đang mở ({@code SCHEDULED}, {@code ACTIVE}) của Product/SKU bị xóa hoặc khóa.</li>
 * </ul>
 */
@Service
public class AuctionInboxEventService {
    private static final Logger log = LoggerFactory.getLogger(AuctionInboxEventService.class);

    public static final String EVENT_ORDER_PAID = "order.paid.v1";
    public static final String EVENT_ORDER_CANCELLED = "order.cancelled.v1";
    public static final Set<String> PRODUCT_DELETED_EVENTS = Set.of(
            "product.deleted.v1",
            "catalog.product_deleted.v1"
    );
    public static final Set<String> PRODUCT_STATUS_CHANGED_EVENTS = Set.of(
            "product.status_changed.v1",
            "catalog.product_status_changed.v1"
    );
    private static final Set<String> INACTIVE_PRODUCT_STATUSES = Set.of(
            "INACTIVE", "DELETED", "BANNED", "ARCHIVED", "SUSPENDED", "DISABLED"
    );

    private final JdbcTemplate jdbcTemplate;
    private final ObjectMapper objectMapper;
    private final AuctionRepository auctionRepository;
    private final DomainEventPublisher eventPublisher;
    private final DatabaseTimeProvider timeProvider;
    private final com.nexus.auction.application.port.in.AuctionDepositUseCase depositService;
    private AuctionRoomCache roomCache;
    private AuctionRealtimePublisher realtimePublisher;

    @org.springframework.beans.factory.annotation.Autowired(required = false)
    public void setRoomCache(AuctionRoomCache roomCache) {
        this.roomCache = roomCache;
    }

    @org.springframework.beans.factory.annotation.Autowired(required = false)
    public void setRealtimePublisher(AuctionRealtimePublisher realtimePublisher) {
        this.realtimePublisher = realtimePublisher;
    }

    @org.springframework.beans.factory.annotation.Autowired
    public AuctionInboxEventService(
            JdbcTemplate jdbcTemplate,
            ObjectMapper objectMapper,
            AuctionRepository auctionRepository,
            DomainEventPublisher eventPublisher,
            DatabaseTimeProvider timeProvider,
            @org.springframework.beans.factory.annotation.Autowired(required = false) com.nexus.auction.application.port.in.AuctionDepositUseCase depositService
    ) {
        this.jdbcTemplate = jdbcTemplate;
        this.objectMapper = objectMapper;
        this.auctionRepository = auctionRepository;
        this.eventPublisher = eventPublisher;
        this.timeProvider = timeProvider;
        this.depositService = depositService;
    }

    public AuctionInboxEventService(
            JdbcTemplate jdbcTemplate,
            ObjectMapper objectMapper,
            AuctionRepository auctionRepository,
            DomainEventPublisher eventPublisher,
            DatabaseTimeProvider timeProvider
    ) {
        this(jdbcTemplate, objectMapper, auctionRepository, eventPublisher, timeProvider, null);
    }

    @Transactional
    public boolean processEvent(InternalEventRequest request) {
        UUID eventId = request.eventId();
        String eventType = request.eventType();

        // 1. Kiểm tra Idempotency trên bảng inbox_event
        List<String> existingStatuses = jdbcTemplate.queryForList(
                "SELECT status FROM inbox_event WHERE event_id = ?",
                String.class,
                eventId
        );
        if (!existingStatuses.isEmpty() && "PROCESSED".equalsIgnoreCase(existingStatuses.get(0))) {
            log.debug("Inbox event [{}] of type [{}] already PROCESSED; skipping", eventId, eventType);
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

        Instant dbNow = timeProvider.now();
        Map<String, Object> payload = request.payload() != null ? request.payload() : Map.of();

        // 2. Điều phối xử lý theo loại sự kiện
        if (EVENT_ORDER_PAID.equals(eventType)) {
            handleOrderPaid(payload, dbNow);
        } else if (EVENT_ORDER_CANCELLED.equals(eventType)) {
            handleOrderCancelled(payload, dbNow);
        } else if (PRODUCT_DELETED_EVENTS.contains(eventType)) {
            handleProductUnavailable(eventType, payload, dbNow);
        } else if (PRODUCT_STATUS_CHANGED_EVENTS.contains(eventType)) {
            String newStatus = extractString(payload, "status");
            if (newStatus != null && INACTIVE_PRODUCT_STATUSES.contains(newStatus.toUpperCase(Locale.ROOT))) {
                handleProductUnavailable(eventType, payload, dbNow);
            }
        } else {
            log.debug("Ignoring unsupported inbound event type [{}] for event [{}]", eventType, eventId);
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

    private void handleOrderPaid(Map<String, Object> payload, Instant now) {
        UUID auctionId = extractUuid(payload, "auctionId");
        if (auctionId == null) {
            log.debug("Order event has no auctionId (normal Buy-Now order); skipping auction completion");
            return;
        }

        Optional<Auction> opt = auctionRepository.findById(auctionId);
        if (opt.isEmpty()) {
            log.warn("Auction [{}] not found when processing order.paid.v1", auctionId);
            return;
        }

        Auction auction = opt.get();
        if (auction.getStatus() == AuctionStatus.COMPLETED) {
            log.debug("Auction [{}] is already COMPLETED; skipping", auctionId);
            return;
        }
        if (auction.getStatus() != AuctionStatus.SETTLED) {
            log.warn("Auction [{}] is in status [{}] instead of SETTLED on order.paid.v1; skipping",
                    auctionId, auction.getStatus());
            return;
        }

        auction.markCompleted(now);
        Auction saved = auctionRepository.save(auction);

        UUID orderId = extractUuid(payload, "orderId");
        eventPublisher.publish(
                "AUCTION",
                saved.getId().toString(),
                AuctionCompleted.TYPE,
                new AuctionCompleted(
                        saved.getId(),
                        orderId,
                        saved.getProductId(),
                        saved.getSkuId(),
                        saved.getSellerId(),
                        saved.getWinnerId(),
                        saved.getFinalPrice(),
                        saved.getReservationId(),
                        now
                )
        );
        log.info("Auction [{}] marked COMPLETED upon receiving order.paid.v1 (orderId={})", auctionId, orderId);

        if (depositService != null && saved.isDepositRequired()) {
            boolean depositSettled = payload != null && Boolean.TRUE.equals(payload.get("depositSettled"));
            boolean depositOffsetPending = payload != null && Boolean.TRUE.equals(payload.get("depositOffsetPending"));
            try {
                if (depositSettled) {
                    depositService.markWinnerDepositSettled(saved.getId(), saved.getWinnerId());
                } else if (depositOffsetPending) {
                    depositService.settleWinnerDepositOnPayment(saved.getId(), saved.getWinnerId());
                } else {
                    depositService.releaseWinnerDepositOnPayment(saved.getId(), saved.getWinnerId());
                }
            } catch (Exception ex) {
                log.error("Failed to handle winner deposit on order.paid for auction {}: {}", auctionId, ex.getMessage());
            }
        }
        if (roomCache != null) {
            roomCache.evict(saved.getId());
        }
    }

    private void handleOrderCancelled(Map<String, Object> payload, Instant now) {
        UUID auctionId = extractUuid(payload, "auctionId");
        if (auctionId == null) {
            log.debug("Order cancelled event has no auctionId (normal Buy-Now order); skipping");
            return;
        }

        Optional<Auction> opt = auctionRepository.findById(auctionId);
        if (opt.isEmpty()) {
            log.warn("Auction [{}] not found when processing order.cancelled.v1", auctionId);
            return;
        }

        Auction auction = opt.get();
        if (auction.getStatus() == AuctionStatus.UNPAID || auction.getStatus() == AuctionStatus.CANCELLED) {
            log.debug("Auction [{}] is already in terminal status [{}]; skipping order.cancelled.v1",
                    auctionId, auction.getStatus());
            return;
        }
        if (auction.getStatus() != AuctionStatus.SETTLED) {
            log.warn("Auction [{}] is in status [{}] instead of SETTLED on order.cancelled.v1; skipping",
                    auctionId, auction.getStatus());
            return;
        }

        String reason = extractString(payload, "reason");
        if (reason == null || reason.isBlank()) {
            reason = extractString(payload, "reasonCode");
        }
        boolean isBuyerFault = isBuyerDefaultCancellation(payload);

        if (isBuyerFault) {
            // BR-14 & Luồng 4: Winner bấm hủy đơn / Quá hạn thanh toán -> chuyển thẳng sang UNPAID, phát sinh AuctionPaymentTimeout (trừ điểm)
            auction.markUnpaid(now);
            Auction saved = auctionRepository.save(auction);

            jdbcTemplate.update(
                    "UPDATE bids SET status = 'OUTBID' WHERE auction_id = ? AND status IN ('WINNING', 'WON')",
                    saved.getId()
            );

            eventPublisher.publish(
                    "AUCTION",
                    saved.getId().toString(),
                    AuctionPaymentTimeout.TYPE,
                    new AuctionPaymentTimeout(
                            saved.getId(),
                            saved.getProductId(),
                            saved.getSkuId(),
                            saved.getSellerId(),
                            saved.getWinnerId(),
                            saved.getFinalPrice(),
                            saved.getReservationId(),
                            saved.getPaymentDeadlineAt(),
                            now
                    )
            );

            if (depositService != null && saved.isDepositRequired() && saved.getWinnerId() != null) {
                try {
                    depositService.forfeitDepositToSeller(saved.getId(), saved.getWinnerId(), saved.getSellerId(), saved.getDepositAmount());
                } catch (Exception ex) {
                    log.error("Failed to forfeit winner deposit on order cancel for auction {}: {}", saved.getId(), ex.getMessage());
                }
            }
            if (roomCache != null) {
                roomCache.evict(saved.getId());
            }
            log.info("Auction [{}] marked UNPAID (buyer default) upon receiving order.cancelled.v1 (reason={})", auctionId, reason);
        } else {
            // Hủy do Seller / Admin / Hệ thống -> chuyển sang CANCELLED và phát sinh AuctionCancelled (nhả kho, KHÔNG phạt Buyer)
            UUID actorId = extractUuid(payload, "userId");
            if (actorId == null) {
                actorId = auction.getSellerId() != null ? auction.getSellerId() : auction.getId();
            }
            // Non-buyer cancellation received from commerce-service is a system/administrative compensation on a SETTLED auction
            boolean byAdmin = true;
            auction.cancel(actorId, reason != null ? reason : "Order cancelled by non-buyer", byAdmin, now);
            Auction saved = auctionRepository.save(auction);

            jdbcTemplate.update(
                    "UPDATE bids SET status = 'OUTBID' WHERE auction_id = ? AND status IN ('WINNING', 'WON')",
                    saved.getId()
            );

            eventPublisher.publish(
                    "AUCTION",
                    saved.getId().toString(),
                    AuctionCancelled.TYPE,
                    new AuctionCancelled(
                            saved.getId(),
                            saved.getProductId(),
                            saved.getSkuId(),
                            saved.getSellerId(),
                            saved.getReservationId(),
                            actorId,
                            reason != null ? reason : "Order cancelled by non-buyer",
                            byAdmin,
                            AuctionStatus.SETTLED,
                            saved.getWinnerId(),
                            now
                    )
            );
            if (depositService != null && saved.isDepositRequired()) {
                try {
                    depositService.releaseAllDeposits(saved.getId());
                } catch (Exception ex) {
                    log.error("Failed to refund deposit on non-buyer order cancel for auction {}: {}", saved.getId(), ex.getMessage());
                }
            }
            if (roomCache != null) {
                roomCache.evict(saved.getId());
            }
            if (realtimePublisher != null) {
                realtimePublisher.publishAuctionUpdate(
                        AuctionRealtimeUpdate.forStatusChange("AUCTION_CANCELLED", saved, now)
                );
            }
            log.info("Auction [{}] marked CANCELLED (non-buyer fault) upon receiving order.cancelled.v1 (reason={})", auctionId, reason);
        }
    }

    /**
     * BR-14: Chỉ áp dụng chế tài trừ điểm uy tín (AuctionPaymentTimeout) khi có bằng chứng xác thực
     * vi phạm thuộc về Người mua (Buyer Default / Payment Timeout).
     *
     * Nguyên tắc Fail-Closed đối với Penalty:
     * - Null, rỗng, không xác định hoặc free-text (tiếng Anh/Việt) chưa được phân loại -> KHÔNG PHẠT.
     * - Khi lý do bắt nguồn từ Seller, Admin hoặc Hệ thống -> KHÔNG PHẠT.
     * - Chỉ phạt khi reasonCode hoặc reason khớp với các mã vi phạm thanh toán có cấu trúc đã xác định.
     */
    boolean isBuyerDefaultCancellation(Map<String, Object> payload) {
        if (payload == null || payload.isEmpty()) {
            return false;
        }

        // 1. Kiểm tra actor / role hủy nếu có trong contract
        String cancelledByRole = extractString(payload, "cancelledByRole");
        if (cancelledByRole == null) {
            cancelledByRole = extractString(payload, "actorRole");
        }
        if (cancelledByRole != null && !cancelledByRole.isBlank()) {
            String roleUpper = cancelledByRole.trim().toUpperCase(Locale.ROOT);
            if ("SELLER".equals(roleUpper) || "ADMIN".equals(roleUpper) || "SYSTEM".equals(roleUpper)) {
                return false; // Hủy bởi Seller/Admin/System -> tuyệt đối không phạt Buyer
            }
        }

        // 2. Lấy reason code có cấu trúc
        String reasonCode = extractString(payload, "reasonCode");
        if (reasonCode == null || reasonCode.isBlank()) {
            reasonCode = extractString(payload, "reason");
        }
        if (reasonCode == null || reasonCode.isBlank()) {
            return false; // Null hoặc blank -> fail-closed, không tự ý phạt Buyer
        }

        String normalizedCode = reasonCode.trim().toUpperCase(Locale.ROOT);

        // 3. Danh mục mã vi phạm thanh toán đã xác nhận của Buyer (Confirmed Buyer Default Codes)
        return switch (normalizedCode) {
            case "PAYMENT_TIMEOUT",
                 "MAX_ATTEMPTS_EXCEEDED",
                 "BUYER_PAYMENT_TIMEOUT",
                 "BUYER_DEFAULT",
                 "BUYER_REFUSED_PAYMENT",
                 "BUYER_DEFAULT_UNPAID" -> true;
            default -> false; // Mọi lý do khác (bao gồm tiếng Việt, free-text, hoặc chưa xác định) -> KHÔNG TỰ PHẠT
        };
    }

    boolean isBuyerDefaultCancellation(String reason) {
        if (reason == null || reason.isBlank()) {
            return false;
        }
        return isBuyerDefaultCancellation(Map.of("reason", reason));
    }

    private void handleProductUnavailable(String eventType, Map<String, Object> payload, Instant now) {
        UUID productId = extractUuid(payload, "productId");
        UUID skuId = extractUuid(payload, "skuId");
        if (skuId == null) {
            skuId = extractUuid(payload, "variantId");
        }

        Set<UUID> openAuctionIds = new LinkedHashSet<>();
        if (productId != null) {
            List<UUID> byProduct = jdbcTemplate.queryForList(
                    """
                    SELECT id FROM auctions
                    WHERE product_id = ? AND status IN ('SCHEDULED', 'ACTIVE')
                    """,
                    UUID.class,
                    productId
            );
            openAuctionIds.addAll(byProduct);
        }
        if (skuId != null) {
            List<UUID> bySku = jdbcTemplate.queryForList(
                    """
                    SELECT id FROM auctions
                    WHERE sku_id = ? AND status IN ('SCHEDULED', 'ACTIVE')
                    """,
                    UUID.class,
                    skuId
            );
            openAuctionIds.addAll(bySku);
        }

        for (UUID auctionId : new ArrayList<>(openAuctionIds)) {
            Optional<Auction> opt = auctionRepository.findById(auctionId);
            if (opt.isEmpty()) {
                continue;
            }
            Auction auction = opt.get();
            AuctionStatus previousStatus = auction.getStatus();
            if (previousStatus != AuctionStatus.SCHEDULED && previousStatus != AuctionStatus.ACTIVE) {
                continue;
            }

            String reason = "System Force-Cancel (E8): Catalog product/SKU unavailable (" + eventType + ")";
            auction.cancel(auction.getSellerId(), reason, true, now);
            Auction saved = auctionRepository.save(auction);

            jdbcTemplate.update(
                    """
                    UPDATE bids
                    SET status = 'OUTBID'
                    WHERE auction_id = ? AND status IN ('WINNING', 'ACCEPTED')
                    """,
                    saved.getId()
            );

            eventPublisher.publish(
                    "AUCTION",
                    saved.getId().toString(),
                    AuctionCancelled.TYPE,
                    new AuctionCancelled(
                            saved.getId(),
                            saved.getProductId(),
                            saved.getSkuId(),
                            saved.getSellerId(),
                            saved.getReservationId(),
                            saved.getCancelledBy(),
                            saved.getCancelReason(),
                            true,
                            previousStatus,
                            saved.getWinnerId(),
                            now
                    )
            );
            log.info("Force-cancelled open auction [{}] due to catalog event [{}]", saved.getId(), eventType);

            if (depositService != null && saved.isDepositRequired()) {
                try {
                    depositService.releaseAllDeposits(saved.getId());
                } catch (Exception ex) {
                    log.error("Failed to release deposits for cancelled auction {}: {}", saved.getId(), ex.getMessage());
                }
            }
            if (roomCache != null) {
                roomCache.evict(saved.getId());
            }
            if (realtimePublisher != null) {
                realtimePublisher.publishAuctionUpdate(
                        AuctionRealtimeUpdate.forStatusChange("AUCTION_CANCELLED", saved, now)
                );
            }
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
            log.warn("Invalid UUID value [{}] for key [{}] in event payload", raw, key);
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
