package com.nexus.notification.application.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.nexus.notification.application.dto.InternalEventRequest;
import com.nexus.notification.application.port.EmailSenderPort;
import com.nexus.notification.application.port.TemplateRendererPort;
import com.nexus.notification.application.port.WebSocketPushPort;
import com.nexus.notification.domain.model.Notification;
import com.nexus.notification.domain.model.UserContact;
import com.nexus.notification.domain.repository.InboxEventRepository;
import com.nexus.notification.domain.repository.NotificationChannelRepository;
import com.nexus.notification.domain.repository.NotificationPreferenceRepository;
import com.nexus.notification.domain.repository.NotificationRepository;
import com.nexus.notification.domain.repository.UserContactRepository;
import com.nexus.notification.infrastructure.persistence.entity.NotificationChannelJpaEntity;
import com.nexus.notification.infrastructure.persistence.repository.EventLogSpringDataRepository;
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
import static org.mockito.Mockito.atLeastOnce;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class EventIngestionEmailContextTest {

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

    private EventIngestionServiceImpl service;

    @BeforeEach
    void setUp() {
        service = new EventIngestionServiceImpl(
                inboxEventRepository,
                notificationRepository,
                preferenceRepository,
                userContactRepository,
                channelRepository,
                eventLogRepository,
                webSocketPushPort,
                emailSenderPort,
                templateRendererPort,
                new ObjectMapper()
        );
    }

    @Test
    void dispatchEmail_retryableTemplate_whenImmediateSendFails_shouldPersistTemplateNameVarsAndRenderedSubject() {
        UUID eventId = UUID.randomUUID();
        UUID buyerId = UUID.randomUUID();
        UUID orderId = UUID.randomUUID();

        InternalEventRequest request = InternalEventRequest.builder()
                .eventId(eventId)
                .eventType("order.paid.v1")
                .sourceService("commerce-service")
                .payload(Map.of(
                        "orderId", orderId.toString(),
                        "orderNumber", "ORD-20261126-RETRY",
                        "buyerId", buyerId.toString(),
                        "totalAmount", 14200000
                ))
                .build();

        when(inboxEventRepository.existsById(eventId)).thenReturn(false);
        when(notificationRepository.save(any(Notification.class))).thenAnswer(inv -> {
            Notification n = inv.getArgument(0);
            n.setId(UUID.randomUUID());
            return n;
        });
        when(userContactRepository.findByUserId(buyerId)).thenReturn(Optional.of(
                UserContact.builder()
                        .userId(buyerId)
                        .email("buyer@gmail.com")
                        .fullName("Thai Tan Phu")
                        .emailStatus("VALID")
                        .locale("vi")
                        .build()
        ));
        when(templateRendererPort.renderSubject(eq("order-paid"), any(), any()))
                .thenReturn("[Nexus] Order Payment Confirmation");
        when(templateRendererPort.renderHtml(eq("order-paid"), any(), any()))
                .thenReturn("<p>Order Paid</p>");
        when(channelRepository.save(any(NotificationChannelJpaEntity.class))).thenAnswer(inv -> {
            NotificationChannelJpaEntity ch = inv.getArgument(0);
            if (ch.getId() == null) {
                ch.setId(UUID.randomUUID());
            }
            return ch;
        });
        doThrow(new RuntimeException("Authentication failed")).when(emailSenderPort).sendHtmlEmail(any(), any(), any());

        service.ingest(request);

        ArgumentCaptor<NotificationChannelJpaEntity> captor = ArgumentCaptor.forClass(NotificationChannelJpaEntity.class);
        verify(channelRepository, atLeastOnce()).save(captor.capture());

        NotificationChannelJpaEntity saved = captor.getValue();
        assertThat(saved.getStatus()).isEqualTo("PENDING");
        assertThat(saved.isRetryable()).isTrue();
        assertThat(saved.getTemplateName()).isEqualTo("order-paid");
        assertThat(saved.getRenderedSubject()).isEqualTo("[Nexus] Order Payment Confirmation");
        assertThat(saved.getTemplateVars())
                .contains("\"fullName\":\"Thai Tan Phu\"")
                .contains("ORD-20261126-RETRY");
    }

    @Test
    void dispatchEmail_otpTemplate_whenImmediateSendFails_shouldNotPersistOtpVarsAndMarkNonRetryableFailed() {
        UUID eventId = UUID.randomUUID();
        UUID userId = UUID.randomUUID();

        InternalEventRequest request = InternalEventRequest.builder()
                .eventId(eventId)
                .eventType("user.password-reset-requested.v1")
                .sourceService("user-service")
                .payload(Map.of(
                        "userId", userId.toString(),
                        "email", "buyer@gmail.com",
                        "resetCode", "778899"
                ))
                .build();

        when(inboxEventRepository.existsById(eventId)).thenReturn(false);
        when(notificationRepository.save(any(Notification.class))).thenAnswer(inv -> {
            Notification n = inv.getArgument(0);
            n.setId(UUID.randomUUID());
            return n;
        });
        when(userContactRepository.findByUserId(userId)).thenReturn(Optional.of(
                UserContact.builder()
                        .userId(userId)
                        .email("buyer@gmail.com")
                        .fullName("Thai Tan Phu")
                        .emailStatus("VALID")
                        .locale("vi")
                        .build()
        ));
        when(templateRendererPort.renderSubject(eq("password-reset"), any(), any()))
                .thenReturn("[Nexus] Your Password Reset OTP Code");
        when(templateRendererPort.renderHtml(eq("password-reset"), any(), any()))
                .thenReturn("<p>OTP: 778899</p>");
        when(channelRepository.save(any(NotificationChannelJpaEntity.class))).thenAnswer(inv -> {
            NotificationChannelJpaEntity ch = inv.getArgument(0);
            if (ch.getId() == null) {
                ch.setId(UUID.randomUUID());
            }
            return ch;
        });
        doThrow(new RuntimeException("Authentication failed")).when(emailSenderPort).sendHtmlEmail(any(), any(), any());

        service.ingest(request);

        ArgumentCaptor<NotificationChannelJpaEntity> captor = ArgumentCaptor.forClass(NotificationChannelJpaEntity.class);
        verify(channelRepository, atLeastOnce()).save(captor.capture());

        NotificationChannelJpaEntity saved = captor.getValue();
        assertThat(saved.getStatus()).isEqualTo("FAILED");
        assertThat(saved.isRetryable()).isFalse();
        assertThat(saved.getTemplateVars()).isNull();
    }
}
