package com.nexus.notification.application.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.nexus.notification.application.dto.InternalEventRequest;
import com.nexus.notification.application.port.EmailSenderPort;
import com.nexus.notification.application.port.TemplateRendererPort;
import com.nexus.notification.application.port.UserContactLookupPort;
import com.nexus.notification.application.port.WebSocketPushPort;
import com.nexus.notification.domain.model.InboxEvent;
import com.nexus.notification.domain.model.Notification;
import com.nexus.notification.domain.model.NotificationAudience;
import com.nexus.notification.domain.model.NotificationType;
import com.nexus.notification.domain.model.UserContact;
import com.nexus.notification.domain.repository.InboxEventRepository;
import com.nexus.notification.domain.repository.NotificationChannelRepository;
import com.nexus.notification.domain.repository.NotificationPreferenceRepository;
import com.nexus.notification.domain.repository.NotificationRepository;
import com.nexus.notification.domain.repository.UserContactRepository;
import com.nexus.notification.infrastructure.persistence.entity.EventLogJpaEntity;
import com.nexus.notification.infrastructure.persistence.entity.NotificationChannelJpaEntity;
import com.nexus.notification.infrastructure.persistence.repository.EventLogSpringDataRepository;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class EventIngestionServiceTest {

    @Mock
    private InboxEventRepository inboxEventRepository;
    @Mock
    private NotificationRepository notificationRepository;
    @Mock
    private NotificationPreferenceRepository preferenceRepository;
    @Mock
    private UserContactRepository userContactRepository;
    @Mock
    private NotificationChannelRepository channelRepository;
    @Mock
    private EventLogSpringDataRepository eventLogRepository;
    @Mock
    private WebSocketPushPort webSocketPushPort;
    @Mock
    private EmailSenderPort emailSenderPort;
    @Mock
    private TemplateRendererPort templateRendererPort;

    private EventIngestionServiceImpl eventIngestionService;
    private final ObjectMapper objectMapper = new ObjectMapper();

    @BeforeEach
    void setUp() {
        eventIngestionService = new EventIngestionServiceImpl(
                inboxEventRepository,
                notificationRepository,
                preferenceRepository,
                userContactRepository,
                channelRepository,
                eventLogRepository,
                webSocketPushPort,
                emailSenderPort,
                templateRendererPort,
                objectMapper
        );
    }

    @Test
    void ingest_duplicateEvent_shouldSkipProcessing() {
        UUID eventId = UUID.randomUUID();
        InternalEventRequest request = InternalEventRequest.builder()
                .eventId(eventId)
                .eventType("auction.bid.placed.v1")
                .sourceService("auction-service")
                .payload(Map.of())
                .build();

        when(inboxEventRepository.existsById(eventId)).thenReturn(true);

        eventIngestionService.ingest(request);

        verify(inboxEventRepository, never()).save(any());
        verify(notificationRepository, never()).save(any());
    }

    @Test
    void ingest_bidPlaced_shouldCreateNotificationAndPushWs() {
        UUID eventId = UUID.randomUUID();
        UUID previousBidderId = UUID.randomUUID();
        InternalEventRequest request = InternalEventRequest.builder()
                .eventId(eventId)
                .eventType("auction.bid.placed.v1")
                .sourceService("auction-service")
                .payload(Map.of(
                        "auctionId", UUID.randomUUID().toString(),
                        "bidderId", UUID.randomUUID().toString(),
                        "previousBidderId", previousBidderId.toString(),
                        "amount", 1500000
                ))
                .build();

        when(inboxEventRepository.existsById(eventId)).thenReturn(false);
        when(notificationRepository.save(any(Notification.class))).thenAnswer(inv -> inv.getArgument(0));

        eventIngestionService.ingest(request);

        verify(inboxEventRepository, org.mockito.Mockito.atLeastOnce()).save(any(InboxEvent.class));
        verify(notificationRepository).save(any(Notification.class));
        verify(webSocketPushPort).pushToUser(eq(previousBidderId), any());
    }

    @Test
    void ingest_userRegistered_shouldSaveContactAndWelcomeNotification() {
        UUID eventId = UUID.randomUUID();
        UUID userId = UUID.randomUUID();
        InternalEventRequest request = InternalEventRequest.builder()
                .eventId(eventId)
                .eventType("user.registered.v1")
                .sourceService("user-service")
                .payload(Map.of(
                        "userId", userId.toString(),
                        "email", "test@nexus.vn",
                        "fullName", "Nguyen Van A"
                ))
                .build();

        when(inboxEventRepository.existsById(eventId)).thenReturn(false);
        when(notificationRepository.save(any(Notification.class))).thenAnswer(inv -> inv.getArgument(0));

        eventIngestionService.ingest(request);

        verify(userContactRepository).save(any(UserContact.class));
        verify(notificationRepository).save(any(Notification.class));
        verify(webSocketPushPort).pushToUser(eq(userId), any());
        verify(inboxEventRepository, org.mockito.Mockito.atLeastOnce()).save(any(InboxEvent.class));
    }

    @Test
    void ingest_registrationOtpRequested_shouldCreateMandatoryNotificationAndSendEmail() {
        UUID eventId = UUID.randomUUID();
        UUID userId = UUID.randomUUID();
        String email = "newuser@nexus.vn";
        String otpCode = "123456";

        InternalEventRequest request = InternalEventRequest.builder()
                .eventId(eventId)
                .eventType("user.registration-otp-requested.v1")
                .sourceService("user-service")
                .payload(Map.of(
                        "userId", userId.toString(),
                        "email", email,
                        "fullName", "Nguyen Van A",
                        "otpCode", otpCode
                ))
                .build();

        when(inboxEventRepository.existsById(eventId)).thenReturn(false);
        when(notificationRepository.save(any(Notification.class))).thenAnswer(inv -> inv.getArgument(0));
        when(userContactRepository.findByUserId(userId)).thenReturn(Optional.of(
                UserContact.builder()
                        .userId(userId)
                        .email(email)
                        .fullName("Nguyen Van A")
                        .emailStatus("VALID")
                        .locale("vi")
                        .build()
        ));
        when(templateRendererPort.renderHtml(eq("registration-otp"), any(), any())).thenReturn("<p>OTP: 123456</p>");
        when(templateRendererPort.renderSubject(eq("registration-otp"), any(), any())).thenReturn("Mã xác thực đăng ký tài khoản Nexus");
        when(channelRepository.save(any(NotificationChannelJpaEntity.class))).thenAnswer(inv -> inv.getArgument(0));

        eventIngestionService.ingest(request);

        verify(userContactRepository).save(any(UserContact.class));
        verify(emailSenderPort).sendHtmlEmail(eq(email), eq("Mã xác thực đăng ký tài khoản Nexus"), eq("<p>OTP: 123456</p>"));
        verify(channelRepository).recordAttempt(any());
        verify(webSocketPushPort, never()).pushToUser(any(), any());

        // Security P0: plaintext OTP must never be persisted in notification, inbox_event, or event_log
        ArgumentCaptor<Notification> notifCaptor = ArgumentCaptor.forClass(Notification.class);
        verify(notificationRepository).save(notifCaptor.capture());
        assertThat(notifCaptor.getValue().getContent()).doesNotContain(otpCode);

        ArgumentCaptor<InboxEvent> inboxCaptor = ArgumentCaptor.forClass(InboxEvent.class);
        verify(inboxEventRepository, org.mockito.Mockito.atLeastOnce()).save(inboxCaptor.capture());
        assertThat(inboxCaptor.getAllValues()).allSatisfy(evt -> {
            assertThat(evt.getPayload()).doesNotContain(otpCode);
            assertThat(evt.getPayload()).contains("[REDACTED]");
        });

        ArgumentCaptor<EventLogJpaEntity> eventLogCaptor = ArgumentCaptor.forClass(EventLogJpaEntity.class);
        verify(eventLogRepository).save(eventLogCaptor.capture());
        assertThat(eventLogCaptor.getValue().getPayload()).doesNotContain(otpCode);

        ArgumentCaptor<NotificationChannelJpaEntity> channelCaptor = ArgumentCaptor.forClass(NotificationChannelJpaEntity.class);
        verify(channelRepository, org.mockito.Mockito.atLeastOnce()).save(channelCaptor.capture());
        assertThat(channelCaptor.getValue().isRetryable()).isFalse();

        @SuppressWarnings("unchecked")
        ArgumentCaptor<Map<String, Object>> varsCaptor = ArgumentCaptor.forClass(Map.class);
        verify(templateRendererPort).renderHtml(eq("registration-otp"), varsCaptor.capture(), any());
        assertThat(varsCaptor.getValue().get("otpCode")).isEqualTo(otpCode);
    }

    @Test
    void ingest_withdrawOtpRequested_shouldCreateMandatoryNotificationAndSendEmail() {
        UUID eventId = UUID.randomUUID();
        UUID userId = UUID.randomUUID();
        String email = "buyer@nexus.vn";
        String otpCode = "654321";

        InternalEventRequest request = InternalEventRequest.builder()
                .eventId(eventId)
                .eventType("user.withdraw-otp-requested.v1")
                .sourceService("user-service")
                .payload(Map.of(
                        "userId", userId.toString(),
                        "email", email,
                        "fullName", "Phu Thai Tan",
                        "walletType", "BUYER",
                        "amount", "500,000 VND",
                        "bankCode", "VCB",
                        "bankAccountNumber", "1029384756",
                        "bankAccountHolder", "PHU THAI TAN",
                        "otpCode", otpCode
                ))
                .build();

        when(inboxEventRepository.existsById(eventId)).thenReturn(false);
        when(notificationRepository.save(any(Notification.class))).thenAnswer(inv -> inv.getArgument(0));
        when(userContactRepository.findByUserId(userId)).thenReturn(Optional.of(
                UserContact.builder()
                        .userId(userId)
                        .email(email)
                        .fullName("Phu Thai Tan")
                        .emailStatus("VALID")
                        .locale("vi")
                        .build()
        ));
        when(templateRendererPort.renderHtml(eq("withdraw-otp"), any(), any())).thenReturn("<p>OTP: 654321</p>");
        when(templateRendererPort.renderSubject(eq("withdraw-otp"), any(), any())).thenReturn("[Nexus] Mã xác thực OTP rút tiền Ví NEXUS");
        when(channelRepository.save(any(NotificationChannelJpaEntity.class))).thenAnswer(inv -> inv.getArgument(0));

        eventIngestionService.ingest(request);

        verify(userContactRepository).save(any(UserContact.class));
        verify(emailSenderPort).sendHtmlEmail(eq(email), eq("[Nexus] Mã xác thực OTP rút tiền Ví NEXUS"), eq("<p>OTP: 654321</p>"));
        verify(channelRepository).recordAttempt(any());

        // Security P0: notification content must omit plaintext OTP and mask full bank account number
        ArgumentCaptor<Notification> notifCaptor = ArgumentCaptor.forClass(Notification.class);
        verify(notificationRepository).save(notifCaptor.capture());
        assertThat(notifCaptor.getValue().getContent())
                .doesNotContain(otpCode)
                .doesNotContain("1029384756")
                .contains("****4756");

        ArgumentCaptor<InboxEvent> inboxCaptor = ArgumentCaptor.forClass(InboxEvent.class);
        verify(inboxEventRepository, org.mockito.Mockito.atLeastOnce()).save(inboxCaptor.capture());
        assertThat(inboxCaptor.getAllValues()).allSatisfy(evt -> assertThat(evt.getPayload()).doesNotContain(otpCode));

        ArgumentCaptor<EventLogJpaEntity> eventLogCaptor = ArgumentCaptor.forClass(EventLogJpaEntity.class);
        verify(eventLogRepository).save(eventLogCaptor.capture());
        assertThat(eventLogCaptor.getValue().getPayload()).doesNotContain(otpCode);

        @SuppressWarnings("unchecked")
        ArgumentCaptor<Map<String, Object>> varsCaptor = ArgumentCaptor.forClass(Map.class);
        verify(templateRendererPort).renderHtml(eq("withdraw-otp"), varsCaptor.capture(), any());
        assertThat(varsCaptor.getValue().get("otpCode")).isEqualTo(otpCode);
    }

    @Test
    void ingest_withdrawOtpRequested_whenEmailSendFails_marksChannelFailedWithoutSchedulingRetry() {
        UUID eventId = UUID.randomUUID();
        UUID userId = UUID.randomUUID();
        String email = "buyer@nexus.vn";

        InternalEventRequest request = InternalEventRequest.builder()
                .eventId(eventId)
                .eventType("user.withdraw-otp-requested.v1")
                .sourceService("user-service")
                .payload(Map.of(
                        "userId", userId.toString(),
                        "email", email,
                        "fullName", "Buyer",
                        "amount", "500,000 VND",
                        "bankCode", "VCB",
                        "bankAccountNumber", "1029384756",
                        "otpCode", "470293"
                ))
                .build();

        when(inboxEventRepository.existsById(eventId)).thenReturn(false);
        when(notificationRepository.save(any(Notification.class))).thenAnswer(inv -> inv.getArgument(0));
        when(userContactRepository.findByUserId(userId)).thenReturn(Optional.of(
                UserContact.builder().userId(userId).email(email).emailStatus("VALID").locale("vi").build()
        ));
        when(templateRendererPort.renderHtml(eq("withdraw-otp"), any(), any())).thenReturn("<p>OTP</p>");
        when(templateRendererPort.renderSubject(eq("withdraw-otp"), any(), any())).thenReturn("OTP");
        when(channelRepository.save(any(NotificationChannelJpaEntity.class))).thenAnswer(inv -> inv.getArgument(0));
        doThrow(new RuntimeException("SMTP timeout")).when(emailSenderPort).sendHtmlEmail(any(), any(), any());

        eventIngestionService.ingest(request);

        ArgumentCaptor<NotificationChannelJpaEntity> channelCaptor = ArgumentCaptor.forClass(NotificationChannelJpaEntity.class);
        verify(channelRepository, times(2)).save(channelCaptor.capture());
        NotificationChannelJpaEntity finalChannel = channelCaptor.getAllValues().get(1);
        assertThat(finalChannel.getStatus()).isEqualTo("FAILED");
        assertThat(finalChannel.isRetryable()).isFalse();
        assertThat(finalChannel.getNextRetryAt()).isNull();
    }

    @Test
    void ingest_bidPlaced_withUserContact_shouldSendOutbidEmail() {
        UUID eventId = UUID.randomUUID();
        UUID previousBidderId = UUID.randomUUID();
        InternalEventRequest request = InternalEventRequest.builder()
                .eventId(eventId)
                .eventType("auction.bid.placed.v1")
                .sourceService("auction-service")
                .payload(Map.of(
                        "auctionId", UUID.randomUUID().toString(),
                        "bidderId", UUID.randomUUID().toString(),
                        "previousBidderId", previousBidderId.toString(),
                        "amount", 1500000
                ))
                .build();

        when(inboxEventRepository.existsById(eventId)).thenReturn(false);
        when(notificationRepository.save(any(Notification.class))).thenAnswer(inv -> inv.getArgument(0));
        when(userContactRepository.findByUserId(previousBidderId)).thenReturn(Optional.of(
                UserContact.builder()
                        .userId(previousBidderId)
                        .email("bidder@nexus.vn")
                        .fullName("Bidder One")
                        .emailStatus("VALID")
                        .locale("vi")
                        .build()
        ));
        when(templateRendererPort.renderHtml(eq("outbid"), any(), any())).thenReturn("<p>Outbid</p>");
        when(templateRendererPort.renderSubject(eq("outbid"), any(), any())).thenReturn("Bạn đã bị trả giá cao hơn");
        when(channelRepository.save(any(NotificationChannelJpaEntity.class))).thenAnswer(inv -> inv.getArgument(0));

        eventIngestionService.ingest(request);

        verify(emailSenderPort).sendHtmlEmail(eq("bidder@nexus.vn"), eq("Bạn đã bị trả giá cao hơn"), eq("<p>Outbid</p>"));
        verify(channelRepository).recordAttempt(any());
    }

    @Test
    void ingest_bidPlaced_whenEmailSendFails_shouldRecordFailedAttemptAndRetrySchedule() {
        UUID eventId = UUID.randomUUID();
        UUID previousBidderId = UUID.randomUUID();
        InternalEventRequest request = InternalEventRequest.builder()
                .eventId(eventId)
                .eventType("auction.bid.placed.v1")
                .sourceService("auction-service")
                .payload(Map.of(
                        "auctionId", UUID.randomUUID().toString(),
                        "bidderId", UUID.randomUUID().toString(),
                        "previousBidderId", previousBidderId.toString(),
                        "amount", 1500000
                ))
                .build();

        when(inboxEventRepository.existsById(eventId)).thenReturn(false);
        when(notificationRepository.save(any(Notification.class))).thenAnswer(inv -> inv.getArgument(0));
        when(userContactRepository.findByUserId(previousBidderId)).thenReturn(Optional.of(
                UserContact.builder()
                        .userId(previousBidderId)
                        .email("bidder@nexus.vn")
                        .fullName("Bidder One")
                        .emailStatus("VALID")
                        .locale("vi")
                        .build()
        ));
        when(templateRendererPort.renderHtml(eq("outbid"), any(), any())).thenReturn("<p>Outbid</p>");
        when(templateRendererPort.renderSubject(eq("outbid"), any(), any())).thenReturn("Bạn đã bị trả giá cao hơn");
        when(channelRepository.save(any(NotificationChannelJpaEntity.class))).thenAnswer(inv -> inv.getArgument(0));
        doThrow(new RuntimeException("SMTP connection refused"))
                .when(emailSenderPort).sendHtmlEmail(any(), any(), any());

        eventIngestionService.ingest(request);

        verify(emailSenderPort).sendHtmlEmail(any(), any(), any());
        verify(channelRepository).recordAttempt(any());
    }

    @Test
    void ingest_passwordResetRequested_shouldCreateMandatoryNotificationAndSendEmail() {
        UUID eventId = UUID.randomUUID();
        UUID userId = UUID.randomUUID();
        String email = "buyer@nexus.vn";
        String otpCode = "654321";

        InternalEventRequest request = InternalEventRequest.builder()
                .eventId(eventId)
                .eventType("user.password-reset-requested.v1")
                .sourceService("user-service")
                .payload(Map.of(
                        "userId", userId.toString(),
                        "email", email,
                        "resetCode", otpCode
                ))
                .build();

        when(inboxEventRepository.existsById(eventId)).thenReturn(false);
        when(notificationRepository.save(any(Notification.class))).thenAnswer(inv -> inv.getArgument(0));
        when(userContactRepository.findByUserId(userId)).thenReturn(Optional.of(
                UserContact.builder()
                        .userId(userId)
                        .email(email)
                        .emailStatus("VALID")
                        .locale("en")
                        .build()
        ));
        when(templateRendererPort.renderHtml(eq("password-reset"), any(), any())).thenReturn("<p>OTP: 654321</p>");
        when(templateRendererPort.renderSubject(eq("password-reset"), any(), any())).thenReturn("Nexus Password Reset Code");
        when(channelRepository.save(any(NotificationChannelJpaEntity.class))).thenAnswer(inv -> inv.getArgument(0));

        eventIngestionService.ingest(request);

        verify(emailSenderPort).sendHtmlEmail(eq(email), eq("Nexus Password Reset Code"), eq("<p>OTP: 654321</p>"));
        verify(channelRepository).recordAttempt(any());

        // Security P0: plaintext reset OTP must never be persisted in notification, inbox_event, or event_log
        ArgumentCaptor<Notification> notifCaptor = ArgumentCaptor.forClass(Notification.class);
        verify(notificationRepository).save(notifCaptor.capture());
        assertThat(notifCaptor.getValue().getContent()).doesNotContain(otpCode);

        ArgumentCaptor<InboxEvent> inboxCaptor = ArgumentCaptor.forClass(InboxEvent.class);
        verify(inboxEventRepository, org.mockito.Mockito.atLeastOnce()).save(inboxCaptor.capture());
        assertThat(inboxCaptor.getAllValues()).allSatisfy(evt -> {
            assertThat(evt.getPayload()).doesNotContain(otpCode);
            assertThat(evt.getPayload()).contains("[REDACTED]");
        });

        ArgumentCaptor<EventLogJpaEntity> eventLogCaptor = ArgumentCaptor.forClass(EventLogJpaEntity.class);
        verify(eventLogRepository).save(eventLogCaptor.capture());
        assertThat(eventLogCaptor.getValue().getPayload()).doesNotContain(otpCode);

        @SuppressWarnings("unchecked")
        ArgumentCaptor<Map<String, Object>> varsCaptor = ArgumentCaptor.forClass(Map.class);
        verify(templateRendererPort).renderHtml(eq("password-reset"), varsCaptor.capture(), any());
        assertThat(varsCaptor.getValue().get("otpCode")).isEqualTo(otpCode);
    }

    @Test
    void ingest_passwordChanged_shouldCreateMandatoryNotificationAndSendEmail() {
        UUID eventId = UUID.randomUUID();
        UUID userId = UUID.randomUUID();
        String email = "buyer@nexus.vn";

        InternalEventRequest request = InternalEventRequest.builder()
                .eventId(eventId)
                .eventType("user.password-changed.v1")
                .sourceService("user-service")
                .payload(Map.of(
                        "userId", userId.toString(),
                        "email", email
                ))
                .build();

        when(inboxEventRepository.existsById(eventId)).thenReturn(false);
        when(notificationRepository.save(any(Notification.class))).thenAnswer(inv -> inv.getArgument(0));
        when(userContactRepository.findByUserId(userId)).thenReturn(Optional.of(
                UserContact.builder()
                        .userId(userId)
                        .email(email)
                        .emailStatus("VALID")
                        .locale("en")
                        .build()
        ));
        when(templateRendererPort.renderHtml(eq("password-changed"), any(), any())).thenReturn("<p>Security Alert</p>");
        when(templateRendererPort.renderSubject(eq("password-changed"), any(), any())).thenReturn("Nexus Security Alert: Password Changed");
        when(channelRepository.save(any(NotificationChannelJpaEntity.class))).thenAnswer(inv -> inv.getArgument(0));

        eventIngestionService.ingest(request);

        verify(webSocketPushPort).pushToUser(eq(userId), any());
        verify(emailSenderPort).sendHtmlEmail(eq(email), eq("Nexus Security Alert: Password Changed"), eq("<p>Security Alert</p>"));
        verify(channelRepository).recordAttempt(any());
    }

    @Test
    void ingest_auctionWon_shouldCreateMandatoryNotificationAndSendEmail() {
        UUID eventId = UUID.randomUUID();
        UUID winnerId = UUID.randomUUID();
        String email = "winner@nexus.vn";

        InternalEventRequest request = InternalEventRequest.builder()
                .eventId(eventId)
                .eventType("auction.won.v1")
                .sourceService("auction-service")
                .payload(Map.of(
                        "auctionId", UUID.randomUUID().toString(),
                        "winnerId", winnerId.toString(),
                        "auctionTitle", "Vintage Watch",
                        "winningAmount", 5000000
                ))
                .build();

        when(inboxEventRepository.existsById(eventId)).thenReturn(false);
        when(notificationRepository.save(any(Notification.class))).thenAnswer(inv -> inv.getArgument(0));
        when(userContactRepository.findByUserId(winnerId)).thenReturn(Optional.of(
                UserContact.builder()
                        .userId(winnerId)
                        .email(email)
                        .emailStatus("VALID")
                        .locale("en")
                        .build()
        ));
        when(templateRendererPort.renderHtml(eq("auction-won"), any(), any())).thenReturn("<p>Won</p>");
        when(templateRendererPort.renderSubject(eq("auction-won"), any(), any())).thenReturn("Congratulations, You Won!");
        when(channelRepository.save(any(NotificationChannelJpaEntity.class))).thenAnswer(inv -> inv.getArgument(0));

        eventIngestionService.ingest(request);

        verify(webSocketPushPort).pushToUser(eq(winnerId), any());
        verify(emailSenderPort).sendHtmlEmail(eq(email), eq("Congratulations, You Won!"), eq("<p>Won</p>"));
        verify(channelRepository).recordAttempt(any());
    }

    @Test
    void ingest_auctionWon_withSeller_shouldNotifyBothWinnerAndSeller() {
        UUID eventId = UUID.randomUUID();
        UUID winnerId = UUID.randomUUID();
        UUID sellerId = UUID.randomUUID();

        InternalEventRequest request = InternalEventRequest.builder()
                .eventId(eventId)
                .eventType("auction.won.v1")
                .sourceService("auction-service")
                .payload(Map.of(
                        "auctionId", UUID.randomUUID().toString(),
                        "winnerId", winnerId.toString(),
                        "sellerId", sellerId.toString(),
                        "auctionTitle", "Luxury Watch",
                        "winningAmount", 12000000
                ))
                .build();

        when(inboxEventRepository.existsById(eventId)).thenReturn(false);
        when(notificationRepository.save(any(Notification.class))).thenAnswer(inv -> inv.getArgument(0));

        eventIngestionService.ingest(request);

        verify(webSocketPushPort).pushToUser(eq(winnerId), any());
        verify(webSocketPushPort).pushToUser(eq(sellerId), any());
    }

    @Test
    void ingest_orderPaid_withSeller_shouldNotifyBothBuyerAndSeller() {
        UUID eventId = UUID.randomUUID();
        UUID buyerId = UUID.randomUUID();
        UUID sellerId = UUID.randomUUID();

        InternalEventRequest request = InternalEventRequest.builder()
                .eventId(eventId)
                .eventType("order.paid.v1")
                .sourceService("commerce-service")
                .payload(Map.of(
                        "orderId", "NX-99881",
                        "buyerId", buyerId.toString(),
                        "sellerId", sellerId.toString(),
                        "totalAmount", 450000
                ))
                .build();

        when(inboxEventRepository.existsById(eventId)).thenReturn(false);
        when(notificationRepository.save(any(Notification.class))).thenAnswer(inv -> inv.getArgument(0));

        eventIngestionService.ingest(request);

        verify(webSocketPushPort).pushToUser(eq(buyerId), any());
        verify(webSocketPushPort).pushToUser(eq(sellerId), any());
    }

    @Test
    void ingest_auctionSettled_withRealPayload_shouldNotifyWinnerAndSellerWithCorrectAudience() {
        UUID eventId = UUID.randomUUID();
        UUID winnerId = UUID.randomUUID();
        UUID sellerId = UUID.randomUUID();
        UUID auctionId = UUID.randomUUID();

        InternalEventRequest request = InternalEventRequest.builder()
                .eventId(eventId)
                .eventType("auction.settled.v1")
                .sourceService("auction-service")
                .payload(Map.of(
                        "auctionId", auctionId.toString(),
                        "winnerId", winnerId.toString(),
                        "sellerId", sellerId.toString(),
                        "productNameSnapshot", "Rolex Submariner 41mm",
                        "finalPrice", 250000000,
                        "bidCount", 15,
                        "paymentDeadlineAt", "2026-11-13T10:00:00Z"
                ))
                .build();

        when(inboxEventRepository.existsById(eventId)).thenReturn(false);
        when(notificationRepository.save(any(Notification.class))).thenAnswer(inv -> inv.getArgument(0));

        eventIngestionService.ingest(request);

        ArgumentCaptor<Notification> notifCaptor = ArgumentCaptor.forClass(Notification.class);
        verify(notificationRepository, times(2)).save(notifCaptor.capture());

        List<Notification> savedNotifs = notifCaptor.getAllValues();
        Notification winnerNotif = savedNotifs.stream().filter(n -> n.getUserId().equals(winnerId)).findFirst().orElseThrow();
        assertThat(winnerNotif.getType()).isEqualTo(NotificationType.AUCTION_WON);
        assertThat(winnerNotif.getAudience()).isEqualTo(NotificationAudience.BUYER);
        assertThat(winnerNotif.getContent()).contains("Rolex Submariner 41mm").contains("250.000.000");

        Notification sellerNotif = savedNotifs.stream().filter(n -> n.getUserId().equals(sellerId)).findFirst().orElseThrow();
        assertThat(sellerNotif.getType()).isEqualTo(NotificationType.AUCTION_ENDED);
        assertThat(sellerNotif.getAudience()).isEqualTo(NotificationAudience.SELLER);
        assertThat(sellerNotif.getContent()).contains("Rolex Submariner 41mm");

        verify(webSocketPushPort).pushToUser(eq(winnerId), any());
        verify(webSocketPushPort).pushToUser(eq(sellerId), any());
    }

    @Test
    void ingest_orderPaid_withMultipleSellers_shouldNotifyBuyerAndAllDistinctSellers() {
        UUID eventId = UUID.randomUUID();
        UUID buyerId = UUID.randomUUID();
        UUID seller1 = UUID.randomUUID();
        UUID seller2 = UUID.randomUUID();

        InternalEventRequest request = InternalEventRequest.builder()
                .eventId(eventId)
                .eventType("order.paid.v1")
                .sourceService("commerce-service")
                .payload(Map.of(
                        "orderId", UUID.randomUUID().toString(),
                        "orderNumber", "NX-ORD-MULTI-100",
                        "buyerId", buyerId.toString(),
                        "sellerIds", List.of(seller1.toString(), seller2.toString()),
                        "totalAmount", 1500000
                ))
                .build();

        when(inboxEventRepository.existsById(eventId)).thenReturn(false);
        when(notificationRepository.save(any(Notification.class))).thenAnswer(inv -> inv.getArgument(0));

        eventIngestionService.ingest(request);

        ArgumentCaptor<Notification> notifCaptor = ArgumentCaptor.forClass(Notification.class);
        verify(notificationRepository, times(3)).save(notifCaptor.capture());

        List<Notification> savedNotifs = notifCaptor.getAllValues();
        Notification buyerNotif = savedNotifs.stream().filter(n -> n.getUserId().equals(buyerId)).findFirst().orElseThrow();
        assertThat(buyerNotif.getAudience()).isEqualTo(NotificationAudience.BUYER);
        assertThat(buyerNotif.getTitle()).contains("Thanh toán đơn hàng thành công");

        Notification seller1Notif = savedNotifs.stream().filter(n -> n.getUserId().equals(seller1)).findFirst().orElseThrow();
        assertThat(seller1Notif.getAudience()).isEqualTo(NotificationAudience.SELLER);
        assertThat(seller1Notif.getTitle()).contains("Đơn hàng mới đã được thanh toán");

        Notification seller2Notif = savedNotifs.stream().filter(n -> n.getUserId().equals(seller2)).findFirst().orElseThrow();
        assertThat(seller2Notif.getAudience()).isEqualTo(NotificationAudience.SELLER);

        verify(webSocketPushPort).pushToUser(eq(buyerId), any());
        verify(webSocketPushPort).pushToUser(eq(seller1), any());
        verify(webSocketPushPort).pushToUser(eq(seller2), any());
    }

    @Test
    void ingest_orderCreated_shouldNotifyBuyerOrderCreated() {
        UUID eventId = UUID.randomUUID();
        UUID buyerId = UUID.randomUUID();

        InternalEventRequest request = InternalEventRequest.builder()
                .eventId(eventId)
                .eventType("order.created.v1")
                .sourceService("commerce-service")
                .payload(Map.of(
                        "orderId", UUID.randomUUID().toString(),
                        "orderNumber", "NX-ORD-NEW-200",
                        "buyerId", buyerId.toString()
                ))
                .build();

        when(inboxEventRepository.existsById(eventId)).thenReturn(false);
        when(notificationRepository.save(any(Notification.class))).thenAnswer(inv -> inv.getArgument(0));

        eventIngestionService.ingest(request);

        ArgumentCaptor<Notification> notifCaptor = ArgumentCaptor.forClass(Notification.class);
        verify(notificationRepository, times(1)).save(notifCaptor.capture());

        Notification captured = notifCaptor.getValue();
        assertThat(captured.getType()).isEqualTo(NotificationType.ORDER_CREATED);
        assertThat(captured.getAudience()).isEqualTo(NotificationAudience.BUYER);
        assertThat(captured.getTitle()).isEqualTo("Đơn hàng mới đã được tạo");
        assertThat(captured.getContent()).contains("NX-ORD-NEW-200").contains("hoàn tất thanh toán");

        verify(webSocketPushPort).pushToUser(eq(buyerId), any());
    }

    @Test
    void ingest_auctionCancelled_shouldCreateNotificationAndPushWs() {
        UUID eventId = UUID.randomUUID();
        UUID sellerId = UUID.randomUUID();

        InternalEventRequest request = InternalEventRequest.builder()
                .eventId(eventId)
                .eventType("auction.cancelled.v1")
                .sourceService("auction-service")
                .payload(Map.of(
                        "auctionId", UUID.randomUUID().toString(),
                        "sellerId", sellerId.toString(),
                        "auctionTitle", "Vintage Watch",
                        "reason", "Item damaged"
                ))
                .build();

        when(inboxEventRepository.existsById(eventId)).thenReturn(false);
        when(notificationRepository.save(any(Notification.class))).thenAnswer(inv -> inv.getArgument(0));

        eventIngestionService.ingest(request);

        verify(notificationRepository).save(any(Notification.class));
        verify(webSocketPushPort).pushToUser(eq(sellerId), any());
    }

    @Test
    void ingest_userReputationPenalty_shouldCreateNotificationAndPushWs() {
        UUID eventId = UUID.randomUUID();
        UUID userId = UUID.randomUUID();
        InternalEventRequest request = InternalEventRequest.builder()
                .eventId(eventId)
                .eventType("user.reputation.penalty.applied.v1")
                .sourceService("user-service")
                .payload(Map.of(
                        "userId", userId.toString(),
                        "penaltyPoints", 15,
                        "penalty", -15,
                        "reason", "Late shipment cancellation"
                ))
                .build();

        when(inboxEventRepository.existsById(eventId)).thenReturn(false);
        when(notificationRepository.save(any(Notification.class))).thenAnswer(inv -> inv.getArgument(0));

        eventIngestionService.ingest(request);

        verify(notificationRepository).save(any(Notification.class));
        verify(webSocketPushPort).pushToUser(eq(userId), any());
    }

    @Test
    void ingest_userUpdated_shouldUpdateExistingUserContact() {
        UUID eventId = UUID.randomUUID();
        UUID userId = UUID.randomUUID();
        InternalEventRequest request = InternalEventRequest.builder()
                .eventId(eventId)
                .eventType("user.updated.v1")
                .sourceService("user-service")
                .payload(Map.of(
                        "userId", userId.toString(),
                        "email", "updated@nexus.vn",
                        "fullName", "Nguyen Van Updated"
                ))
                .build();

        UserContact existingContact = UserContact.builder()
                .userId(userId)
                .email("old@nexus.vn")
                .fullName("Old Name")
                .emailStatus("VALID")
                .locale("vi")
                .build();

        when(inboxEventRepository.existsById(eventId)).thenReturn(false);
        when(userContactRepository.findByUserId(userId)).thenReturn(Optional.of(existingContact));
        when(notificationRepository.save(any(Notification.class))).thenAnswer(inv -> inv.getArgument(0));

        eventIngestionService.ingest(request);

        verify(userContactRepository).save(existingContact);
        org.junit.jupiter.api.Assertions.assertEquals("updated@nexus.vn", existingContact.getEmail());
        org.junit.jupiter.api.Assertions.assertEquals("Nguyen Van Updated", existingContact.getFullName());

        ArgumentCaptor<Notification> notifCaptor = ArgumentCaptor.forClass(Notification.class);
        verify(notificationRepository).save(notifCaptor.capture());
        assertThat(notifCaptor.getValue().getType()).isEqualTo(NotificationType.PROFILE_UPDATED);
        assertThat(notifCaptor.getValue().getAudience()).isEqualTo(NotificationAudience.SYSTEM);
        assertThat(notifCaptor.getValue().getTitle()).isEqualTo("Cập nhật hồ sơ cá nhân");
        verify(webSocketPushPort).pushToUser(eq(userId), any());
    }

    @Test
    void ingest_userProfileUpdatedAlias_shouldCreateProfileUpdatedNotificationAndPushWs() {
        UUID eventId = UUID.randomUUID();
        UUID userId = UUID.randomUUID();
        InternalEventRequest request = InternalEventRequest.builder()
                .eventId(eventId)
                .eventType("user.profile_updated.v1")
                .sourceService("user-service")
                .payload(Map.of(
                        "userId", userId.toString(),
                        "email", "alias@nexus.vn",
                        "fullName", "Alias User"
                ))
                .build();

        when(inboxEventRepository.existsById(eventId)).thenReturn(false);
        when(userContactRepository.findByUserId(userId)).thenReturn(Optional.empty());
        when(notificationRepository.save(any(Notification.class))).thenAnswer(inv -> inv.getArgument(0));

        eventIngestionService.ingest(request);

        ArgumentCaptor<Notification> notifCaptor = ArgumentCaptor.forClass(Notification.class);
        verify(notificationRepository).save(notifCaptor.capture());
        assertThat(notifCaptor.getValue().getType()).isEqualTo(NotificationType.PROFILE_UPDATED);
        verify(webSocketPushPort).pushToUser(eq(userId), any());
    }

    @Test
    void ingest_auctionFailed_shouldNotifySellerWithAuctionEndedAndPushWs() {
        UUID eventId = UUID.randomUUID();
        UUID auctionId = UUID.fromString("8ca06405-870a-4cb1-9bec-4dbc3f820ef4");
        UUID sellerId = UUID.randomUUID();
        InternalEventRequest request = InternalEventRequest.builder()
                .eventId(eventId)
                .eventType("auction.failed.v1")
                .sourceService("auction-service")
                .payload(Map.of(
                        "auctionId", auctionId.toString(),
                        "productId", UUID.randomUUID().toString(),
                        "skuId", UUID.randomUUID().toString(),
                        "sellerId", sellerId.toString(),
                        "reservationId", "res-123",
                        "failedAt", "2026-11-25T09:41:03Z"
                ))
                .build();

        when(inboxEventRepository.existsById(eventId)).thenReturn(false);
        when(notificationRepository.save(any(Notification.class))).thenAnswer(inv -> inv.getArgument(0));

        eventIngestionService.ingest(request);

        ArgumentCaptor<Notification> notifCaptor = ArgumentCaptor.forClass(Notification.class);
        verify(notificationRepository).save(notifCaptor.capture());
        Notification saved = notifCaptor.getValue();
        assertThat(saved.getUserId()).isEqualTo(sellerId);
        assertThat(saved.getType()).isEqualTo(NotificationType.AUCTION_ENDED);
        assertThat(saved.getAudience()).isEqualTo(NotificationAudience.SELLER);
        assertThat(saved.getTitle()).isEqualTo("Phiên đấu giá kết thúc không có người thắng");
        assertThat(saved.getContent()).contains(auctionId.toString()).contains("không có lượt đặt giá hợp lệ");
        verify(webSocketPushPort).pushToUser(eq(sellerId), any());
    }

    @Test
    void ingest_categoryMappingReviewed_approved_shouldCreateNotificationAndSendEmailAndWs() {
        UUID eventId = UUID.randomUUID();
        UUID sellerId = UUID.randomUUID();
        String sellerEmail = "seller@nexus.vn";

        InternalEventRequest request = InternalEventRequest.builder()
                .eventId(eventId)
                .eventType("catalog.category_mapping_reviewed.v1")
                .sourceService("catalog-service")
                .payload(Map.of(
                        "sellerId", sellerId.toString(),
                        "storeCategoryId", UUID.randomUUID().toString(),
                        "globalCategoryId", UUID.randomUUID().toString(),
                        "storeCategoryName", "Đồng Hồ Cổ Điển",
                        "globalCategoryName", "Đồng Hồ & Phụ Kiện",
                        "status", "APPROVED",
                        "reviewReason", "Hợp lệ"
                ))
                .build();

        when(inboxEventRepository.existsById(eventId)).thenReturn(false);
        when(notificationRepository.save(any(Notification.class))).thenAnswer(inv -> inv.getArgument(0));
        when(userContactRepository.findByUserId(sellerId)).thenReturn(Optional.of(
                UserContact.builder()
                        .userId(sellerId)
                        .email(sellerEmail)
                        .emailStatus("VALID")
                        .locale("vi")
                        .build()
        ));
        when(templateRendererPort.renderHtml(eq("category-mapping-reviewed"), any(), any())).thenReturn("<p>Approved</p>");
        when(templateRendererPort.renderSubject(eq("category-mapping-reviewed"), any(), any())).thenReturn("Category Mapping Approved");
        when(channelRepository.save(any(NotificationChannelJpaEntity.class))).thenAnswer(inv -> inv.getArgument(0));

        eventIngestionService.ingest(request);

        verify(webSocketPushPort).pushToUser(eq(sellerId), any());
        verify(emailSenderPort).sendHtmlEmail(eq(sellerEmail), eq("Category Mapping Approved"), eq("<p>Approved</p>"));
        verify(channelRepository).recordAttempt(any());
    }

    @Test
    void ingest_categoryMappingRequested_shouldBroadcastToAdmin() {
        UUID eventId = UUID.randomUUID();
        InternalEventRequest request = InternalEventRequest.builder()
                .eventId(eventId)
                .eventType("catalog.category_mapping_requested.v1")
                .sourceService("catalog-service")
                .payload(Map.of(
                        "sellerId", UUID.randomUUID().toString(),
                        "storeCategoryId", UUID.randomUUID().toString(),
                        "globalCategoryId", UUID.randomUUID().toString(),
                        "requestReason", "Mở bán đồ gốm"
                ))
                .build();

        when(inboxEventRepository.existsById(eventId)).thenReturn(false);

        eventIngestionService.ingest(request);

        verify(webSocketPushPort).pushBroadcast(eq("/topic/admin/notifications"), any());
    }

    @Test
    void ingest_sellerRegistrationSubmitted_shouldBroadcastToAdminAndNotifyBuyer() {
        UUID eventId = UUID.randomUUID();
        UUID userId = UUID.randomUUID();
        InternalEventRequest request = InternalEventRequest.builder()
                .eventId(eventId)
                .eventType("user.seller_registration_submitted.v1")
                .sourceService("user-service")
                .payload(Map.of(
                        "userId", userId.toString(),
                        "storeName", "Tiệm Đồ Cổ Nexus",
                        "storeSlug", "tiem-do-co",
                        "contactEmail", "seller@nexus.com"
                ))
                .build();

        when(inboxEventRepository.existsById(eventId)).thenReturn(false);
        when(notificationRepository.save(any(Notification.class))).thenAnswer(inv -> inv.getArgument(0));

        eventIngestionService.ingest(request);

        verify(webSocketPushPort).pushBroadcast(eq("/topic/admin/notifications"), any());
        verify(webSocketPushPort).pushToUser(eq(userId), any());
        verify(notificationRepository).save(any(Notification.class));
    }

    @Test
    void ingest_sellerRegistrationReviewed_whenApproved_shouldSendApprovedNotification() {
        UUID eventId = UUID.randomUUID();
        UUID userId = UUID.randomUUID();
        InternalEventRequest request = InternalEventRequest.builder()
                .eventId(eventId)
                .eventType("user.seller_registration_reviewed.v1")
                .sourceService("user-service")
                .payload(Map.of(
                        "userId", userId.toString(),
                        "storeName", "Tiệm Đồ Cổ Nexus",
                        "approved", true
                ))
                .build();

        when(inboxEventRepository.existsById(eventId)).thenReturn(false);
        when(notificationRepository.save(any(Notification.class))).thenAnswer(inv -> inv.getArgument(0));

        eventIngestionService.ingest(request);

        verify(webSocketPushPort).pushToUser(eq(userId), any());
        verify(notificationRepository).save(any(Notification.class));
    }

    @Test
    void ingest_walletTopupCompleted_shouldSendWalletTopupNotification() {
        UUID eventId = UUID.randomUUID();
        UUID userId = UUID.randomUUID();
        InternalEventRequest request = InternalEventRequest.builder()
                .eventId(eventId)
                .eventType("user.wallet_topup_completed.v1")
                .sourceService("user-service")
                .payload(Map.of(
                        "userId", userId.toString(),
                        "walletType", "BUYER",
                        "amount", 100000,
                        "txnRef", "TOPUP_99999"
                ))
                .build();

        when(inboxEventRepository.existsById(eventId)).thenReturn(false);
        when(notificationRepository.save(any(Notification.class))).thenAnswer(inv -> inv.getArgument(0));

        eventIngestionService.ingest(request);

        verify(webSocketPushPort).pushToUser(eq(userId), any());
        verify(notificationRepository).save(any(Notification.class));
    }

    @Test
    void ingest_auctionSettledV1_shouldCreateNotificationForWinnerAndSeller() {
        UUID eventId = UUID.randomUUID();
        UUID winnerId = UUID.randomUUID();
        UUID sellerId = UUID.randomUUID();
        String email = "winner@nexus.vn";

        InternalEventRequest request = InternalEventRequest.builder()
                .eventId(eventId)
                .eventType("auction.settled.v1")
                .sourceService("auction-service")
                .payload(Map.of(
                        "auctionId", UUID.randomUUID().toString(),
                        "sellerId", sellerId.toString(),
                        "winnerId", winnerId.toString(),
                        "productNameSnapshot", "Tranh cổ sơn mài Đông Dương",
                        "finalPrice", 12000000
                ))
                .build();

        when(inboxEventRepository.existsById(eventId)).thenReturn(false);
        when(notificationRepository.save(any(Notification.class))).thenAnswer(inv -> inv.getArgument(0));
        when(userContactRepository.findByUserId(winnerId)).thenReturn(Optional.of(
                UserContact.builder()
                        .userId(winnerId)
                        .email(email)
                        .emailStatus("VALID")
                        .locale("vi")
                        .build()
        ));
        when(templateRendererPort.renderHtml(eq("auction-won"), any(), any())).thenReturn("<p>Won</p>");
        when(templateRendererPort.renderSubject(eq("auction-won"), any(), any())).thenReturn("Congratulations, You Won!");
        when(channelRepository.save(any(NotificationChannelJpaEntity.class))).thenAnswer(inv -> inv.getArgument(0));

        eventIngestionService.ingest(request);

        verify(webSocketPushPort).pushToUser(eq(winnerId), any());
        verify(webSocketPushPort).pushToUser(eq(sellerId), any());
        verify(emailSenderPort).sendHtmlEmail(eq(email), eq("Congratulations, You Won!"), eq("<p>Won</p>"));
    }

    @Test
    void ingest_auctionSettledV1_withoutWinner_shouldNotifySellerNoWinner() {
        UUID eventId = UUID.randomUUID();
        UUID sellerId = UUID.randomUUID();

        InternalEventRequest request = InternalEventRequest.builder()
                .eventId(eventId)
                .eventType("auction.settled.v1")
                .sourceService("auction-service")
                .payload(Map.of(
                        "auctionId", UUID.randomUUID().toString(),
                        "sellerId", sellerId.toString(),
                        "productNameSnapshot", "Đồng hồ Rolex cổ"
                ))
                .build();

        when(inboxEventRepository.existsById(eventId)).thenReturn(false);
        when(notificationRepository.save(any(Notification.class))).thenAnswer(inv -> inv.getArgument(0));

        eventIngestionService.ingest(request);

        verify(webSocketPushPort).pushToUser(eq(sellerId), any());
        verify(notificationRepository).save(any(Notification.class));
    }

    @Test
    void ingest_orderCancelledV1_shouldCreateNotificationAndSendWsAndEmail() {
        UUID eventId = UUID.randomUUID();
        UUID buyerId = UUID.randomUUID();
        UUID sellerId = UUID.randomUUID();
        String email = "buyer@nexus.vn";

        InternalEventRequest request = InternalEventRequest.builder()
                .eventId(eventId)
                .eventType("order.cancelled.v1")
                .sourceService("commerce-service")
                .payload(Map.of(
                        "orderId", UUID.randomUUID().toString(),
                        "orderNumber", "ORD-2026-9999",
                        "buyerId", buyerId.toString(),
                        "sellerId", sellerId.toString(),
                        "reason", "Người mua yêu cầu hủy đơn"
                ))
                .build();

        when(inboxEventRepository.existsById(eventId)).thenReturn(false);
        when(notificationRepository.save(any(Notification.class))).thenAnswer(inv -> inv.getArgument(0));
        when(userContactRepository.findByUserId(buyerId)).thenReturn(Optional.of(
                UserContact.builder()
                        .userId(buyerId)
                        .email(email)
                        .emailStatus("VALID")
                        .locale("vi")
                        .build()
        ));
        when(templateRendererPort.renderHtml(eq("order-cancelled"), any(), any())).thenReturn("<p>Order Cancelled</p>");
        when(templateRendererPort.renderSubject(eq("order-cancelled"), any(), any())).thenReturn("Thông báo hủy đơn hàng");
        when(channelRepository.save(any(NotificationChannelJpaEntity.class))).thenAnswer(inv -> inv.getArgument(0));

        eventIngestionService.ingest(request);

        verify(webSocketPushPort).pushToUser(eq(buyerId), any());
        verify(webSocketPushPort).pushToUser(eq(sellerId), any());
        verify(emailSenderPort).sendHtmlEmail(eq(email), eq("Thông báo hủy đơn hàng"), eq("<p>Order Cancelled</p>"));
    }

    @Test
    void ingest_orderRefundedV1_shouldCreateNotificationAndSendWsAndEmail() {
        UUID eventId = UUID.randomUUID();
        UUID buyerId = UUID.randomUUID();
        String email = "buyer@nexus.vn";

        InternalEventRequest request = InternalEventRequest.builder()
                .eventId(eventId)
                .eventType("order.refunded.v1")
                .sourceService("commerce-service")
                .payload(Map.of(
                        "refundId", UUID.randomUUID().toString(),
                        "orderId", UUID.randomUUID().toString(),
                        "orderNumber", "ORD-2026-8888",
                        "userId", buyerId.toString(),
                        "amount", 2500000,
                        "reason", "Hoàn tiền do sản phẩm lỗi kỹ thuật"
                ))
                .build();

        when(inboxEventRepository.existsById(eventId)).thenReturn(false);
        when(notificationRepository.save(any(Notification.class))).thenAnswer(inv -> inv.getArgument(0));
        when(userContactRepository.findByUserId(buyerId)).thenReturn(Optional.of(
                UserContact.builder()
                        .userId(buyerId)
                        .email(email)
                        .emailStatus("VALID")
                        .locale("vi")
                        .build()
        ));
        when(templateRendererPort.renderHtml(eq("order-refund"), any(), any())).thenReturn("<p>Refunded</p>");
        when(templateRendererPort.renderSubject(eq("order-refund"), any(), any())).thenReturn("Thông báo hoàn tiền đơn hàng");
        when(channelRepository.save(any(NotificationChannelJpaEntity.class))).thenAnswer(inv -> inv.getArgument(0));

        eventIngestionService.ingest(request);

        verify(webSocketPushPort).pushToUser(eq(buyerId), any());
        verify(emailSenderPort).sendHtmlEmail(eq(email), eq("Thông báo hoàn tiền đơn hàng"), eq("<p>Refunded</p>"));
    }

    @Test
    void ingest_sellerRegistrationReviewed_shouldDispatchEmailUsingLookupWhenContactMissing() {
        UserContactLookupPort lookupPort = userId -> Optional.of(
                UserContact.builder()
                        .userId(userId)
                        .email("seller@nexus.vn")
                        .fullName("Seller A")
                        .emailStatus("VALID")
                        .locale("vi")
                        .build()
        );
        EventIngestionServiceImpl serviceWithLookup = new EventIngestionServiceImpl(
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
                lookupPort
        );

        UUID eventId = UUID.randomUUID();
        UUID userId = UUID.randomUUID();
        InternalEventRequest request = InternalEventRequest.builder()
                .eventId(eventId)
                .eventType("STORE_APPROVED")
                .sourceService("user-service")
                .payload(Map.of(
                        "userId", userId.toString(),
                        "storeName", "Nexus Watches",
                        "approved", true
                ))
                .build();

        when(inboxEventRepository.existsById(eventId)).thenReturn(false);
        when(notificationRepository.save(any(Notification.class))).thenAnswer(inv -> inv.getArgument(0));
        when(userContactRepository.findByUserId(userId)).thenReturn(Optional.empty());
        when(userContactRepository.save(any(UserContact.class))).thenAnswer(inv -> inv.getArgument(0));
        when(channelRepository.save(any(NotificationChannelJpaEntity.class))).thenAnswer(inv -> inv.getArgument(0));
        when(templateRendererPort.renderHtml(eq("generic"), any(), any())).thenReturn("<p>Approved</p>");
        when(templateRendererPort.renderSubject(eq("generic"), any(), any())).thenReturn("[Nexus] Approved");

        serviceWithLookup.ingest(request);

        verify(userContactRepository).save(any(UserContact.class));
        verify(emailSenderPort).sendHtmlEmail(eq("seller@nexus.vn"), eq("[Nexus] Approved"), eq("<p>Approved</p>"));
    }

    @Test
    void ingest_walletTopupCompleted_shouldDispatchGenericEmailWhenEnabled() {
        UUID eventId = UUID.randomUUID();
        UUID userId = UUID.randomUUID();
        String email = "buyer@nexus.vn";

        InternalEventRequest request = InternalEventRequest.builder()
                .eventId(eventId)
                .eventType("user.wallet_topup_completed.v1")
                .sourceService("user-service")
                .payload(Map.of(
                        "userId", userId.toString(),
                        "walletType", "BUYER",
                        "amount", 500000,
                        "txnRef", "TOPUP_123"
                ))
                .build();

        when(inboxEventRepository.existsById(eventId)).thenReturn(false);
        when(notificationRepository.save(any(Notification.class))).thenAnswer(inv -> inv.getArgument(0));
        when(userContactRepository.findByUserId(userId)).thenReturn(Optional.of(
                UserContact.builder().userId(userId).email(email).emailStatus("VALID").locale("vi").build()
        ));
        when(channelRepository.save(any(NotificationChannelJpaEntity.class))).thenAnswer(inv -> inv.getArgument(0));
        when(templateRendererPort.renderHtml(eq("generic"), any(), any())).thenReturn("<p>Topup</p>");
        when(templateRendererPort.renderSubject(eq("generic"), any(), any())).thenReturn("[Nexus] Nạp tiền Ví thành công");

        eventIngestionService.ingest(request);

        verify(emailSenderPort).sendHtmlEmail(eq(email), eq("[Nexus] Nạp tiền Ví thành công"), eq("<p>Topup</p>"));
    }

    @Test
    void ingest_walletTopupCompleted_withNullFields_shouldNotThrow500() {
        UUID eventId = UUID.randomUUID();
        UUID userId = UUID.randomUUID();
        Map<String, Object> payload = new java.util.HashMap<>();
        payload.put("userId", userId.toString());
        payload.put("walletType", null);
        payload.put("amount", 500000);
        payload.put("txnRef", null);

        InternalEventRequest request = InternalEventRequest.builder()
                .eventId(eventId)
                .eventType("user.wallet_topup_completed.v1")
                .sourceService("user-service")
                .payload(payload)
                .build();

        when(inboxEventRepository.existsById(eventId)).thenReturn(false);
        when(notificationRepository.save(any(Notification.class))).thenAnswer(inv -> inv.getArgument(0));

        eventIngestionService.ingest(request);

        verify(notificationRepository).save(any(Notification.class));
    }

    @Test
    void ingest_bidOutbidEvent_shouldCreateOutbidNotification() {
        UUID eventId = UUID.randomUUID();
        UUID previousHighestBidderId = UUID.randomUUID();
        UUID newHighestBidderId = UUID.randomUUID();

        InternalEventRequest request = InternalEventRequest.builder()
                .eventId(eventId)
                .eventType("auction.bid.outbid.v1")
                .sourceService("auction-service")
                .payload(Map.of(
                        "auctionId", UUID.randomUUID().toString(),
                        "previousHighestBidderId", previousHighestBidderId.toString(),
                        "newHighestBidderId", newHighestBidderId.toString(),
                        "newAmount", 2500000
                ))
                .build();

        when(inboxEventRepository.existsById(eventId)).thenReturn(false);
        when(notificationRepository.save(any(Notification.class))).thenAnswer(inv -> inv.getArgument(0));

        eventIngestionService.ingest(request);

        ArgumentCaptor<Notification> notifCaptor = ArgumentCaptor.forClass(Notification.class);
        verify(notificationRepository).save(notifCaptor.capture());
        assertThat(notifCaptor.getValue().getType()).isEqualTo(NotificationType.OUTBID);
        assertThat(notifCaptor.getValue().getUserId()).isEqualTo(previousHighestBidderId);
    }

    @Test
    void ingest_orderPaid_whenEmailChannelSaveFails_shouldNotFailIngestion() {
        UUID eventId = UUID.randomUUID();
        UUID buyerId = UUID.randomUUID();

        InternalEventRequest request = InternalEventRequest.builder()
                .eventId(eventId)
                .eventType("order.paid.v1")
                .sourceService("commerce-service")
                .payload(Map.of(
                        "buyerId", buyerId.toString(),
                        "orderId", UUID.randomUUID().toString(),
                        "orderNumber", "ORD-500-GUARD",
                        "totalAmount", 990000
                ))
                .build();

        when(inboxEventRepository.existsById(eventId)).thenReturn(false);
        when(notificationRepository.save(any(Notification.class))).thenAnswer(inv -> inv.getArgument(0));
        when(userContactRepository.findByUserId(buyerId)).thenReturn(Optional.of(
                UserContact.builder().userId(buyerId).email("buyer@nexus.vn").emailStatus("VALID").locale("vi").build()
        ));
        when(channelRepository.save(any(NotificationChannelJpaEntity.class)))
                .thenThrow(new RuntimeException("Simulated DB constraint failure"));

        eventIngestionService.ingest(request);

        verify(webSocketPushPort).pushToUser(eq(buyerId), any());
    }

    @Test
    void ingest_duplicateNotificationDedupKey_shouldSkipDuplicateInsert() {
        UUID eventId = UUID.randomUUID();
        UUID userId = UUID.randomUUID();

        InternalEventRequest request = InternalEventRequest.builder()
                .eventId(eventId)
                .eventType("user.wallet_topup_completed.v1")
                .sourceService("user-service")
                .payload(Map.of("userId", userId.toString(), "amount", 100000))
                .build();

        when(inboxEventRepository.existsById(eventId)).thenReturn(false);
        when(notificationRepository.existsBySourceEventIdAndUserIdAndType(eventId, userId, "WALLET_TOPUP"))
                .thenReturn(true);

        eventIngestionService.ingest(request);

        verify(notificationRepository, never()).save(any(Notification.class));
    }

    @Test
    @SuppressWarnings("unchecked")
    void ingest_orderPaid_shouldPassUuidOrderIdSeparatelyFromOrderNumberAndFormatScientificVnd() {
        UUID eventId = UUID.randomUUID();
        UUID buyerId = UUID.randomUUID();
        UUID orderId = UUID.randomUUID();

        InternalEventRequest request = InternalEventRequest.builder()
                .eventId(eventId)
                .eventType("order.paid.v1")
                .sourceService("commerce-service")
                .payload(Map.of(
                        "orderId", orderId.toString(),
                        "orderNumber", "ORD-20260401-68796F",
                        "buyerId", buyerId.toString(),
                        "totalAmount", 1.42E7
                ))
                .build();

        when(inboxEventRepository.existsById(eventId)).thenReturn(false);
        when(notificationRepository.save(any(Notification.class))).thenAnswer(inv -> inv.getArgument(0));
        when(userContactRepository.findByUserId(buyerId)).thenReturn(Optional.of(
                UserContact.builder()
                        .userId(buyerId)
                        .email("buyer@nexus.vn")
                        .fullName("Nguyen Van Buyer")
                        .emailStatus("VALID")
                        .locale("vi")
                        .build()
        ));
        when(templateRendererPort.renderHtml(eq("order-paid"), any(), any())).thenReturn("<p>Paid</p>");
        when(templateRendererPort.renderSubject(eq("order-paid"), any(), any())).thenReturn("[Nexus] Order Payment Confirmation");
        when(channelRepository.save(any(NotificationChannelJpaEntity.class))).thenAnswer(inv -> inv.getArgument(0));

        eventIngestionService.ingest(request);

        ArgumentCaptor<Notification> notifCaptor = ArgumentCaptor.forClass(Notification.class);
        verify(notificationRepository).save(notifCaptor.capture());
        assertThat(notifCaptor.getValue().getContent())
                .contains("#ORD-20260401-68796F")
                .contains("14.200.000 VND")
                .doesNotContain("E7");

        ArgumentCaptor<Map<String, Object>> varsCaptor = ArgumentCaptor.forClass(Map.class);
        verify(templateRendererPort).renderHtml(eq("order-paid"), varsCaptor.capture(), any());
        assertThat(varsCaptor.getValue().get("orderId")).isEqualTo(orderId.toString());
        assertThat(varsCaptor.getValue().get("orderNumber")).isEqualTo("ORD-20260401-68796F");
        assertThat(varsCaptor.getValue().get("totalAmount")).isEqualTo("14.200.000");
        assertThat(varsCaptor.getValue().get("fullName")).isEqualTo("Nguyen Van Buyer");
    }

    @Test
    @SuppressWarnings("unchecked")
    void ingest_orderRefundedAndCancelled_shouldPassUuidOrderIdAndFormattedVnd() {
        UUID cancelEventId = UUID.randomUUID();
        UUID refundEventId = UUID.randomUUID();
        UUID buyerId = UUID.randomUUID();
        UUID orderId = UUID.randomUUID();

        when(inboxEventRepository.existsById(any())).thenReturn(false);
        when(notificationRepository.save(any(Notification.class))).thenAnswer(inv -> inv.getArgument(0));
        when(userContactRepository.findByUserId(buyerId)).thenReturn(Optional.of(
                UserContact.builder()
                        .userId(buyerId)
                        .email("buyer@nexus.vn")
                        .fullName("Tran Thi Buyer")
                        .emailStatus("VALID")
                        .locale("vi")
                        .build()
        ));
        when(templateRendererPort.renderHtml(any(), any(), any())).thenReturn("<p>OK</p>");
        when(templateRendererPort.renderSubject(any(), any(), any())).thenReturn("[Nexus] Subject");
        when(channelRepository.save(any(NotificationChannelJpaEntity.class))).thenAnswer(inv -> inv.getArgument(0));

        eventIngestionService.ingest(InternalEventRequest.builder()
                .eventId(cancelEventId)
                .eventType("order.cancelled.v1")
                .sourceService("commerce-service")
                .payload(Map.of(
                        "orderId", orderId.toString(),
                        "orderNumber", "ORD-20260401-CANCEL",
                        "buyerId", buyerId.toString(),
                        "reason", "Quá hạn thanh toán"
                ))
                .build());

        eventIngestionService.ingest(InternalEventRequest.builder()
                .eventId(refundEventId)
                .eventType("order.refunded.v1")
                .sourceService("commerce-service")
                .payload(Map.of(
                        "orderId", orderId.toString(),
                        "orderNumber", "ORD-20260401-REFUND",
                        "userId", buyerId.toString(),
                        "amount", 1.775E7,
                        "reason", "Hoàn tiền đơn hủy"
                ))
                .build());

        ArgumentCaptor<Map<String, Object>> cancelVars = ArgumentCaptor.forClass(Map.class);
        verify(templateRendererPort).renderHtml(eq("order-cancelled"), cancelVars.capture(), any());
        assertThat(cancelVars.getValue().get("orderId")).isEqualTo(orderId.toString());
        assertThat(cancelVars.getValue().get("orderNumber")).isEqualTo("ORD-20260401-CANCEL");

        ArgumentCaptor<Map<String, Object>> refundVars = ArgumentCaptor.forClass(Map.class);
        verify(templateRendererPort).renderHtml(eq("order-refund"), refundVars.capture(), any());
        assertThat(refundVars.getValue().get("orderId")).isEqualTo(orderId.toString());
        assertThat(refundVars.getValue().get("orderNumber")).isEqualTo("ORD-20260401-REFUND");
        assertThat(refundVars.getValue().get("refundAmount")).isEqualTo("17.750.000");
    }

    @Test
    @SuppressWarnings("unchecked")
    void ingest_auctionSettledAndWalletTopup_withScientificNotationNumbers_shouldFormatVndCleanly() {
        UUID auctionEventId = UUID.randomUUID();
        UUID topupEventId = UUID.randomUUID();
        UUID winnerId = UUID.randomUUID();

        when(inboxEventRepository.existsById(any())).thenReturn(false);
        when(notificationRepository.save(any(Notification.class))).thenAnswer(inv -> inv.getArgument(0));
        when(userContactRepository.findByUserId(winnerId)).thenReturn(Optional.of(
                UserContact.builder()
                        .userId(winnerId)
                        .email("winner@nexus.vn")
                        .fullName("Winner Pro")
                        .emailStatus("VALID")
                        .locale("vi")
                        .build()
        ));
        when(templateRendererPort.renderHtml(any(), any(), any())).thenReturn("<p>OK</p>");
        when(templateRendererPort.renderSubject(any(), any(), any())).thenReturn("[Nexus] Subject");
        when(channelRepository.save(any(NotificationChannelJpaEntity.class))).thenAnswer(inv -> inv.getArgument(0));

        eventIngestionService.ingest(InternalEventRequest.builder()
                .eventId(auctionEventId)
                .eventType("auction.settled.v1")
                .sourceService("auction-service")
                .payload(Map.of(
                        "auctionId", UUID.randomUUID().toString(),
                        "winnerId", winnerId.toString(),
                        "productNameSnapshot", "Omega Seamaster",
                        "finalPrice", 1.0758E8
                ))
                .build());

        eventIngestionService.ingest(InternalEventRequest.builder()
                .eventId(topupEventId)
                .eventType("user.wallet_topup_completed.v1")
                .sourceService("user-service")
                .payload(Map.of(
                        "userId", winnerId.toString(),
                        "walletType", "BUYER",
                        "amount", 1.42E7,
                        "txnRef", "TOPUP_SCI"
                ))
                .build());

        ArgumentCaptor<Map<String, Object>> wonVars = ArgumentCaptor.forClass(Map.class);
        verify(templateRendererPort).renderHtml(eq("auction-won"), wonVars.capture(), any());
        assertThat(wonVars.getValue().get("winningAmount")).isEqualTo("107.580.000");

        ArgumentCaptor<Map<String, Object>> topupVars = ArgumentCaptor.forClass(Map.class);
        verify(templateRendererPort).renderHtml(eq("generic"), topupVars.capture(), any());
        assertThat(topupVars.getValue().get("content").toString())
                .contains("14.200.000 VND")
                .doesNotContain("E7");
    }

    @Test
    @SuppressWarnings("unchecked")
    void ingest_passwordResetAndChanged_whenExistingContactMissingFullName_shouldBackfillFromLookupPort() {
        UUID userId = UUID.randomUUID();
        UserContact existingWithoutName = UserContact.builder()
                .userId(userId)
                .email("buyer@nexus.vn")
                .fullName(null)
                .emailStatus("VALID")
                .locale("vi")
                .build();

        UserContactLookupPort lookupPort = id -> Optional.of(
                UserContact.builder()
                        .userId(id)
                        .email("buyer@nexus.vn")
                        .fullName("Thai Tan Phu")
                        .emailStatus("VALID")
                        .locale("vi")
                        .build()
        );

        EventIngestionServiceImpl serviceWithLookup = new EventIngestionServiceImpl(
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
                lookupPort
        );

        when(inboxEventRepository.existsById(any())).thenReturn(false);
        when(notificationRepository.save(any(Notification.class))).thenAnswer(inv -> inv.getArgument(0));
        when(userContactRepository.findByUserId(userId)).thenReturn(Optional.of(existingWithoutName));
        when(userContactRepository.save(any(UserContact.class))).thenAnswer(inv -> inv.getArgument(0));
        when(templateRendererPort.renderHtml(any(), any(), any())).thenReturn("<p>Security</p>");
        when(templateRendererPort.renderSubject(any(), any(), any())).thenReturn("[Nexus] Security");
        when(channelRepository.save(any(NotificationChannelJpaEntity.class))).thenAnswer(inv -> inv.getArgument(0));

        serviceWithLookup.ingest(InternalEventRequest.builder()
                .eventId(UUID.randomUUID())
                .eventType("user.password-reset-requested.v1")
                .sourceService("user-service")
                .payload(Map.of(
                        "userId", userId.toString(),
                        "email", "buyer@nexus.vn",
                        "resetCode", "889900"
                ))
                .build());

        ArgumentCaptor<Map<String, Object>> resetVars = ArgumentCaptor.forClass(Map.class);
        verify(templateRendererPort).renderHtml(eq("password-reset"), resetVars.capture(), any());
        assertThat(resetVars.getValue().get("fullName")).isEqualTo("Thai Tan Phu");
        assertThat(existingWithoutName.getFullName()).isEqualTo("Thai Tan Phu");

        serviceWithLookup.ingest(InternalEventRequest.builder()
                .eventId(UUID.randomUUID())
                .eventType("user.password-changed.v1")
                .sourceService("user-service")
                .payload(Map.of(
                        "userId", userId.toString(),
                        "email", "buyer@nexus.vn"
                ))
                .build());

        ArgumentCaptor<Map<String, Object>> changedVars = ArgumentCaptor.forClass(Map.class);
        verify(templateRendererPort).renderHtml(eq("password-changed"), changedVars.capture(), any());
        assertThat(changedVars.getValue().get("fullName")).isEqualTo("Thai Tan Phu");
    }
}
