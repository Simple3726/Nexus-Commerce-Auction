package com.nexus.notification.application.service;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.nexus.notification.application.dto.InternalEventRequest;
import com.nexus.notification.application.dto.NotificationResponse;
import com.nexus.notification.application.port.EmailSenderPort;
import com.nexus.notification.application.port.EventIngestionUseCase;
import com.nexus.notification.application.port.TemplateRendererPort;
import com.nexus.notification.application.port.UserContactLookupPort;
import com.nexus.notification.application.port.WebSocketPushPort;
import com.nexus.notification.domain.model.ChannelType;
import com.nexus.notification.domain.model.InboxEvent;
import com.nexus.notification.domain.model.Notification;
import com.nexus.notification.domain.model.NotificationAudience;
import com.nexus.notification.domain.model.NotificationPreference;
import com.nexus.notification.domain.model.NotificationType;
import com.nexus.notification.domain.model.UserContact;
import com.nexus.notification.domain.repository.InboxEventRepository;
import com.nexus.notification.domain.repository.NotificationChannelRepository;
import com.nexus.notification.domain.repository.NotificationPreferenceRepository;
import com.nexus.notification.domain.repository.NotificationRepository;
import com.nexus.notification.domain.repository.UserContactRepository;
import com.nexus.notification.infrastructure.persistence.entity.EventLogJpaEntity;
import com.nexus.notification.infrastructure.persistence.entity.NotificationChannelJpaEntity;
import com.nexus.notification.infrastructure.persistence.entity.NotificationDeliveryAttemptJpaEntity;
import com.nexus.notification.infrastructure.persistence.repository.EventLogSpringDataRepository;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.nio.charset.StandardCharsets;
import java.text.DecimalFormat;
import java.text.DecimalFormatSymbols;
import java.time.Duration;
import java.time.Instant;
import java.util.*;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.lang.Nullable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class EventIngestionServiceImpl implements EventIngestionUseCase {

    private static final Logger log = LoggerFactory.getLogger(EventIngestionServiceImpl.class);

    private final InboxEventRepository inboxEventRepository;
    private final NotificationRepository notificationRepository;
    private final NotificationPreferenceRepository preferenceRepository;
    private final UserContactRepository userContactRepository;
    private final NotificationChannelRepository channelRepository;
    private final EventLogSpringDataRepository eventLogRepository;
    private final WebSocketPushPort webSocketPushPort;
    private final EmailSenderPort emailSenderPort;
    private final TemplateRendererPort templateRendererPort;
    private final ObjectMapper objectMapper;
    private final UserContactLookupPort userContactLookupPort;

    public EventIngestionServiceImpl(
            InboxEventRepository inboxEventRepository,
            NotificationRepository notificationRepository,
            NotificationPreferenceRepository preferenceRepository,
            UserContactRepository userContactRepository,
            NotificationChannelRepository channelRepository,
            EventLogSpringDataRepository eventLogRepository,
            WebSocketPushPort webSocketPushPort,
            EmailSenderPort emailSenderPort,
            TemplateRendererPort templateRendererPort,
            ObjectMapper objectMapper
    ) {
        this(
                inboxEventRepository,
                notificationRepository,
                preferenceRepository,
                userContactRepository,
                channelRepository,
                eventLogRepository,
                webSocketPushPort,
                emailSenderPort,
                templateRendererPort,
                objectMapper,
                null
        );
    }

    @Autowired
    public EventIngestionServiceImpl(
            InboxEventRepository inboxEventRepository,
            NotificationRepository notificationRepository,
            NotificationPreferenceRepository preferenceRepository,
            UserContactRepository userContactRepository,
            NotificationChannelRepository channelRepository,
            EventLogSpringDataRepository eventLogRepository,
            WebSocketPushPort webSocketPushPort,
            EmailSenderPort emailSenderPort,
            TemplateRendererPort templateRendererPort,
            ObjectMapper objectMapper,
            @Nullable UserContactLookupPort userContactLookupPort
    ) {
        this.inboxEventRepository = inboxEventRepository;
        this.notificationRepository = notificationRepository;
        this.preferenceRepository = preferenceRepository;
        this.userContactRepository = userContactRepository;
        this.channelRepository = channelRepository;
        this.eventLogRepository = eventLogRepository;
        this.webSocketPushPort = webSocketPushPort;
        this.emailSenderPort = emailSenderPort;
        this.templateRendererPort = templateRendererPort;
        this.objectMapper = objectMapper;
        this.userContactLookupPort = userContactLookupPort;
    }

    @Override
    @Transactional
    public void ingest(InternalEventRequest request) {
        UUID eventId = request.getEventId();
        log.info("Received domain event [id={}, type={}, source={}]", eventId, request.getEventType(), request.getSourceService());

        // 1. Deduplication check via inbox_event (Idempotency; retry allowed only if prior attempt FAILED)
        InboxEvent inboxEvent = null;
        if (inboxEventRepository.existsById(eventId)) {
            Optional<InboxEvent> existingOpt = inboxEventRepository.findById(eventId);
            if (existingOpt.isEmpty() || !"FAILED".equalsIgnoreCase(existingOpt.get().getStatus())) {
                log.warn("Duplicate event skipped [id={}]", eventId);
                return;
            }
            inboxEvent = existingOpt.get();
            inboxEvent.setRetryCount(inboxEvent.getRetryCount() + 1);
            inboxEvent.setStatus("RECEIVED");
        }

        String sanitizedPayloadJson = serializePayload(sanitizePayloadForPersistence(request.getPayload()));

        // 2. Persist in inbox_event (sensitive OTP/secret fields are redacted before storage)
        if (inboxEvent == null) {
            inboxEvent = InboxEvent.builder()
                    .eventId(eventId)
                    .eventType(request.getEventType())
                    .sourceService(request.getSourceService())
                    .payload(sanitizedPayloadJson)
                    .traceId(request.getTraceId())
                    .status("RECEIVED")
                    .receivedAt(Instant.now())
                    .build();
        } else {
            inboxEvent.setPayload(sanitizedPayloadJson);
        }
        inboxEventRepository.save(inboxEvent);

        // 3. Process according to event type
        try {
            processEvent(request);
            inboxEvent.setStatus("PROCESSED");
            inboxEvent.setProcessedAt(Instant.now());
            inboxEventRepository.save(inboxEvent);

            // Audit log in event_log (SRS 3.2.1) with sensitive OTP fields redacted
            recordEventLog(request, sanitizedPayloadJson, "PROCESSED", null);
        } catch (Exception e) {
            log.error("Failed to process event [{}]: {}", eventId, e.getMessage(), e);
            inboxEvent.setStatus("FAILED");
            inboxEvent.setLastError(e.getMessage());
            inboxEventRepository.save(inboxEvent);
            recordEventLog(request, sanitizedPayloadJson, "FAILED", e.getMessage());
            throw e;
        }
    }

    private void processEvent(InternalEventRequest request) {
        String eventType = request.getEventType().toLowerCase();
        Map<String, Object> payload = request.getPayload();

        switch (eventType) {
            case "auction.bid.placed.v1", "auction.bid.placed", "auction.bid.outbid.v1" -> handleBidPlaced(request, payload);
            case "user.registration-otp-requested.v1" -> handleRegistrationOtpRequested(request, payload);
            case "user.registered.v1" -> handleUserRegistered(request, payload);
            case "user.updated.v1", "user.profile_updated.v1", "profile_updated" -> handleUserUpdated(request, payload);
            case "user.password-reset-requested.v1" -> handlePasswordResetRequested(request, payload);
            case "user.password-changed.v1", "user.password-reset.v1" -> handlePasswordChanged(request, payload);
            case "auction.settled.v1", "auction.ended.v1", "auction.won.v1", "auction.settled" -> handleAuctionSettled(request, payload);
            case "auction.failed.v1", "auction.failed" -> handleAuctionFailed(request, payload);
            case "auction.cancelled.v1", "auction.cancelled", "auction.payment.timeout.v1" -> handleAuctionCancelled(request, payload);
            case "order.created.v1" -> handleOrderCreated(request, payload);
            case "order.status_changed.v1" -> handleOrderStatusChanged(payload);
            case "order.paid.v1" -> handleOrderPaid(request, payload);
            case "order.cancelled.v1", "order.cancelled", "commerce.order_cancelled.v1" -> handleOrderCancelled(request, payload);
            case "order.refunded.v1", "order.refunded", "order.refund.v1", "order.refund_requested.v1",
                 "commerce.refund_approved.v1", "commerce.order_refunded.v1"
                    -> handleOrderRefund(request, payload);
            case "user.reputation.penalty.applied.v1" -> handleReputationPenalty(request, payload);
            case "catalog.category_mapping_reviewed.v1" -> handleCategoryMappingReviewed(request, payload);
            case "catalog.category_mapping_requested.v1" -> handleCategoryMappingRequested(request, payload);
            case "user.seller_registration_submitted.v1" -> handleSellerRegistrationSubmitted(request, payload);
            case "user.seller_registration_reviewed.v1", "store_approved", "store_rejected",
                 "user.store_approved.v1", "user.store_rejected.v1", "user.store_registration_reviewed.v1"
                    -> handleSellerRegistrationReviewed(request, payload);
            case "user.wallet_topup_completed.v1" -> handleWalletTopupCompleted(request, payload);
            case "user.withdraw-otp-requested.v1" -> handleWithdrawOtpRequested(request, payload);
            case "catalog.product_created.v1", "product_created"
                    -> handleDataChangeEvent(request, payload, NotificationType.PRODUCT_CREATED, "Sản phẩm mới đã được tạo", "Sản phẩm của bạn đã được tạo thành công.");
            case "catalog.product_updated.v1", "product_updated"
                    -> handleDataChangeEvent(request, payload, NotificationType.PRODUCT_UPDATED, "Cập nhật sản phẩm", "Thông tin sản phẩm đã được cập nhật.");
            case "catalog.product_deleted.v1", "product_deleted"
                    -> handleDataChangeEvent(request, payload, NotificationType.PRODUCT_DELETED, "Xóa sản phẩm", "Sản phẩm đã được xóa khỏi hệ thống.");
            case "commerce.voucher_created.v1", "voucher_created"
                    -> handleDataChangeEvent(request, payload, NotificationType.VOUCHER_CREATED, "Voucher mới được tạo", "Mã giảm giá mới đã được tạo thành công.");
            case "commerce.voucher_updated.v1", "voucher_updated"
                    -> handleDataChangeEvent(request, payload, NotificationType.VOUCHER_UPDATED, "Cập nhật voucher", "Mã giảm giá đã được cập nhật thông tin.");
            case "commerce.voucher_deleted.v1", "voucher_deleted"
                    -> handleDataChangeEvent(request, payload, NotificationType.VOUCHER_DELETED, "Hủy voucher", "Mã giảm giá đã được gỡ bỏ khỏi hệ thống.");
            case "catalog.category_updated.v1", "category_updated"
                    -> handleDataChangeEvent(request, payload, NotificationType.CATEGORY_UPDATED, "Cập nhật danh mục", "Thông tin danh mục đã được cập nhật.");
            case "catalog.category_deleted.v1", "category_deleted"
                    -> handleDataChangeEvent(request, payload, NotificationType.CATEGORY_DELETED, "Xóa danh mục", "Danh mục đã được xóa.");
            case "user.address_updated.v1", "address_updated"
                    -> handleDataChangeEvent(request, payload, NotificationType.ADDRESS_UPDATED, "Cập nhật địa chỉ", "Địa chỉ của bạn đã được cập nhật.");
            case "user.address_deleted.v1", "address_deleted"
                    -> handleDataChangeEvent(request, payload, NotificationType.ADDRESS_DELETED, "Xóa địa chỉ", "Địa chỉ đã được xóa khỏi sổ địa chỉ của bạn.");
            default -> log.info("No notification handler configured for event type [{}]", eventType);
        }
    }

    private void handleRegistrationOtpRequested(InternalEventRequest request, Map<String, Object> payload) {
        Object userObj = payload.get("userId");
        UUID userId = userObj != null ? parseUuid(userObj.toString()) : null;
        String email = payload.get("email") != null ? payload.get("email").toString().trim() : null;
        String fullName = payload.get("fullName") != null ? payload.get("fullName").toString().trim() : "";
        Object codeObj = payload.get("otpCode") != null ? payload.get("otpCode") : payload.get("code");
        String otpCode = codeObj != null ? codeObj.toString() : "";

        if (email == null || email.isBlank()) {
            return;
        }
        if (userId == null) {
            userId = UUID.nameUUIDFromBytes(email.getBytes(StandardCharsets.UTF_8));
        }

        UserContact contact = userContactRepository.findByUserId(userId).orElse(
                UserContact.builder()
                        .userId(userId)
                        .email(email)
                        .fullName(fullName)
                        .emailStatus("VALID")
                        .locale("vi")
                        .build()
        );
        contact.setEmail(email);
        if (!fullName.isBlank()) {
            contact.setFullName(fullName);
        }
        contact.setUpdatedAt(Instant.now());
        userContactRepository.save(contact);

        Notification otpNotif = Notification.builder()
                .userId(userId)
                .type(NotificationType.REGISTRATION_OTP)
                .audience(NotificationAudience.SYSTEM)
                .title("Nexus Account Registration Verification Code")
                .content("A verification code to complete your account registration has been sent to your email. Please check your inbox (valid for 10 minutes).")
                .sourceEventId(request.getEventId())
                .isMandatory(true)
                .isRead(false)
                .createdAt(Instant.now())
                .build();

        Notification saved = notificationRepository.save(otpNotif);

        // OTP code is passed strictly in-memory for email rendering and never persisted or retried from DB
        dispatchEmail(saved.getId(), userId, "registration-otp", Map.of(
                "fullName", fullName,
                "otpCode", otpCode
        ), false);
    }

    private void handleWithdrawOtpRequested(InternalEventRequest request, Map<String, Object> payload) {
        Object userObj = payload.get("userId");
        UUID userId = userObj != null ? parseUuid(userObj.toString()) : null;
        String email = payload.get("email") != null ? payload.get("email").toString().trim() : null;
        String fullName = payload.get("fullName") != null ? payload.get("fullName").toString().trim() : "";
        String walletType = payload.get("walletType") != null ? payload.get("walletType").toString().trim() : "BUYER";
        String rawAmount = payload.get("amount") != null ? formatCurrencyVnd(payload.get("amount")) : "";
        String amount = (!rawAmount.isBlank() && !rawAmount.toUpperCase(Locale.ROOT).contains("VND"))
                ? rawAmount + " VND"
                : rawAmount;
        String bankCode = payload.get("bankCode") != null ? payload.get("bankCode").toString().trim() : "";
        String bankAccountNumber = payload.get("bankAccountNumber") != null ? payload.get("bankAccountNumber").toString().trim() : "";
        String bankAccountHolder = payload.get("bankAccountHolder") != null ? payload.get("bankAccountHolder").toString().trim() : "";
        Object codeObj = payload.get("otpCode") != null ? payload.get("otpCode") : payload.get("code");
        String otpCode = codeObj != null ? codeObj.toString().trim() : "";

        if (userId == null || email == null || email.isBlank() || otpCode.isBlank()) {
            return;
        }

        UserContact contact = userContactRepository.findByUserId(userId).orElse(
                UserContact.builder()
                        .userId(userId)
                        .email(email)
                        .fullName(fullName)
                        .emailStatus("VALID")
                        .locale("vi")
                        .build()
        );
        contact.setEmail(email);
        if (!fullName.isBlank()) {
            contact.setFullName(fullName);
        }
        contact.setUpdatedAt(Instant.now());
        userContactRepository.save(contact);

        String maskedAccount = maskBankAccount(bankAccountNumber);
        String accountSuffix = maskedAccount.isEmpty() ? "" : " (" + maskedAccount + ")";

        Notification otpNotif = Notification.builder()
                .userId(userId)
                .type(NotificationType.WITHDRAW_OTP)
                .audience(NotificationAudience.SYSTEM)
                .title("Mã xác thực OTP rút tiền Ví NEXUS")
                .content("Yêu cầu xác thực rút " + amount + " về " + bankCode + accountSuffix
                        + " đã được gửi mã OTP tới email đăng ký của bạn (hiệu lực trong 5 phút). Nếu không phải bạn thực hiện, vui lòng đổi mật khẩu ngay.")
                .sourceEventId(request.getEventId())
                .isMandatory(true)
                .isRead(false)
                .createdAt(Instant.now())
                .build();

        Notification saved = notificationRepository.save(otpNotif);

        // OTP code is passed strictly in-memory for email rendering and never persisted or retried from DB
        dispatchEmail(saved.getId(), userId, "withdraw-otp", Map.of(
                "fullName", fullName,
                "walletType", walletType,
                "amount", amount,
                "bankCode", bankCode,
                "bankAccountNumber", bankAccountNumber,
                "bankAccountHolder", bankAccountHolder,
                "otpCode", otpCode
        ), false);
    }

    private void handleAuctionSettled(InternalEventRequest request, Map<String, Object> payload) {
        Object winnerObj = payload.get("winnerId") != null ? payload.get("winnerId") : payload.get("winningBidderId");
        Object sellerObj = payload.get("sellerId");

        // Resolve title with fallback chain: productNameSnapshot -> auctionTitle -> title -> "Sản phẩm đấu giá"
        Object titleObj = payload.get("productNameSnapshot");
        if (titleObj == null) {
            titleObj = payload.get("auctionTitle");
        }
        if (titleObj == null) {
            titleObj = payload.get("title");
        }
        String auctionTitle = titleObj != null ? titleObj.toString() : "Sản phẩm đấu giá";

        // Resolve amount with fallback chain: finalPrice -> winningAmount -> currentPrice -> "0"
        Object amountObj = payload.get("finalPrice");
        if (amountObj == null) {
            amountObj = payload.get("winningAmount");
        }
        if (amountObj == null) {
            amountObj = payload.get("currentPrice");
        }
        String winningAmount = formatCurrencyVnd(amountObj);

        Object deadlineObj = payload.get("paymentDeadlineAt");
        String deadlineNote = deadlineObj != null ? " Vui lòng thanh toán trước " + deadlineObj + "." : " Vui lòng tiến hành thanh toán để hoàn tất.";

        UUID winnerId = winnerObj != null ? parseUuid(winnerObj.toString()) : null;

        if (winnerId != null) {
            Notification wonNotif = Notification.builder()
                    .userId(winnerId)
                    .type(NotificationType.AUCTION_WON)
                    .audience(NotificationAudience.BUYER)
                    .title("Chúc mừng! Bạn đã thắng phiên đấu giá!")
                    .content("Bạn là người chiến thắng phiên đấu giá '" + auctionTitle + "' với mức giá " + winningAmount + " VND." + deadlineNote)
                    .sourceEventId(request.getEventId())
                    .isMandatory(true)
                    .isRead(false)
                    .createdAt(Instant.now())
                    .build();

            Notification saved = notificationRepository.save(wonNotif);

            // Mandatory notifications are always pushed via WebSocket
            webSocketPushPort.pushToUser(winnerId, NotificationResponse.from(saved));

            // Mandatory notifications always send Email
            dispatchEmail(saved.getId(), winnerId, "auction-won", Map.of(
                    "auctionTitle", auctionTitle,
                    "winningAmount", winningAmount
            ));
        }

        // Notify seller about auction settlement or conclusion
        if (sellerObj != null) {
            UUID sellerId = parseUuid(sellerObj.toString());
            if (sellerId != null && !sellerId.equals(winnerId)) {
                String sellerTitle = (winnerId != null)
                        ? "Phiên đấu giá của bạn đã kết thúc thành công!"
                        : "Phiên đấu giá kết thúc không có người thắng";
                String sellerContent = (winnerId != null)
                        ? "Phiên đấu giá '" + auctionTitle + "' đã kết thúc thành công với người thắng cuộc và mức giá " + winningAmount + " VND."
                        : "Phiên đấu giá '" + auctionTitle + "' đã kết thúc nhưng không có lượt đặt giá hợp lệ.";

                Notification sellerNotif = Notification.builder()
                        .userId(sellerId)
                        .type(NotificationType.AUCTION_ENDED)
                        .audience(NotificationAudience.SELLER)
                        .title(sellerTitle)
                        .content(sellerContent)
                        .sourceEventId(request.getEventId())
                        .isMandatory(false)
                        .isRead(false)
                        .createdAt(Instant.now())
                        .build();

                Notification savedSeller = notificationRepository.save(sellerNotif);
                if (isChannelEnabled(sellerId, "AUCTION", ChannelType.IN_APP, false)) {
                    webSocketPushPort.pushToUser(sellerId, NotificationResponse.from(savedSeller));
                }
            }
        }
    }

    private void handleAuctionFailed(InternalEventRequest request, Map<String, Object> payload) {
        Object sellerObj = payload.get("sellerId") != null ? payload.get("sellerId") : payload.get("userId");
        if (sellerObj == null) {
            return;
        }
        UUID sellerId = parseUuid(sellerObj.toString());
        if (sellerId == null) {
            return;
        }

        String auctionTitle = extractString(payload, "", "productNameSnapshot", "auctionTitle", "title").trim();
        String auctionId = payload.get("auctionId") != null ? payload.get("auctionId").toString().trim() : "";

        String subjectLabel;
        if (!auctionTitle.isEmpty()) {
            subjectLabel = "'" + auctionTitle + "'";
        } else if (!auctionId.isEmpty()) {
            subjectLabel = "#" + auctionId;
        } else {
            subjectLabel = "của bạn";
        }

        Notification sellerNotif = Notification.builder()
                .userId(sellerId)
                .type(NotificationType.AUCTION_ENDED)
                .audience(NotificationAudience.SELLER)
                .title("Phiên đấu giá kết thúc không có người thắng")
                .content("Phiên đấu giá " + subjectLabel + " đã kết thúc nhưng không có lượt đặt giá hợp lệ.")
                .sourceEventId(request.getEventId())
                .isMandatory(false)
                .isRead(false)
                .createdAt(Instant.now())
                .build();

        Notification saved = saveNotificationIdempotent(sellerNotif);
        if (saved != null && isChannelEnabled(sellerId, "AUCTION", ChannelType.IN_APP, false)) {
            webSocketPushPort.pushToUser(sellerId, NotificationResponse.from(saved));
        }
    }

    private void handleAuctionCancelled(InternalEventRequest request, Map<String, Object> payload) {
        Object userObj = payload.get("userId") != null ? payload.get("userId") : payload.get("sellerId");
        if (userObj == null) {
            return;
        }

        UUID userId = parseUuid(userObj.toString());
        if (userId == null) {
            return;
        }

        String auctionTitle = extractString(payload, "Auction Item", "auctionTitle");
        String reason = extractString(payload, "Administrative cancellation", "reason");

        Notification cancelNotif = Notification.builder()
                .userId(userId)
                .type(NotificationType.AUCTION_CANCELLED)
                .audience(NotificationAudience.BUYER)
                .title("Auction Cancelled")
                .content("The auction '" + auctionTitle + "' has been cancelled. Reason: " + reason)
                .sourceEventId(request.getEventId())
                .isMandatory(false)
                .isRead(false)
                .createdAt(Instant.now())
                .build();

        Notification saved = notificationRepository.save(cancelNotif);

        if (isChannelEnabled(userId, "AUCTION", ChannelType.IN_APP, false)) {
            webSocketPushPort.pushToUser(userId, NotificationResponse.from(saved));
        }
        if (isChannelEnabled(userId, "AUCTION", ChannelType.EMAIL, false)) {
            dispatchEmail(saved.getId(), userId, "generic", Map.of(
                    "subject", "[Nexus] Phiên đấu giá '" + auctionTitle + "' đã bị hủy",
                    "headline", "Phiên đấu giá đã bị hủy",
                    "content", "<p>Phiên đấu giá <b>" + escapeHtml(auctionTitle) + "</b> đã bị hủy.</p><p><b>Lý do:</b> " + escapeHtml(reason) + "</p>",
                    "actionPath", "/auctions",
                    "actionText", "Xem Các Phiên Đấu Giá Khác"
            ));
        }
    }

    private void handlePasswordChanged(InternalEventRequest request, Map<String, Object> payload) {
        Object userObj = payload.get("userId");
        if (userObj == null) {
            return;
        }

        UUID userId = parseUuid(userObj.toString());
        if (userId == null) {
            return;
        }

        String email = payload.get("email") != null ? payload.get("email").toString().trim() : null;
        String payloadFullName = payload.get("fullName") != null ? payload.get("fullName").toString().trim() : "";
        if (email != null && !email.isBlank()) {
            UserContact contact = userContactRepository.findByUserId(userId).orElse(
                    UserContact.builder()
                            .userId(userId)
                            .email(email)
                            .emailStatus("VALID")
                            .locale("vi")
                            .build()
            );
            contact.setEmail(email);
            if (!payloadFullName.isBlank()) {
                contact.setFullName(payloadFullName);
            }
            contact.setUpdatedAt(Instant.now());
            userContactRepository.save(contact);
        }

        Notification changedNotif = Notification.builder()
                .userId(userId)
                .type(NotificationType.PASSWORD_CHANGED)
                .audience(NotificationAudience.SYSTEM)
                .title("Nexus Security Alert: Password Changed")
                .content("The password for your Nexus account has been updated successfully. If you did not make this change, please contact support or reset your password immediately.")
                .sourceEventId(request.getEventId())
                .isMandatory(true) // Mandatory security alert
                .isRead(false)
                .createdAt(Instant.now())
                .build();

        Notification saved = notificationRepository.save(changedNotif);

        // Mandatory notifications are always pushed via WebSocket
        webSocketPushPort.pushToUser(userId, NotificationResponse.from(saved));

        // Mandatory notifications always send Email
        dispatchEmail(saved.getId(), userId, "password-changed", Map.of());
    }

    private void handleBidPlaced(InternalEventRequest request, Map<String, Object> payload) {
        Object prevBidderObj = payload.get("previousBidderId") != null
                ? payload.get("previousBidderId")
                : payload.get("previousHighestBidderId");
        if (prevBidderObj == null) {
            return;
        }

        UUID previousBidderId = parseUuid(prevBidderObj.toString());
        if (previousBidderId == null) {
            return;
        }

        Object bidderObj = payload.get("bidderId") != null
                ? payload.get("bidderId")
                : payload.get("newHighestBidderId");
        UUID bidderId = bidderObj != null ? parseUuid(bidderObj.toString()) : null;
        if (previousBidderId.equals(bidderId)) {
            return;
        }

        Object amountObj = payload.get("amount") != null ? payload.get("amount") : payload.get("newAmount");
        String amountStr = formatCurrencyVnd(amountObj);
        BigDecimal numericAmount = parseDecimal(amountObj);

        // Create Outbid notification
        Notification notification = Notification.builder()
                .userId(previousBidderId)
                .type(NotificationType.OUTBID)
                .audience(NotificationAudience.BUYER)
                .title("Bạn đã bị trả giá cao hơn!")
                .content("Giá thầu của bạn đã bị vượt qua bởi mức giá mới: " + amountStr + " VND.")
                .sourceEventId(request.getEventId())
                .isMandatory(false)
                .isRead(false)
                .createdAt(Instant.now())
                .build();

        Notification saved = saveNotificationIdempotent(notification);
        if (saved == null) {
            return;
        }

        // Check preference and push via WebSocket
        if (isChannelEnabled(previousBidderId, "OUTBID", ChannelType.IN_APP, false)) {
            webSocketPushPort.pushToUser(previousBidderId, NotificationResponse.from(saved));
        }

        // Check preference and dispatch Email
        if (isChannelEnabled(previousBidderId, "OUTBID", ChannelType.EMAIL, false)) {
            Map<String, Object> emailVars = new HashMap<>();
            String auctionTitle = extractString(payload, "Phiên đấu giá", "auctionTitle", "productNameSnapshot", "title");
            emailVars.put("auctionTitle", auctionTitle);
            emailVars.put("newAmount", numericAmount);
            emailVars.put("auctionId", extractString(payload, "", "auctionId"));
            dispatchEmail(saved.getId(), previousBidderId, "outbid", emailVars);
        }
    }

    private void handleUserRegistered(InternalEventRequest request, Map<String, Object> payload) {
        UUID userId = parseUuid(payload.get("userId") != null ? payload.get("userId").toString() : null);
        String email = payload.get("email") != null ? payload.get("email").toString() : null;
        String fullName = payload.get("fullName") != null ? payload.get("fullName").toString().trim() : "";

        if (userId != null && email != null) {
            // Save contact
            userContactRepository.save(UserContact.builder()
                    .userId(userId)
                    .email(email)
                    .fullName(fullName)
                    .locale("vi")
                    .emailStatus("VALID")
                    .updatedAt(Instant.now())
                    .build());

            String welcomeContent = fullName.isBlank()
                    ? "Chào mừng bạn đã tham gia nền tảng Nexus E-Commerce & Auction."
                    : "Chào mừng " + fullName + " đã tham gia nền tảng Nexus E-Commerce & Auction.";

            // Create Welcome In-App Notification
            Notification welcome = Notification.builder()
                    .userId(userId)
                    .type(NotificationType.WELCOME)
                    .audience(NotificationAudience.SYSTEM)
                    .title("Chào mừng đến với Nexus!")
                    .content(welcomeContent)
                    .sourceEventId(request.getEventId())
                    .isMandatory(false)
                    .isRead(false)
                    .createdAt(Instant.now())
                    .build();

            Notification saved = notificationRepository.save(welcome);
            webSocketPushPort.pushToUser(userId, NotificationResponse.from(saved));

            // Dispatch Welcome Email
            dispatchEmail(saved.getId(), userId, "welcome", Map.of("fullName", fullName));
        }
    }

    private void handleUserUpdated(InternalEventRequest request, Map<String, Object> payload) {
        UUID userId = parseUuid(payload.get("userId") != null ? payload.get("userId").toString() : null);
        String email = payload.get("email") != null ? payload.get("email").toString() : null;
        String fullName = payload.get("fullName") != null ? payload.get("fullName").toString() : null;

        if (userId == null) {
            return;
        }

        userContactRepository.findByUserId(userId).ifPresent(contact -> {
            if (email != null) contact.setEmail(email);
            if (fullName != null) contact.setFullName(fullName);
            contact.setUpdatedAt(Instant.now());
            userContactRepository.save(contact);
        });

        String title = extractString(payload, "Cập nhật hồ sơ cá nhân", "title");
        String content = extractString(payload, "Thông tin hồ sơ của bạn đã được cập nhật thành công.", "content");

        Notification profileNotif = Notification.builder()
                .userId(userId)
                .type(NotificationType.PROFILE_UPDATED)
                .audience(NotificationAudience.SYSTEM)
                .title(title)
                .content(content)
                .sourceEventId(request.getEventId())
                .isMandatory(false)
                .isRead(false)
                .createdAt(Instant.now())
                .build();

        Notification saved = saveNotificationIdempotent(profileNotif);
        if (saved != null) {
            webSocketPushPort.pushToUser(userId, NotificationResponse.from(saved));
        }
    }

    private void handlePasswordResetRequested(InternalEventRequest request, Map<String, Object> payload) {
        Object userObj = payload.get("userId");
        if (userObj == null) {
            return;
        }

        UUID userId = parseUuid(userObj.toString());
        if (userId == null) {
            return;
        }

        String email = payload.get("email") != null ? payload.get("email").toString().trim() : null;
        String payloadFullName = payload.get("fullName") != null ? payload.get("fullName").toString().trim() : "";
        Object codeObj = payload.get("resetCode") != null ? payload.get("resetCode") : payload.get("code");
        String otpCode = codeObj != null ? codeObj.toString() : "";

        if (email != null && !email.isBlank()) {
            UserContact contact = userContactRepository.findByUserId(userId).orElse(
                    UserContact.builder()
                            .userId(userId)
                            .email(email)
                            .emailStatus("VALID")
                            .locale("vi")
                            .build()
            );
            contact.setEmail(email);
            if (!payloadFullName.isBlank()) {
                contact.setFullName(payloadFullName);
            }
            contact.setUpdatedAt(Instant.now());
            userContactRepository.save(contact);
        }

        Notification resetNotif = Notification.builder()
                .userId(userId)
                .type(NotificationType.PASSWORD_RESET)
                .audience(NotificationAudience.SYSTEM)
                .title("Nexus Password Reset Verification Code")
                .content("A password reset verification code has been sent to your registered email (valid for 10 minutes). If you did not request this, please ignore or contact support.")
                .sourceEventId(request.getEventId())
                .isMandatory(true) // Mandatory notification
                .isRead(false)
                .createdAt(Instant.now())
                .build();

        Notification saved = notificationRepository.save(resetNotif);

        // OTP code is passed strictly in-memory for email rendering and never persisted or retried from DB
        dispatchEmail(saved.getId(), userId, "password-reset", Map.of(
                "otpCode", otpCode
        ), false);
    }

    private void handleOrderStatusChanged(Map<String, Object> payload) {
        if (payload == null) {
            return;
        }
        Object buyerObj = payload.get("buyerId") != null ? payload.get("buyerId") : payload.get("userId");
        UUID buyerId = buyerObj != null ? parseUuid(buyerObj.toString()) : null;
        Set<UUID> dispatchedUsers = new java.util.HashSet<>();

        if (buyerId != null) {
            webSocketPushPort.pushToUserDestination(buyerId, "/queue/orders", payload);
            dispatchedUsers.add(buyerId);
        }

        Object sellerIdsObj = payload.get("sellerIds");
        if (sellerIdsObj instanceof Iterable<?> sellerIterable) {
            for (Object item : sellerIterable) {
                if (item == null) {
                    continue;
                }
                try {
                    UUID sellerId = UUID.fromString(String.valueOf(item).trim());
                    if (dispatchedUsers.add(sellerId)) {
                        webSocketPushPort.pushToUserDestination(sellerId, "/queue/orders", payload);
                    }
                } catch (IllegalArgumentException ignored) {
                }
            }
        }

        webSocketPushPort.pushBroadcast("/topic/admin/orders", payload);
    }

    private void handleOrderPaid(InternalEventRequest request, Map<String, Object> payload) {
        Object userObj = payload.get("buyerId") != null ? payload.get("buyerId") : payload.get("userId");
        UUID buyerId = userObj != null ? parseUuid(userObj.toString()) : null;

        String orderId = payload.get("orderId") != null ? payload.get("orderId").toString().trim() : "";
        String orderNumber = payload.get("orderNumber") != null && !payload.get("orderNumber").toString().isBlank()
                ? payload.get("orderNumber").toString().trim()
                : orderId;
        String amount = formatCurrencyVnd(payload.get("totalAmount"));

        // 1. Notify Buyer
        if (buyerId != null) {
            Notification orderNotif = Notification.builder()
                    .userId(buyerId)
                    .type(NotificationType.ORDER_PAID)
                    .audience(NotificationAudience.BUYER)
                    .title("Thanh toán đơn hàng thành công!")
                    .content("Đơn hàng #" + orderNumber + " đã được thanh toán thành công số tiền " + amount + " VND.")
                    .sourceEventId(request.getEventId())
                    .isMandatory(true) // Mandatory notification
                    .isRead(false)
                    .createdAt(Instant.now())
                    .build();

            Notification saved = saveNotificationIdempotent(orderNotif);
            if (saved != null) {
                // Mandatory notifications are always pushed via WebSocket
                webSocketPushPort.pushToUser(buyerId, NotificationResponse.from(saved));

                // Mandatory notifications always send Email
                Map<String, Object> emailVars = new HashMap<>();
                emailVars.put("orderId", orderId);
                emailVars.put("orderNumber", orderNumber);
                emailVars.put("totalAmount", amount);
                dispatchEmail(saved.getId(), buyerId, "order-paid", emailVars);
            }
        }

        // 2. Notify All Distinct Sellers
        Set<UUID> targetSellerIds = new LinkedHashSet<>();
        Object sellerIdsObj = payload.get("sellerIds");
        if (sellerIdsObj instanceof Collection<?> list) {
            for (Object item : list) {
                if (item != null) {
                    UUID sid = parseUuid(item.toString());
                    if (sid != null) targetSellerIds.add(sid);
                }
            }
        }
        Object singleSellerObj = payload.get("sellerId");
        if (singleSellerObj != null) {
            UUID sid = parseUuid(singleSellerObj.toString());
            if (sid != null) targetSellerIds.add(sid);
        }
        Object itemsObj = payload.get("items");
        if (itemsObj instanceof Collection<?> items) {
            for (Object itemObj : items) {
                if (itemObj instanceof Map<?, ?> map && map.get("sellerId") != null) {
                    UUID sid = parseUuid(map.get("sellerId").toString());
                    if (sid != null) targetSellerIds.add(sid);
                }
            }
        }

        for (UUID sellerId : targetSellerIds) {
            if (buyerId != null && sellerId.equals(buyerId)) {
                continue;
            }
            Notification sellerNotif = Notification.builder()
                    .userId(sellerId)
                    .type(NotificationType.ORDER_PAID)
                    .audience(NotificationAudience.SELLER)
                    .title("Đơn hàng mới đã được thanh toán!")
                    .content("Đơn hàng #" + orderNumber + " đã được người mua thanh toán thành công. Vui lòng chuẩn bị và đóng gói đơn hàng.")
                    .sourceEventId(request.getEventId())
                    .isMandatory(true)
                    .isRead(false)
                    .createdAt(Instant.now())
                    .build();

            Notification savedSeller = saveNotificationIdempotent(sellerNotif);
            if (savedSeller != null) {
                webSocketPushPort.pushToUser(sellerId, NotificationResponse.from(savedSeller));
            }
        }
    }

    private void handleOrderCreated(InternalEventRequest request, Map<String, Object> payload) {
        Object userObj = payload.get("buyerId") != null ? payload.get("buyerId") : payload.get("userId");
        if (userObj == null) return;

        UUID buyerId = parseUuid(userObj.toString());
        if (buyerId == null) return;

        String orderId = payload.get("orderId") != null ? payload.get("orderId").toString() : "";
        String orderNumber = payload.get("orderNumber") != null ? payload.get("orderNumber").toString() : orderId;

        Notification orderNotif = Notification.builder()
                .userId(buyerId)
                .type(NotificationType.ORDER_CREATED)
                .audience(NotificationAudience.BUYER)
                .title("Đơn hàng mới đã được tạo")
                .content("Đơn hàng #" + orderNumber + " đã được tạo thành công. Vui lòng hoàn tất thanh toán để đơn hàng được xử lý.")
                .sourceEventId(request.getEventId())
                .isMandatory(false)
                .isRead(false)
                .createdAt(Instant.now())
                .build();

        Notification saved = notificationRepository.save(orderNotif);
        webSocketPushPort.pushToUser(buyerId, NotificationResponse.from(saved));
    }

    private void handleOrderCancelled(InternalEventRequest request, Map<String, Object> payload) {
        Object userObj = payload.get("buyerId") != null ? payload.get("buyerId") : payload.get("userId");
        if (userObj == null) {
            userObj = payload.get("customerUserId");
        }
        if (userObj == null) {
            log.warn("Order cancelled event [{}] missing buyerId/userId, skipping notification", request.getEventId());
            return;
        }

        UUID userId = parseUuid(userObj.toString());
        if (userId == null) {
            return;
        }

        String rawOrderId = payload.get("orderId") != null ? payload.get("orderId").toString().trim() : "";
        Object orderRefObj = payload.get("orderNumber") != null && !payload.get("orderNumber").toString().isBlank()
                ? payload.get("orderNumber")
                : payload.get("orderId");
        String orderRef = orderRefObj != null ? orderRefObj.toString().trim() : "N/A";

        Object reasonObj = payload.get("reason") != null ? payload.get("reason") : payload.get("reasonCode");
        String reason = reasonObj != null ? reasonObj.toString() : "Đã bị hủy theo yêu cầu hoặc quá hạn thanh toán";

        Notification cancelNotif = Notification.builder()
                .userId(userId)
                .type(NotificationType.ORDER_CANCELLED)
                .audience(NotificationAudience.BUYER)
                .title("Đơn hàng #" + orderRef + " đã bị hủy")
                .content("Đơn hàng #" + orderRef + " của bạn đã bị hủy. Lý do: " + reason)
                .sourceEventId(request.getEventId())
                .isMandatory(true) // Mandatory notification
                .isRead(false)
                .createdAt(Instant.now())
                .build();

        Notification saved = notificationRepository.save(cancelNotif);
        webSocketPushPort.pushToUser(userId, NotificationResponse.from(saved));

        Map<String, Object> emailVars = new HashMap<>();
        emailVars.put("orderId", rawOrderId);
        emailVars.put("orderNumber", orderRef);
        emailVars.put("reason", reason);
        dispatchEmail(saved.getId(), userId, "order-cancelled", emailVars);

        // Notify seller if present in payload
        Object sellerObj = payload.get("sellerId");
        if (sellerObj != null) {
            UUID sellerId = parseUuid(sellerObj.toString());
            if (sellerId != null && !sellerId.equals(userId)) {
                Notification sellerNotif = Notification.builder()
                        .userId(sellerId)
                        .type(NotificationType.ORDER_CANCELLED)
                        .audience(NotificationAudience.SELLER)
                        .title("Đơn hàng #" + orderRef + " đã bị hủy")
                        .content("Đơn hàng #" + orderRef + " từ người mua đã bị hủy. Lý do: " + reason)
                        .sourceEventId(request.getEventId())
                        .isMandatory(false)
                        .isRead(false)
                        .createdAt(Instant.now())
                        .build();

                Notification savedSeller = notificationRepository.save(sellerNotif);
                if (isChannelEnabled(sellerId, "ORDER", ChannelType.IN_APP, false)) {
                    webSocketPushPort.pushToUser(sellerId, NotificationResponse.from(savedSeller));
                }
            }
        }
    }

    private void handleOrderRefund(InternalEventRequest request, Map<String, Object> payload) {
        Object userObj = payload.get("buyerId") != null ? payload.get("buyerId") : payload.get("userId");
        if (userObj == null) {
            userObj = payload.get("customerUserId");
        }
        if (userObj == null) {
            log.warn("Order refund event [{}] missing buyerId/userId, skipping notification", request.getEventId());
            return;
        }

        UUID userId = parseUuid(userObj.toString());
        if (userId == null) {
            return;
        }

        String rawOrderId = payload.get("orderId") != null ? payload.get("orderId").toString().trim() : "";
        Object orderRefObj = payload.get("orderNumber") != null && !payload.get("orderNumber").toString().isBlank()
                ? payload.get("orderNumber")
                : payload.get("orderId");
        String orderRef = orderRefObj != null ? orderRefObj.toString().trim() : "N/A";

        Object amountObj = payload.get("amount") != null ? payload.get("amount") : payload.get("refundAmount");
        if (amountObj == null) {
            amountObj = payload.get("totalAmount");
        }
        String amount = formatCurrencyVnd(amountObj);

        Object reasonObj = payload.get("reason");
        String reason = reasonObj != null ? reasonObj.toString() : "Hoàn tiền cho đơn hàng";

        Notification refundNotif = Notification.builder()
                .userId(userId)
                .type(NotificationType.ORDER_REFUND)
                .audience(NotificationAudience.BUYER)
                .title("Hoàn tiền đơn hàng #" + orderRef)
                .content("Bạn đã được hoàn số tiền " + amount + " VND cho đơn hàng #" + orderRef + ". Lý do: " + reason)
                .sourceEventId(request.getEventId())
                .isMandatory(true) // Mandatory notification
                .isRead(false)
                .createdAt(Instant.now())
                .build();

        Notification saved = notificationRepository.save(refundNotif);
        webSocketPushPort.pushToUser(userId, NotificationResponse.from(saved));

        Map<String, Object> emailVars = new HashMap<>();
        emailVars.put("orderId", rawOrderId);
        emailVars.put("orderNumber", orderRef);
        emailVars.put("refundAmount", amount);
        emailVars.put("reason", reason);
        dispatchEmail(saved.getId(), userId, "order-refund", emailVars);
    }

    private void dispatchEmail(UUID notificationId, UUID userId, String templateName, Map<String, Object> variables) {
        dispatchEmail(notificationId, userId, templateName, variables, true);
    }

    private void dispatchEmail(UUID notificationId, UUID userId, String templateName, Map<String, Object> variables, boolean retryable) {
        try {
            UserContact contact = resolveOrBackfillContact(userId);
            if (contact == null || !contact.isDeliverable()) {
                log.info("User contact not deliverable or missing for [{}], skipping email dispatch", userId);
                return;
            }

            Map<String, Object> fullVars = new HashMap<>(variables != null ? variables : Map.of());
            if (!fullVars.containsKey("fullName")
                    || fullVars.get("fullName") == null
                    || fullVars.get("fullName").toString().isBlank()) {
                if (contact.getFullName() != null && !contact.getFullName().isBlank()) {
                    fullVars.put("fullName", contact.getFullName());
                }
            }

            Locale locale = Locale.forLanguageTag(contact.getLocale() != null ? contact.getLocale() : "vi");
            String renderedSubject = null;
            try {
                renderedSubject = templateRendererPort.renderSubject(templateName, fullVars, locale);
            } catch (Exception ex) {
                log.warn("Failed to pre-render email subject for template [{}]: {}", templateName, ex.getMessage());
            }

            NotificationChannelJpaEntity channel = NotificationChannelJpaEntity.builder()
                    .notificationId(notificationId)
                    .channel("EMAIL")
                    .recipient(contact.getEmail())
                    .status("PENDING")
                    .retryCount(0)
                    .retryLimit(retryable ? 3 : 1)
                    .isRetryable(retryable)
                    .nextRetryAt(null)
                    .templateName(templateName)
                    .templateVars(retryable ? serializePayload(sanitizePayloadForPersistence(fullVars)) : null)
                    .renderedSubject(truncateSubject(renderedSubject))
                    .createdAt(Instant.now())
                    .updatedAt(Instant.now())
                    .build();

            channel = channelRepository.save(channel);

            try {
                String html = templateRendererPort.renderHtml(templateName, fullVars, locale);
                String subject = renderedSubject != null
                        ? renderedSubject
                        : templateRendererPort.renderSubject(templateName, fullVars, locale);
                if (renderedSubject == null && subject != null) {
                    channel.setRenderedSubject(truncateSubject(subject));
                }

                emailSenderPort.sendHtmlEmail(contact.getEmail(), subject, html);

                int attemptNo = channelRepository.findMaxAttemptNo(channel.getId()) + 1;
                channel.setStatus("SENT");
                channel.setRetryCount(attemptNo);
                channel.setSentAt(Instant.now());
                channel.setUpdatedAt(Instant.now());
                channelRepository.save(channel);

                channelRepository.recordAttempt(NotificationDeliveryAttemptJpaEntity.builder()
                        .notificationChannelId(channel.getId())
                        .attemptNo(attemptNo)
                        .status("SENT")
                        .startedAt(Instant.now())
                        .finishedAt(Instant.now())
                        .build());
            } catch (Exception e) {
                int attemptNo = channelRepository.findMaxAttemptNo(channel.getId()) + 1;
                channel.setRetryCount(attemptNo);
                channel.setErrorMessage(e.getMessage());
                channel.setUpdatedAt(Instant.now());
                if (retryable) {
                    log.warn("Immediate email dispatch failed for channel [{}]: {}. Scheduled for retry", channel.getId(), e.getMessage());
                    channel.setStatus("PENDING");
                    channel.setNextRetryAt(Instant.now().plus(Duration.ofMinutes(1)));
                } else {
                    log.warn("Immediate non-retryable email dispatch failed for channel [{}]: {}. Marked FAILED without retry", channel.getId(), e.getMessage());
                    channel.setStatus("FAILED");
                    channel.setRetryable(false);
                    channel.setFailedAt(Instant.now());
                    channel.setNextRetryAt(null);
                }
                channelRepository.save(channel);

                channelRepository.recordAttempt(NotificationDeliveryAttemptJpaEntity.builder()
                        .notificationChannelId(channel.getId())
                        .attemptNo(attemptNo)
                        .status("FAILED")
                        .errorMessage(e.getMessage())
                        .startedAt(Instant.now())
                        .finishedAt(Instant.now())
                        .build());
            }
        } catch (Exception e) {
            log.warn("Non-fatal error dispatching email for notification [{}], user [{}]: {}",
                    notificationId, userId, e.getMessage());
        }
    }

    private void handleReputationPenalty(InternalEventRequest request, Map<String, Object> payload) {
        Object userObj = payload.get("userId");
        if (userObj == null) return;

        UUID userId = parseUuid(userObj.toString());
        if (userId == null) return;

        Object penaltyObj = payload.get("penaltyPoints") != null
                ? payload.get("penaltyPoints")
                : payload.get("penalty");
        String points = "0";
        if (penaltyObj != null) {
            try {
                points = String.valueOf(Math.abs(Long.parseLong(penaltyObj.toString())));
            } catch (NumberFormatException e) {
                points = penaltyObj.toString();
            }
        }
        String reason = payload.get("reason") != null ? payload.get("reason").toString().trim() : "";

        String content = reason.isBlank()
                ? "Tài khoản của bạn vừa bị trừ " + points + " điểm uy tín."
                : "Tài khoản của bạn vừa bị trừ " + points + " điểm uy tín. Lý do: " + reason;

        Notification penaltyNotif = Notification.builder()
                .userId(userId)
                .type(NotificationType.REPUTATION_PENALTY)
                .audience(NotificationAudience.SYSTEM)
                .title("Cảnh báo: Bạn bị trừ điểm uy tín")
                .content(content)
                .sourceEventId(request.getEventId())
                .isMandatory(false)
                .isRead(false)
                .createdAt(Instant.now())
                .build();

        Notification saved = notificationRepository.save(penaltyNotif);
        if (isChannelEnabled(userId, "REPUTATION_PENALTY", ChannelType.IN_APP, false)) {
            webSocketPushPort.pushToUser(userId, NotificationResponse.from(saved));
        }
        if (isChannelEnabled(userId, "REPUTATION_PENALTY", ChannelType.EMAIL, false)) {
            dispatchEmail(saved.getId(), userId, "generic", Map.of(
                    "subject", "[Nexus] Cảnh báo: Bạn bị trừ điểm uy tín",
                    "headline", "Cảnh báo trừ điểm uy tín",
                    "content", "<p>" + escapeHtml(content) + "</p>",
                    "actionPath", "/profile",
                    "actionText", "Kiểm Tra Điểm Uy Tín"
            ));
        }
    }

    private void handleCategoryMappingReviewed(InternalEventRequest request, Map<String, Object> payload) {
        Object sellerObj = payload.get("sellerId");
        if (sellerObj == null) {
            return;
        }

        UUID sellerId = parseUuid(sellerObj.toString());
        if (sellerId == null) {
            return;
        }

        String status = extractString(payload, "REVIEWED", "status").toUpperCase(Locale.ROOT);
        boolean isApproved = "APPROVED".equalsIgnoreCase(status);
        String reason = payload.get("reviewReason") != null ? payload.get("reviewReason").toString().trim() : "";
        Object storeCatObj = payload.get("storeCategoryId");
        Object globalCatObj = payload.get("globalCategoryId");

        String storeCategoryId = storeCatObj != null ? storeCatObj.toString() : "";
        String globalCategoryId = globalCatObj != null ? globalCatObj.toString() : "";
        String storeCategoryName = payload.get("storeCategoryName") != null ? payload.get("storeCategoryName").toString() : null;
        String globalCategoryName = payload.get("globalCategoryName") != null ? payload.get("globalCategoryName").toString() : null;

        String title = isApproved
                ? "Danh mục cửa hàng đã được phê duyệt!"
                : "Yêu cầu liên kết danh mục bị từ chối";

        String content = isApproved
                ? "Yêu cầu liên kết danh mục cửa hàng của bạn đã được phê duyệt. Bạn đã có thể bắt đầu đăng bán sản phẩm."
                : ("Yêu cầu liên kết danh mục bị từ chối. " + (reason.isBlank() ? "Vui lòng kiểm tra lại sự tương thích và gửi lại yêu cầu." : "Lý do: " + reason));

        Notification notification = Notification.builder()
                .userId(sellerId)
                .type(NotificationType.CATEGORY_MAPPING_REVIEWED)
                .audience(NotificationAudience.SELLER)
                .title(title)
                .content(content)
                .sourceEventId(request.getEventId())
                .isMandatory(true) // Category review status is a mandatory operational notification
                .isRead(false)
                .createdAt(Instant.now())
                .build();

        Notification saved = notificationRepository.save(notification);

        // Real-time Push via WebSocket to Seller
        webSocketPushPort.pushToUser(sellerId, NotificationResponse.from(saved));

        // Dispatch Email with Partner Console template
        Map<String, Object> emailVars = new HashMap<>();
        emailVars.put("status", status);
        emailVars.put("isApproved", isApproved);
        emailVars.put("reviewReason", reason);
        emailVars.put("storeCategoryId", storeCategoryId);
        emailVars.put("globalCategoryId", globalCategoryId);
        if (storeCategoryName != null) emailVars.put("storeCategoryName", storeCategoryName);
        if (globalCategoryName != null) emailVars.put("globalCategoryName", globalCategoryName);

        dispatchEmail(saved.getId(), sellerId, "category-mapping-reviewed", emailVars);
    }

    private void handleCategoryMappingRequested(InternalEventRequest request, Map<String, Object> payload) {
        // Broadcast to admin notification topic so online admin dashboard receives instant alert badge
        Map<String, Object> adminNotice = new HashMap<>(payload);
        adminNotice.put("type", NotificationType.CATEGORY_MAPPING_REQUESTED.name());
        adminNotice.put("title", "Yêu cầu duyệt danh mục mới từ Người bán");
        adminNotice.put("content", "Một người bán vừa gửi yêu cầu liên kết danh mục cửa hàng mới cần xét duyệt.");
        adminNotice.put("createdAt", Instant.now().toString());

        webSocketPushPort.pushBroadcast("/topic/admin/notifications", adminNotice);
    }

    private void handleSellerRegistrationSubmitted(InternalEventRequest request, Map<String, Object> payload) {
        String storeName = extractString(payload, "Cửa hàng mới", "storeName");
        String storeSlug = extractString(payload, "", "storeSlug");
        String contactEmail = extractString(payload, "", "contactEmail");

        // 1. Alert Admin via WebSocket Broadcast
        Map<String, Object> adminNotice = new HashMap<>(payload);
        adminNotice.put("type", NotificationType.STORE_REGISTRATION_SUBMITTED.name());
        adminNotice.put("title", "Đơn đăng ký Store mới đang chờ duyệt");
        adminNotice.put("content", "Người dùng (" + contactEmail + ") vừa gửi đơn mở gian hàng '" + storeName + "' (" + storeSlug + ").");
        adminNotice.put("createdAt", Instant.now().toString());

        webSocketPushPort.pushBroadcast("/topic/admin/notifications", adminNotice);

        // 2. Notify Buyer
        Object userObj = payload.get("userId");
        if (userObj != null) {
            UUID userId = parseUuid(userObj.toString());
            if (userId != null) {
                Notification buyerNotif = Notification.builder()
                        .userId(userId)
                        .type(NotificationType.STORE_REGISTRATION_SUBMITTED)
                        .audience(NotificationAudience.SELLER)
                        .title("Hồ sơ đăng ký Cửa hàng đã được gửi")
                        .content("Đơn đăng ký mở gian hàng '" + storeName + "' của bạn đã được tiếp nhận và đang chờ Quản trị viên xét duyệt.")
                        .sourceEventId(request.getEventId())
                        .isMandatory(false)
                        .isRead(false)
                        .createdAt(Instant.now())
                        .build();

                Notification saved = notificationRepository.save(buyerNotif);
                webSocketPushPort.pushToUser(userId, NotificationResponse.from(saved));
            }
        }
    }

    private void handleSellerRegistrationReviewed(InternalEventRequest request, Map<String, Object> payload) {
        Object userObj = payload.get("userId");
        if (userObj == null) return;
        UUID userId = parseUuid(userObj.toString());
        if (userId == null) return;

        boolean approved = Boolean.parseBoolean(String.valueOf(payload.getOrDefault("approved", false)));
        String eventType = request.getEventType() != null ? request.getEventType().toLowerCase() : "";
        if (eventType.contains("approved") || "store_approved".equals(eventType)) {
            approved = true;
        } else if (eventType.contains("rejected") || "store_rejected".equals(eventType)) {
            approved = false;
        }

        String storeName = extractString(payload, "Cửa hàng", "storeName");
        String rejectionReason = extractString(payload, "", "rejectionReason");

        NotificationType notifType = approved ? NotificationType.STORE_APPROVED : NotificationType.STORE_REJECTED;
        String title = approved ? "Chúc mừng! Gian hàng của bạn đã được phê duyệt" : "Hồ sơ đăng ký Gian hàng chưa được duyệt";
        String content = approved
                ? "Gian hàng '" + storeName + "' của bạn đã được kích hoạt thành công. Bạn đã nhận quyền Bán hàng (SELLER) và Ví Người bán."
                : "Rất tiếc, đơn đăng ký gian hàng '" + storeName + "' chưa được phê duyệt. Lý do: " + rejectionReason + ". Bạn có thể chỉnh sửa hồ sơ và gửi lại.";

        Notification reviewNotif = Notification.builder()
                .userId(userId)
                .type(notifType)
                .audience(NotificationAudience.SELLER)
                .title(title)
                .content(content)
                .sourceEventId(request.getEventId())
                .isMandatory(true)
                .isRead(false)
                .createdAt(Instant.now())
                .build();

        Notification saved = notificationRepository.save(reviewNotif);
        webSocketPushPort.pushToUser(userId, NotificationResponse.from(saved));

        dispatchEmail(saved.getId(), userId, "generic", Map.of(
                "subject", "[Nexus] " + title,
                "headline", title,
                "content", "<p>" + escapeHtml(content) + "</p>",
                "actionPath", approved ? "/seller/dashboard" : "/store/register",
                "actionText", approved ? "Vào Kênh Người Bán" : "Cập Nhật Hồ Sơ"
        ));
    }

    private void handleDataChangeEvent(
            InternalEventRequest request,
            Map<String, Object> payload,
            NotificationType type,
            String defaultTitle,
            String defaultContent
    ) {
        Object userObj = payload.get("userId");
        if (userObj == null) userObj = payload.get("sellerId");
        if (userObj == null) return;

        UUID userId = parseUuid(userObj.toString());
        if (userId == null) return;

        String title = extractString(payload, defaultTitle, "title");
        String content = extractString(payload, defaultContent, "content");

        NotificationAudience audience = NotificationAudience.SYSTEM;
        if (type == NotificationType.PRODUCT_CREATED || type == NotificationType.PRODUCT_UPDATED || type == NotificationType.PRODUCT_DELETED
                || type == NotificationType.VOUCHER_CREATED || type == NotificationType.VOUCHER_UPDATED || type == NotificationType.VOUCHER_DELETED) {
            audience = NotificationAudience.SELLER;
        }

        Notification notif = Notification.builder()
                .userId(userId)
                .type(type)
                .audience(audience)
                .title(title)
                .content(content)
                .sourceEventId(request.getEventId())
                .isMandatory(false)
                .isRead(false)
                .createdAt(Instant.now())
                .build();

        Notification saved = notificationRepository.save(notif);
        webSocketPushPort.pushToUser(userId, NotificationResponse.from(saved));
    }

    private void handleWalletTopupCompleted(InternalEventRequest request, Map<String, Object> payload) {
        Object userObj = payload.get("userId");
        if (userObj == null) return;
        UUID userId = parseUuid(userObj.toString());
        if (userId == null) return;

        String walletType = extractString(payload, "BUYER", "walletType");
        Object amountObj = payload.get("amount");
        String amountText = formatCurrencyVnd(amountObj);
        String txnRef = extractString(payload, "", "txnRef");

        String title = "Nạp tiền Ví thành công";
        String content = "Ví " + walletType + " của bạn đã được nạp thành công số tiền " + amountText + " VND qua VNPay (Mã GD: " + txnRef + ").";

        NotificationAudience audience = "SELLER".equalsIgnoreCase(walletType)
                ? NotificationAudience.SELLER
                : NotificationAudience.BUYER;

        Notification topupNotif = Notification.builder()
                .userId(userId)
                .type(NotificationType.WALLET_TOPUP)
                .audience(audience)
                .title(title)
                .content(content)
                .sourceEventId(request.getEventId())
                .isMandatory(false)
                .isRead(false)
                .createdAt(Instant.now())
                .build();

        Notification saved = saveNotificationIdempotent(topupNotif);
        if (saved == null) {
            return;
        }
        webSocketPushPort.pushToUser(userId, NotificationResponse.from(saved));

        if (isChannelEnabled(userId, "WALLET_TOPUP", ChannelType.EMAIL, false)) {
            dispatchEmail(saved.getId(), userId, "generic", Map.of(
                    "subject", "[Nexus] Nạp tiền Ví thành công",
                    "headline", title,
                    "content", "<p>" + escapeHtml(content) + "</p>",
                    "actionPath", "/wallet",
                    "actionText", "Xem Số Dư Ví"
            ));
        }
    }

    private boolean isChannelEnabled(UUID userId, String type, ChannelType channel, boolean isMandatory) {
        if (isMandatory) {
            return true;
        }

        NotificationPreference pref = preferenceRepository.findByUserIdAndNotificationType(userId, type)
                .orElse(null);

        if (pref == null) {
            return true; // Default is enabled
        }

        return switch (channel) {
            case IN_APP -> pref.isInAppEnabled();
            case EMAIL -> pref.isEmailEnabled();
            case PUSH -> pref.isPushEnabled();
        };
    }

    private void recordEventLog(InternalEventRequest request, String payloadJson, String action, String errorMessage) {
        try {
            EventLogJpaEntity logEntity = EventLogJpaEntity.builder()
                    .eventId(request.getEventId())
                    .eventType(request.getEventType())
                    .source(request.getSourceService())
                    .traceId(request.getTraceId())
                    .action(action)
                    .message(errorMessage != null ? errorMessage : "Handled successfully")
                    .payload(payloadJson)
                    .occurredAt(Instant.now())
                    .build();
            eventLogRepository.save(logEntity);
        } catch (Exception e) {
            log.warn("Failed to record event log: {}", e.getMessage());
        }
    }

    private Notification saveNotificationIdempotent(Notification notification) {
        if (notification.getSourceEventId() != null
                && notification.getUserId() != null
                && notification.getType() != null
                && notificationRepository.existsBySourceEventIdAndUserIdAndType(
                        notification.getSourceEventId(),
                        notification.getUserId(),
                        notification.getType().name())) {
            log.info("Notification already exists for sourceEventId=[{}], userId=[{}], type=[{}]; skipping duplicate insert",
                    notification.getSourceEventId(), notification.getUserId(), notification.getType());
            return null;
        }
        return notificationRepository.save(notification);
    }

    private UserContact resolveOrBackfillContact(UUID userId) {
        try {
            UserContact existing = userContactRepository.findByUserId(userId).orElse(null);
            boolean missingFullName = existing != null
                    && (existing.getFullName() == null || existing.getFullName().isBlank());
            if (existing != null && !missingFullName) {
                return existing;
            }
            if (userContactLookupPort == null) {
                return existing;
            }
            Optional<UserContact> lookedUpOpt = userContactLookupPort.lookup(userId);
            if (lookedUpOpt.isEmpty()) {
                return existing;
            }
            UserContact lookedUp = lookedUpOpt.get();
            if (existing == null) {
                return userContactRepository.save(lookedUp);
            }
            if (lookedUp.getFullName() != null && !lookedUp.getFullName().isBlank()) {
                existing.setFullName(lookedUp.getFullName().trim());
                if ((existing.getEmail() == null || existing.getEmail().isBlank()) && lookedUp.getEmail() != null) {
                    existing.setEmail(lookedUp.getEmail());
                }
                existing.setUpdatedAt(Instant.now());
                return userContactRepository.save(existing);
            }
            return existing;
        } catch (Exception e) {
            log.warn("Failed to resolve/backfill user contact for [{}]: {}", userId, e.getMessage());
            return null;
        }
    }

    static String formatCurrencyVnd(Object amountObj) {
        if (amountObj == null) {
            return "0";
        }
        String raw = amountObj.toString().trim();
        if (raw.isEmpty()) {
            return "0";
        }
        BigDecimal value;
        try {
            if (amountObj instanceof BigDecimal bd) {
                value = bd;
            } else if (amountObj instanceof Integer || amountObj instanceof Long || amountObj instanceof Short || amountObj instanceof Byte) {
                value = BigDecimal.valueOf(((Number) amountObj).longValue());
            } else {
                value = new BigDecimal(raw);
            }
        } catch (NumberFormatException ex) {
            return raw;
        }

        BigDecimal normalized = value.stripTrailingZeros();
        DecimalFormatSymbols symbols = new DecimalFormatSymbols(Locale.ROOT);
        symbols.setGroupingSeparator('.');
        symbols.setDecimalSeparator(',');
        DecimalFormat formatter;
        if (normalized.scale() <= 0) {
            formatter = new DecimalFormat("#,##0", symbols);
            return formatter.format(normalized.setScale(0, RoundingMode.HALF_UP));
        }
        formatter = new DecimalFormat("#,##0.##", symbols);
        formatter.setRoundingMode(RoundingMode.HALF_UP);
        return formatter.format(normalized);
    }

    private String extractString(Map<String, Object> payload, String defaultValue, String... keys) {
        if (payload == null) {
            return defaultValue;
        }
        for (String key : keys) {
            Object value = payload.get(key);
            if (value != null) {
                return value.toString();
            }
        }
        return defaultValue;
    }

    private BigDecimal parseDecimal(Object amountObj) {
        if (amountObj instanceof BigDecimal bd) {
            return bd;
        }
        if (amountObj instanceof Number num) {
            return BigDecimal.valueOf(num.doubleValue());
        }
        if (amountObj != null) {
            try {
                return new BigDecimal(amountObj.toString().trim());
            } catch (NumberFormatException ignored) {
                return BigDecimal.ZERO;
            }
        }
        return BigDecimal.ZERO;
    }

    private String escapeHtml(String raw) {
        if (raw == null) {
            return "";
        }
        return raw.replace("&", "&amp;")
                .replace("<", "&lt;")
                .replace(">", "&gt;")
                .replace("\"", "&quot;")
                .replace("'", "&#39;");
    }

    private UUID parseUuid(String value) {
        try {
            return value != null ? UUID.fromString(value) : null;
        } catch (IllegalArgumentException e) {
            return null;
        }
    }

    private String serializePayload(Map<String, Object> payload) {
        try {
            return objectMapper.writeValueAsString(payload);
        } catch (JsonProcessingException e) {
            return "{}";
        }
    }

    private String truncateSubject(String subject) {
        if (subject == null) {
            return null;
        }
        return subject.length() > 255 ? subject.substring(0, 255) : subject;
    }

    private static final Set<String> SENSITIVE_PAYLOAD_KEYS = Set.of(
            "otp", "otpcode", "resetcode", "code", "verificationcode", "pin", "password", "secret"
    );

    static Map<String, Object> sanitizePayloadForPersistence(Map<String, Object> payload) {
        if (payload == null) {
            return Map.of();
        }
        Map<String, Object> sanitized = new LinkedHashMap<>();
        for (Map.Entry<String, Object> entry : payload.entrySet()) {
            String key = entry.getKey();
            Object value = entry.getValue();
            if (key != null && isSensitiveKey(key)) {
                sanitized.put(key, "[REDACTED]");
            } else {
                sanitized.put(key, sanitizeNestedValue(value));
            }
        }
        return sanitized;
    }

    @SuppressWarnings("unchecked")
    private static Object sanitizeNestedValue(Object value) {
        if (value instanceof Map<?, ?> map) {
            Map<String, Object> nested = new LinkedHashMap<>();
            for (Map.Entry<?, ?> entry : map.entrySet()) {
                String k = entry.getKey() != null ? entry.getKey().toString() : null;
                if (k != null && isSensitiveKey(k)) {
                    nested.put(k, "[REDACTED]");
                } else {
                    nested.put(k, sanitizeNestedValue(entry.getValue()));
                }
            }
            return nested;
        }
        if (value instanceof Collection<?> list) {
            return list.stream().map(EventIngestionServiceImpl::sanitizeNestedValue).toList();
        }
        return value;
    }

    private static boolean isSensitiveKey(String key) {
        String normalized = key.trim().toLowerCase(Locale.ROOT).replace("_", "").replace("-", "");
        return SENSITIVE_PAYLOAD_KEYS.contains(normalized);
    }

    static String maskBankAccount(String accountNumber) {
        if (accountNumber == null || accountNumber.isBlank()) {
            return "";
        }
        String trimmed = accountNumber.trim();
        if (trimmed.length() <= 4) {
            return "****";
        }
        return "****" + trimmed.substring(trimmed.length() - 4);
    }
}
