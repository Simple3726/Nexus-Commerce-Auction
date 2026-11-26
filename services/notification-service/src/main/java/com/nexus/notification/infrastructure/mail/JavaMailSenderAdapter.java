package com.nexus.notification.infrastructure.mail;

import com.nexus.notification.application.port.EmailSenderPort;
import jakarta.mail.MessagingException;
import jakarta.mail.internet.AddressException;
import jakarta.mail.internet.InternetAddress;
import jakarta.mail.internet.MimeMessage;
import java.io.UnsupportedEncodingException;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.Semaphore;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.mail.MailException;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mail.javamail.JavaMailSenderImpl;
import org.springframework.mail.javamail.MimeMessageHelper;
import org.springframework.stereotype.Component;

@Component
public class JavaMailSenderAdapter implements EmailSenderPort {

    private static final Logger log = LoggerFactory.getLogger(JavaMailSenderAdapter.class);
    private static final Pattern DISPLAY_NAME_ADDRESS_PATTERN = Pattern.compile("^\\s*(.*?)\\s*<([^<>\\s]+)>\\s*$");
    private static final Pattern GOOGLE_APP_PASSWORD_SPACED_PATTERN =
            Pattern.compile("^[a-zA-Z0-9]{4}(?:\\s+[a-zA-Z0-9]{4}){3}$");

    private final JavaMailSender mailSender;
    private final String fromAddress;
    private final Semaphore sendSemaphore;
    private final long minSendIntervalMs;
    private final Object pacingLock = new Object();
    private long lastSendCompletedAtMs = 0L;

    public JavaMailSenderAdapter(JavaMailSender mailSender, String fromAddress) {
        this(mailSender, fromAddress, 1, 0L);
    }

    @Autowired
    public JavaMailSenderAdapter(
            JavaMailSender mailSender,
            @Value("${notification.mail.from:NEXUS Platform <no-reply@nexus.vn>}") String fromAddress,
            @Value("${notification.mail.max-concurrent-sends:1}") int maxConcurrentSends,
            @Value("${notification.mail.min-send-interval-ms:250}") long minSendIntervalMs
    ) {
        this.mailSender = mailSender;
        this.fromAddress = fromAddress;
        this.sendSemaphore = new Semaphore(Math.max(1, maxConcurrentSends), true);
        this.minSendIntervalMs = Math.max(0L, minSendIntervalMs);
        normalizeMailSenderCredentials(mailSender);
    }

    @Override
    public void sendHtmlEmail(String to, String subject, String htmlBody) {
        String sanitizedTo = sanitizeSingleLine(to);
        String sanitizedSubject = sanitizeSingleLine(subject);

        if (sanitizedTo.isEmpty()) {
            throw new IllegalArgumentException("Recipient email address must not be blank");
        }

        log.info("Sending HTML email to [{}] with subject [{}]", sanitizedTo, sanitizedSubject);

        boolean acquired = false;
        try {
            sendSemaphore.acquire();
            acquired = true;
            awaitSendPacing();

            MimeMessage message = mailSender.createMimeMessage();
            MimeMessageHelper helper = new MimeMessageHelper(message, true, StandardCharsets.UTF_8.name());

            helper.setFrom(parseFromAddress(fromAddress));
            helper.setTo(parseRecipientAddress(sanitizedTo));
            helper.setSubject(sanitizedSubject);
            helper.setText(htmlBody != null ? htmlBody : "", true);

            mailSender.send(message);
            recordSendCompleted();
            log.info("Successfully delivered email to [{}]", sanitizedTo);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            log.error("Interrupted while waiting for SMTP send slot for [{}]", sanitizedTo);
            throw new RuntimeException("Email delivery interrupted: " + e.getMessage(), e);
        } catch (MessagingException | MailException | UnsupportedEncodingException e) {
            recordSendCompleted();
            log.error("Failed to send email to [{}]: {}", sanitizedTo, e.getMessage());
            throw new RuntimeException("Email delivery failed: " + e.getMessage(), e);
        } finally {
            if (acquired) {
                sendSemaphore.release();
            }
        }
    }

    private void awaitSendPacing() throws InterruptedException {
        if (minSendIntervalMs <= 0L) {
            return;
        }
        long waitMs;
        synchronized (pacingLock) {
            long elapsed = System.currentTimeMillis() - lastSendCompletedAtMs;
            waitMs = lastSendCompletedAtMs > 0L && elapsed < minSendIntervalMs
                    ? minSendIntervalMs - elapsed
                    : 0L;
        }
        if (waitMs > 0L) {
            Thread.sleep(waitMs);
        }
    }

    private void recordSendCompleted() {
        synchronized (pacingLock) {
            lastSendCompletedAtMs = System.currentTimeMillis();
        }
    }

    static InternetAddress parseFromAddress(String rawFrom) throws AddressException, UnsupportedEncodingException {
        String cleaned = sanitizeSingleLine(rawFrom);
        if (cleaned.isEmpty()) {
            return new InternetAddress("no-reply@nexus.vn", "NEXUS Platform", StandardCharsets.UTF_8.name());
        }
        Matcher matcher = DISPLAY_NAME_ADDRESS_PATTERN.matcher(cleaned);
        if (matcher.matches()) {
            String personal = matcher.group(1).replaceAll("^\"|\"$", "").trim();
            String email = matcher.group(2).trim();
            InternetAddress addr = personal.isEmpty()
                    ? new InternetAddress(email, true)
                    : new InternetAddress(email, personal, StandardCharsets.UTF_8.name());
            addr.validate();
            return addr;
        }
        InternetAddress addr = new InternetAddress(cleaned, true);
        addr.validate();
        return addr;
    }

    static InternetAddress parseRecipientAddress(String sanitizedTo) throws AddressException {
        InternetAddress addr = new InternetAddress(sanitizedTo, true);
        addr.validate();
        return addr;
    }

    static String sanitizeSingleLine(String raw) {
        if (raw == null) {
            return "";
        }
        return raw.replaceAll("[\\r\\n]+", " ").trim();
    }

    private static void normalizeMailSenderCredentials(JavaMailSender sender) {
        if (!(sender instanceof JavaMailSenderImpl impl)) {
            return;
        }
        String username = impl.getUsername();
        if (username != null) {
            String trimmedUser = username.trim();
            if (!trimmedUser.equals(username)) {
                impl.setUsername(trimmedUser);
            }
        }
        String password = impl.getPassword();
        if (password != null) {
            String trimmedPass = password.trim();
            if (GOOGLE_APP_PASSWORD_SPACED_PATTERN.matcher(trimmedPass).matches()) {
                impl.setPassword(trimmedPass.replaceAll("\\s+", ""));
            } else if (!trimmedPass.equals(password)) {
                impl.setPassword(trimmedPass);
            }
        }
    }
}
