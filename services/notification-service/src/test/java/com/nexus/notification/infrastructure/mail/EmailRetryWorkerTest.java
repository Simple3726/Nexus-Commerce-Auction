package com.nexus.notification.infrastructure.mail;

import com.nexus.notification.application.port.EmailSenderPort;
import com.nexus.notification.application.port.TemplateRendererPort;
import com.nexus.notification.domain.model.Notification;
import com.nexus.notification.domain.model.NotificationType;
import com.nexus.notification.domain.model.UserContact;
import com.nexus.notification.domain.repository.NotificationChannelRepository;
import com.nexus.notification.domain.repository.NotificationRepository;
import com.nexus.notification.domain.repository.UserContactRepository;
import com.nexus.notification.infrastructure.persistence.entity.NotificationChannelJpaEntity;
import com.nexus.notification.infrastructure.persistence.entity.NotificationDeliveryAttemptJpaEntity;
import java.time.Instant;
import java.util.List;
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
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class EmailRetryWorkerTest {

    @Mock
    private NotificationChannelRepository channelRepository;
    @Mock
    private NotificationRepository notificationRepository;
    @Mock
    private UserContactRepository userContactRepository;
    @Mock
    private EmailSenderPort emailSenderPort;
    @Mock
    private TemplateRendererPort templateRendererPort;

    private EmailRetryWorker worker;

    @BeforeEach
    void setUp() {
        worker = new EmailRetryWorker(
                channelRepository,
                notificationRepository,
                userContactRepository,
                emailSenderPort,
                templateRendererPort
        );
    }

    @Test
    void retryPendingChannels_emptyList_doesNothing() {
        when(channelRepository.findPendingRetryable(any())).thenReturn(List.of());

        worker.retryPendingChannels();

        verify(notificationRepository, never()).findById(any());
        verify(emailSenderPort, never()).sendHtmlEmail(any(), any(), any());
    }

    @Test
    void processChannelRetry_success_marksChannelSentAndRecordsAttempt() {
        UUID channelId = UUID.randomUUID();
        UUID notifId = UUID.randomUUID();
        UUID userId = UUID.randomUUID();

        NotificationChannelJpaEntity channel = NotificationChannelJpaEntity.builder()
                .id(channelId)
                .notificationId(notifId)
                .channel("EMAIL")
                .recipient("buyer@nexus.vn")
                .status("PENDING")
                .retryCount(1)
                .retryLimit(3)
                .isRetryable(true)
                .build();

        Notification notification = Notification.builder()
                .id(notifId)
                .userId(userId)
                .title("Đấu giá thành công")
                .content("Bạn đã thắng sản phẩm")
                .build();

        UserContact contact = UserContact.builder()
                .userId(userId)
                .email("buyer@nexus.vn")
                .fullName("Buyer Name")
                .emailStatus("VALID")
                .locale("vi")
                .build();

        when(notificationRepository.findById(notifId)).thenReturn(Optional.of(notification));
        when(userContactRepository.findByUserId(userId)).thenReturn(Optional.of(contact));
        when(templateRendererPort.renderHtml(eq("generic"), any(), any())).thenReturn("<p>Rendered HTML</p>");

        worker.processChannelRetry(channel);

        verify(emailSenderPort).sendHtmlEmail(eq("buyer@nexus.vn"), eq("Đấu giá thành công"), eq("<p>Rendered HTML</p>"));
        assertThat(channel.getStatus()).isEqualTo("SENT");
        assertThat(channel.getSentAt()).isNotNull();
        assertThat(channel.getErrorMessage()).isNull();

        ArgumentCaptor<NotificationDeliveryAttemptJpaEntity> attemptCaptor =
                ArgumentCaptor.forClass(NotificationDeliveryAttemptJpaEntity.class);
        verify(channelRepository).recordAttempt(attemptCaptor.capture());
        assertThat(attemptCaptor.getValue().getStatus()).isEqualTo("SENT");
        assertThat(attemptCaptor.getValue().getAttemptNo()).isEqualTo(2);
    }

    @Test
    void processChannelRetry_transientError_incrementsRetryCountAndSchedulesBackoff() {
        UUID channelId = UUID.randomUUID();
        UUID notifId = UUID.randomUUID();
        UUID userId = UUID.randomUUID();

        NotificationChannelJpaEntity channel = NotificationChannelJpaEntity.builder()
                .id(channelId)
                .notificationId(notifId)
                .channel("EMAIL")
                .recipient("buyer@nexus.vn")
                .status("PENDING")
                .retryCount(1)
                .retryLimit(3)
                .isRetryable(true)
                .build();

        Notification notification = Notification.builder()
                .id(notifId)
                .userId(userId)
                .title("Thông báo")
                .content("Nội dung")
                .build();

        when(notificationRepository.findById(notifId)).thenReturn(Optional.of(notification));
        when(userContactRepository.findByUserId(userId)).thenReturn(Optional.empty());
        when(templateRendererPort.renderHtml(eq("generic"), any(), any())).thenReturn("<p>HTML</p>");
        doThrow(new RuntimeException("Connection timed out"))
                .when(emailSenderPort).sendHtmlEmail(any(), any(), any());

        worker.processChannelRetry(channel);

        assertThat(channel.getStatus()).isEqualTo("PENDING");
        assertThat(channel.getRetryCount()).isEqualTo(2);
        assertThat(channel.getNextRetryAt()).isNotNull();
        assertThat(channel.isRetryable()).isTrue();

        ArgumentCaptor<NotificationDeliveryAttemptJpaEntity> attemptCaptor =
                ArgumentCaptor.forClass(NotificationDeliveryAttemptJpaEntity.class);
        verify(channelRepository).recordAttempt(attemptCaptor.capture());
        assertThat(attemptCaptor.getValue().getStatus()).isEqualTo("FAILED");
        assertThat(attemptCaptor.getValue().getAttemptNo()).isEqualTo(2);
    }

    @Test
    void processChannelRetry_permanentError_marksFailedAndUpdatesUserContactBounced() {
        UUID channelId = UUID.randomUUID();
        UUID notifId = UUID.randomUUID();
        UUID userId = UUID.randomUUID();

        NotificationChannelJpaEntity channel = NotificationChannelJpaEntity.builder()
                .id(channelId)
                .notificationId(notifId)
                .channel("EMAIL")
                .recipient("invalid@nexus.vn")
                .status("PENDING")
                .retryCount(1)
                .retryLimit(3)
                .isRetryable(true)
                .build();

        Notification notification = Notification.builder()
                .id(notifId)
                .userId(userId)
                .title("Thông báo")
                .content("Nội dung")
                .build();

        UserContact contact = UserContact.builder()
                .userId(userId)
                .email("invalid@nexus.vn")
                .emailStatus("VALID")
                .build();

        when(notificationRepository.findById(notifId)).thenReturn(Optional.of(notification));
        when(userContactRepository.findByUserId(userId)).thenReturn(Optional.of(contact));
        when(templateRendererPort.renderHtml(eq("generic"), any(), any())).thenReturn("<p>HTML</p>");
        doThrow(new RuntimeException("550 5.1.1 User unknown / recipient rejected"))
                .when(emailSenderPort).sendHtmlEmail(any(), any(), any());

        worker.processChannelRetry(channel);

        assertThat(channel.getStatus()).isEqualTo("FAILED");
        assertThat(channel.isRetryable()).isFalse();
        assertThat(channel.getNextRetryAt()).isNull();

        verify(userContactRepository).save(contact);
        assertThat(contact.getEmailStatus()).isEqualTo("BOUNCED");
    }

    @Test
    void processChannelRetry_exceededRetryLimit_marksFailed() {
        UUID channelId = UUID.randomUUID();
        UUID notifId = UUID.randomUUID();

        NotificationChannelJpaEntity channel = NotificationChannelJpaEntity.builder()
                .id(channelId)
                .notificationId(notifId)
                .channel("EMAIL")
                .recipient("buyer@nexus.vn")
                .status("PENDING")
                .retryCount(2)
                .retryLimit(3)
                .isRetryable(true)
                .build();

        Notification notification = Notification.builder()
                .id(notifId)
                .userId(UUID.randomUUID())
                .title("Thông báo")
                .content("Nội dung")
                .build();

        when(notificationRepository.findById(notifId)).thenReturn(Optional.of(notification));
        when(userContactRepository.findByUserId(any())).thenReturn(Optional.empty());
        when(templateRendererPort.renderHtml(eq("generic"), any(), any())).thenReturn("<p>HTML</p>");
        doThrow(new RuntimeException("Temporary connection failure"))
                .when(emailSenderPort).sendHtmlEmail(any(), any(), any());

        worker.processChannelRetry(channel);

        // Attempt 3 reached retryLimit 3 -> marked FAILED
        assertThat(channel.getStatus()).isEqualTo("FAILED");
        assertThat(channel.isRetryable()).isFalse();
        assertThat(channel.getRetryCount()).isEqualTo(3);
    }

    @Test
    void processChannelRetry_undeliverableContact_cancelsChannel() {
        UUID channelId = UUID.randomUUID();
        UUID notifId = UUID.randomUUID();
        UUID userId = UUID.randomUUID();

        NotificationChannelJpaEntity channel = NotificationChannelJpaEntity.builder()
                .id(channelId)
                .notificationId(notifId)
                .channel("EMAIL")
                .recipient("bounced@nexus.vn")
                .status("PENDING")
                .retryCount(1)
                .retryLimit(3)
                .isRetryable(true)
                .build();

        Notification notification = Notification.builder()
                .id(notifId)
                .userId(userId)
                .title("Thông báo")
                .content("Nội dung")
                .build();

        UserContact contact = UserContact.builder()
                .userId(userId)
                .email("bounced@nexus.vn")
                .emailStatus("BOUNCED")
                .build();

        when(notificationRepository.findById(notifId)).thenReturn(Optional.of(notification));
        when(userContactRepository.findByUserId(userId)).thenReturn(Optional.of(contact));

        worker.processChannelRetry(channel);

        verify(emailSenderPort, never()).sendHtmlEmail(any(), any(), any());
        assertThat(channel.getStatus()).isEqualTo("CANCELLED");
        assertThat(channel.isRetryable()).isFalse();
    }

    @Test
    void processChannelRetry_staleRetryCountBehindDbAttempts_usesNextDbAttemptNo() {
        UUID channelId = UUID.randomUUID();
        UUID notifId = UUID.randomUUID();
        UUID userId = UUID.randomUUID();

        NotificationChannelJpaEntity channel = NotificationChannelJpaEntity.builder()
                .id(channelId)
                .notificationId(notifId)
                .channel("EMAIL")
                .recipient("buyer@nexus.vn")
                .status("PENDING")
                .retryCount(1)
                .retryLimit(3)
                .isRetryable(true)
                .build();

        Notification notification = Notification.builder()
                .id(notifId)
                .userId(userId)
                .title("Retry Test")
                .content("Body")
                .build();

        when(channelRepository.findMaxAttemptNo(channelId)).thenReturn(2);
        when(notificationRepository.findById(notifId)).thenReturn(Optional.of(notification));
        when(userContactRepository.findByUserId(userId)).thenReturn(Optional.empty());
        when(templateRendererPort.renderHtml(eq("generic"), any(), any())).thenReturn("<p>HTML</p>");

        worker.processChannelRetry(channel);

        ArgumentCaptor<NotificationDeliveryAttemptJpaEntity> attemptCaptor =
                ArgumentCaptor.forClass(NotificationDeliveryAttemptJpaEntity.class);
        verify(channelRepository).recordAttempt(attemptCaptor.capture());
        assertThat(attemptCaptor.getValue().getAttemptNo()).isEqualTo(3);
        assertThat(attemptCaptor.getValue().getStatus()).isEqualTo("SENT");
        assertThat(channel.getStatus()).isEqualTo("SENT");
        assertThat(channel.getRetryCount()).isEqualTo(3);
    }

    @Test
    void retryPendingChannels_oneChannelThrows_continuesRemainingChannels() {
        UUID brokenChannelId = UUID.randomUUID();
        UUID brokenNotifId = UUID.randomUUID();
        UUID healthyChannelId = UUID.randomUUID();
        UUID healthyNotifId = UUID.randomUUID();
        UUID userId = UUID.randomUUID();

        NotificationChannelJpaEntity broken = NotificationChannelJpaEntity.builder()
                .id(brokenChannelId)
                .notificationId(brokenNotifId)
                .channel("EMAIL")
                .recipient("broken@nexus.vn")
                .status("PENDING")
                .retryCount(0)
                .retryLimit(3)
                .isRetryable(true)
                .build();

        NotificationChannelJpaEntity healthy = NotificationChannelJpaEntity.builder()
                .id(healthyChannelId)
                .notificationId(healthyNotifId)
                .channel("EMAIL")
                .recipient("healthy@nexus.vn")
                .status("PENDING")
                .retryCount(0)
                .retryLimit(3)
                .isRetryable(true)
                .build();

        when(channelRepository.findPendingRetryable(any())).thenReturn(List.of(broken, healthy));
        when(channelRepository.findMaxAttemptNo(any())).thenReturn(0);
        when(notificationRepository.findById(brokenNotifId)).thenThrow(new RuntimeException("Simulated DB error"));
        when(notificationRepository.findById(healthyNotifId)).thenReturn(Optional.of(Notification.builder()
                .id(healthyNotifId)
                .userId(userId)
                .title("Healthy")
                .content("OK")
                .build()));
        when(userContactRepository.findByUserId(userId)).thenReturn(Optional.empty());
        when(templateRendererPort.renderHtml(eq("generic"), any(), any())).thenReturn("<p>OK</p>");

        worker.retryPendingChannels();

        verify(emailSenderPort).sendHtmlEmail(eq("healthy@nexus.vn"), eq("Healthy"), eq("<p>OK</p>"));
        assertThat(healthy.getStatus()).isEqualTo("SENT");
    }

    @Test
    void processChannelRetry_otpNotificationType_skipsEmailAndMarksNonRetryableFailed() {
        UUID channelId = UUID.randomUUID();
        UUID notifId = UUID.randomUUID();
        UUID userId = UUID.randomUUID();

        NotificationChannelJpaEntity channel = NotificationChannelJpaEntity.builder()
                .id(channelId)
                .notificationId(notifId)
                .channel("EMAIL")
                .recipient("victim@nexus.vn")
                .status("PENDING")
                .retryCount(0)
                .retryLimit(3)
                .isRetryable(true)
                .nextRetryAt(Instant.now().minusSeconds(5))
                .build();

        Notification otpNotification = Notification.builder()
                .id(notifId)
                .userId(userId)
                .type(NotificationType.WITHDRAW_OTP)
                .title("Mã xác thực OTP rút tiền Ví NEXUS")
                .content("Yêu cầu xác thực rút tiền đã được gửi mã OTP tới email đăng ký của bạn.")
                .build();

        when(notificationRepository.findById(notifId)).thenReturn(Optional.of(otpNotification));

        worker.processChannelRetry(channel);

        verify(emailSenderPort, never()).sendHtmlEmail(any(), any(), any());
        verify(channelRepository).save(channel);
        assertThat(channel.getStatus()).isEqualTo("FAILED");
        assertThat(channel.isRetryable()).isFalse();
        assertThat(channel.getNextRetryAt()).isNull();
    }
}
