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
import java.time.Duration;
import java.time.Instant;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

@Component
public class EmailRetryWorker {

    private static final Logger log = LoggerFactory.getLogger(EmailRetryWorker.class);

    private final NotificationChannelRepository channelRepository;
    private final NotificationRepository notificationRepository;
    private final UserContactRepository userContactRepository;
    private final EmailSenderPort emailSenderPort;
    private final TemplateRendererPort templateRendererPort;

    public EmailRetryWorker(
            NotificationChannelRepository channelRepository,
            NotificationRepository notificationRepository,
            UserContactRepository userContactRepository,
            EmailSenderPort emailSenderPort,
            TemplateRendererPort templateRendererPort
    ) {
        this.channelRepository = channelRepository;
        this.notificationRepository = notificationRepository;
        this.userContactRepository = userContactRepository;
        this.emailSenderPort = emailSenderPort;
        this.templateRendererPort = templateRendererPort;
    }

    @Scheduled(fixedDelayString = "${notification.retry.fixed-delay-ms:10000}")
    public void retryPendingChannels() {
        Instant now = Instant.now();
        List<NotificationChannelJpaEntity> pendingChannels = channelRepository.findPendingRetryable(now);

        if (pendingChannels.isEmpty()) {
            return;
        }

        log.info("Found [{}] pending notification channel(s) eligible for retry", pendingChannels.size());

        for (NotificationChannelJpaEntity channel : pendingChannels) {
            if (!"EMAIL".equalsIgnoreCase(channel.getChannel())) {
                continue;
            }
            try {
                processChannelRetry(channel);
            } catch (Exception ex) {
                log.error("Unexpected error while retrying channel [{}]: {}", channel.getId(), ex.getMessage(), ex);
            }
        }
    }

