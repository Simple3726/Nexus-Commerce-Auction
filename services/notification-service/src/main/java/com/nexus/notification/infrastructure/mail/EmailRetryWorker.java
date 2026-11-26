package com.nexus.notification.infrastructure.mail;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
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
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

@Component
public class EmailRetryWorker {

    private static final Logger log = LoggerFactory.getLogger(EmailRetryWorker.class);
    private static final TypeReference<Map<String, Object>> MAP_TYPE_REF = new TypeReference<>() {};

    private final NotificationChannelRepository channelRepository;
    private final NotificationRepository notificationRepository;
    private final UserContactRepository userContactRepository;
    private final EmailSenderPort emailSenderPort;
    private final TemplateRendererPort templateRendererPort;
    private final ObjectMapper objectMapper;
    private final int maxBatchSize;

    public EmailRetryWorker(
            NotificationChannelRepository channelRepository,
            NotificationRepository notificationRepository,
            UserContactRepository userContactRepository,
            EmailSenderPort emailSenderPort,
            TemplateRendererPort templateRendererPort
    ) {
        this(channelRepository, notificationRepository, userContactRepository,
                emailSenderPort, templateRendererPort, new ObjectMapper(), 10);
    }

    @Autowired
    public EmailRetryWorker(
            NotificationChannelRepository channelRepository,
            NotificationRepository notificationRepository,
            UserContactRepository userContactRepository,
            EmailSenderPort emailSenderPort,
            TemplateRendererPort templateRendererPort,
            ObjectMapper objectMapper,
            @Value("${notification.retry.batch-size:10}") int maxBatchSize
    ) {
        this.channelRepository = channelRepository;
        this.notificationRepository = notificationRepository;
        this.userContactRepository = userContactRepository;
        this.emailSenderPort = emailSenderPort;
        this.templateRendererPort = templateRendererPort;
        this.objectMapper = objectMapper != null ? objectMapper : new ObjectMapper();
        this.maxBatchSize = Math.max(1, maxBatchSize);
    }

    @Scheduled(fixedDelayString = "${notification.retry.fixed-delay-ms:10000}")
    public void retryPendingChannels() {
        Instant now = Instant.now();
        List<NotificationChannelJpaEntity> pendingChannels = channelRepository.findPendingRetryable(now);

        if (pendingChannels.isEmpty()) {
            return;
        }

        log.info("Found [{}] pending notification channel(s) eligible for retry (batch cap={})",
                pendingChannels.size(), maxBatchSize);

        int processed = 0;
        for (NotificationChannelJpaEntity channel : pendingChannels) {
            if (!"EMAIL".equalsIgnoreCase(channel.getChannel())) {
                continue;
            }
            if (processed >= maxBatchSize) {
                log.info("Reached retry batch limit [{}]; deferring remaining [{}] channel(s) to next cycle",
                        maxBatchSize, pendingChannels.size() - processed);
                break;
            }
            processed++;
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

            String templateName = channel.getTemplateName();
            String html;
            String emailSubject;

            if (templateName != null && !templateName.isBlank()) {
                Map<String, Object> vars = deserializeTemplateVars(channel.getTemplateVars());
                if ((!vars.containsKey("fullName") || vars.get("fullName") == null || vars.get("fullName").toString().isBlank())
                        && contact != null && contact.getFullName() != null && !contact.getFullName().isBlank()) {
                    vars.put("fullName", contact.getFullName());
                }
                if ("generic".equalsIgnoreCase(templateName)) {
                    vars.putIfAbsent("subject", notif.getTitle());
                    vars.putIfAbsent("headline", notif.getTitle());
                    vars.putIfAbsent("content", notif.getContent());
                }

                html = templateRendererPort.renderHtml(templateName, vars, locale);
                if (channel.getRenderedSubject() != null && !channel.getRenderedSubject().isBlank()) {
                    emailSubject = channel.getRenderedSubject();
                } else {
                    String rendered = templateRendererPort.renderSubject(templateName, vars, locale);
                    emailSubject = (rendered != null && !rendered.isBlank()) ? rendered : notif.getTitle();
                }
            } else {
                // Legacy rows persisted before template context tracking fall back to generic template
                Map<String, Object> vars = new HashMap<>();
                vars.put("subject", notif.getTitle());
                vars.put("content", notif.getContent());
                vars.put("headline", notif.getTitle());
                if (contact != null && contact.getFullName() != null) {
                    vars.put("fullName", contact.getFullName());
                }

                html = templateRendererPort.renderHtml("generic", vars, locale);
                emailSubject = notif.getTitle();
            }

            emailSenderPort.sendHtmlEmail(channel.getRecipient(), emailSubject, html);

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

            log.info("Successfully retried email delivery for channel [{}] (template={}) at attempt [{}]",
                    channel.getId(), templateName != null ? templateName : "generic", attemptNo);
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

    private Map<String, Object> deserializeTemplateVars(String rawJson) {
        if (rawJson == null || rawJson.isBlank()) {
            return new HashMap<>();
        }
        try {
            Map<String, Object> parsed = objectMapper.readValue(rawJson, MAP_TYPE_REF);
            return parsed != null ? new HashMap<>(parsed) : new HashMap<>();
        } catch (Exception e) {
            log.warn("Failed to deserialize template_vars JSON; continuing with empty map: {}", e.getMessage());
            return new HashMap<>();
        }
    }

    private boolean isPermanentBounce(Throwable t) {
        Throwable current = t;
        while (current != null) {
            String message = current.getMessage();
            if (message != null) {
                String msg = message.toLowerCase(Locale.ROOT);
                // Transient SMTP auth, concurrency, throttling, and syntax issues must remain retryable
                if (msg.contains("authentication failed")
                        || msg.contains("535")
                        || msg.contains("555-5.5.2")
                        || msg.contains("555 ")
                        || msg.contains("421")
                        || msg.contains("450")
                        || msg.contains("451")
                        || msg.contains("454")
                        || msg.contains("too many")) {
                    return false;
                }
                if (msg.contains("550")
                        || msg.contains("user unknown")
                        || msg.contains("mailbox not found")
                        || msg.contains("recipient rejected")
                        || msg.contains("permanent failure")
                        || msg.contains("bounced")) {
                    return true;
                }
            }
            current = current.getCause();
        }
        return false;
    }
}