    public void processChannelRetry(NotificationChannelJpaEntity channel) {
        int maxRecordedAttempt = channel.getId() != null ? channelRepository.findMaxAttemptNo(channel.getId()) : 0;
        int effectivePreviousAttempts = Math.max(channel.getRetryCount(), maxRecordedAttempt);

        if (channel.getRetryLimit() > 0 && effectivePreviousAttempts >= channel.getRetryLimit()) {
            log.warn("Channel [{}] already reached retry limit [{}] (dbMaxAttempt={}). Marking FAILED",
                    channel.getId(), channel.getRetryLimit(), maxRecordedAttempt);
            channel.setStatus("FAILED");
            channel.setRetryCount(effectivePreviousAttempts);
            channel.setRetryable(false);
            channel.setFailedAt(Instant.now());
            channel.setNextRetryAt(null);
            channel.setUpdatedAt(Instant.now());
            channelRepository.save(channel);
            return;
        }

        int attemptNo = effectivePreviousAttempts + 1;
        Instant startTime = Instant.now();

        Notification notif = notificationRepository.findById(channel.getNotificationId()).orElse(null);
        if (notif == null) {
            log.warn("Notification [{}] not found for channel [{}]. Marking non-retryable FAILED",
                    channel.getNotificationId(), channel.getId());
            channel.setStatus("FAILED");
            channel.setRetryable(false);
            channel.setFailedAt(Instant.now());
            channel.setErrorMessage("Notification entity not found");
            channelRepository.save(channel);
            return;
        }

        if (isOtpNotificationType(notif.getType())) {
            log.warn("Skipping retry for OTP notification channel [{}] (type={}); OTP codes are never stored for retry",
                    channel.getId(), notif.getType());
            channel.setStatus("FAILED");
            channel.setRetryable(false);
            channel.setFailedAt(Instant.now());
            channel.setNextRetryAt(null);
            channel.setErrorMessage("OTP email delivery is non-retryable for security");
            channel.setUpdatedAt(Instant.now());
            channelRepository.save(channel);
            return;
        }

        UserContact contact = userContactRepository.findByUserId(notif.getUserId()).orElse(null);
        if (contact != null && !contact.isDeliverable()) {
            log.info("User contact for [{}] has undeliverable status [{}]. Cancelling channel [{}]",
                    notif.getUserId(), contact.getEmailStatus(), channel.getId());
            channel.setStatus("CANCELLED");
            channel.setRetryable(false);
            channel.setErrorMessage("Recipient marked as " + contact.getEmailStatus());
            channelRepository.save(channel);
            return;
        }

        try {
            Locale locale = Locale.forLanguageTag(contact != null && contact.getLocale() != null ? contact.getLocale() : "vi");
            Map<String, Object> vars = new HashMap<>();
            vars.put("subject", notif.getTitle());
            vars.put("content", notif.getContent());
            vars.put("headline", notif.getTitle());
            if (contact != null && contact.getFullName() != null) {
                vars.put("fullName", contact.getFullName());
            }

            String html = templateRendererPort.renderHtml("generic", vars, locale);
            emailSenderPort.sendHtmlEmail(channel.getRecipient(), notif.getTitle(), html);

            channel.setStatus("SENT");
            channel.setRetryCount(attemptNo);
            channel.setSentAt(Instant.now());
            channel.setErrorMessage(null);
            channel.setNextRetryAt(null);
            channel.setUpdatedAt(Instant.now());
            channelRepository.save(channel);

            channelRepository.recordAttempt(NotificationDeliveryAttemptJpaEntity.builder()
                    .notificationChannelId(channel.getId())
                    .attemptNo(attemptNo)
                    .status("SENT")
                    .startedAt(startTime)
                    .finishedAt(Instant.now())
                    .build());

            log.info("Successfully retried email delivery for channel [{}] at attempt [{}]", channel.getId(), attemptNo);
        } catch (Exception e) {
            log.warn("Retry failed for channel [{}] attempt [{}]: {}", channel.getId(), attemptNo, e.getMessage());

            boolean isPermanent = isPermanentBounce(e);
            channel.setRetryCount(attemptNo);
            channel.setErrorMessage(e.getMessage());
            channel.setUpdatedAt(Instant.now());

            if (attemptNo >= channel.getRetryLimit() || isPermanent) {
                channel.setStatus("FAILED");
                channel.setRetryable(false);
                channel.setFailedAt(Instant.now());
                channel.setNextRetryAt(null);

                if (isPermanent && contact != null) {
                    log.warn("Permanent email bounce detected for user [{}]. Marking status as BOUNCED", contact.getUserId());
                    contact.setEmailStatus("BOUNCED");
                    contact.setUpdatedAt(Instant.now());
                    userContactRepository.save(contact);
                }
            } else {
                Duration backoff = calculateBackoff(attemptNo);
                channel.setNextRetryAt(Instant.now().plus(backoff));
            }

            channelRepository.save(channel);

            channelRepository.recordAttempt(NotificationDeliveryAttemptJpaEntity.builder()
                    .notificationChannelId(channel.getId())
                    .attemptNo(attemptNo)
                    .status("FAILED")
                    .errorMessage(e.getMessage())
                    .startedAt(startTime)
                    .finishedAt(Instant.now())
                    .build());
        }
    }

    public Duration calculateBackoff(int attemptNo) {
        return switch (attemptNo) {
            case 1 -> Duration.ofMinutes(1);
            case 2 -> Duration.ofMinutes(5);
            case 3 -> Duration.ofMinutes(15);
            default -> Duration.ofMinutes(15);
        };
    }

    private static boolean isOtpNotificationType(NotificationType type) {
        return type == NotificationType.REGISTRATION_OTP
                || type == NotificationType.PASSWORD_RESET
                || type == NotificationType.WITHDRAW_OTP;
    }

    private boolean isPermanentBounce(Throwable t) {
        if (t == null || t.getMessage() == null) {
            return false;
        }
        String msg = t.getMessage().toLowerCase();
        return msg.contains("550") || msg.contains("user unknown")
                || msg.contains("mailbox not found") || msg.contains("recipient rejected")
                || msg.contains("permanent failure") || msg.contains("bounced");
    }
}
