package com.nexus.notification.infrastructure.mail;

import com.nexus.notification.application.port.EmailSenderPort;
import jakarta.mail.MessagingException;
import jakarta.mail.internet.MimeMessage;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.mail.MailException;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mail.javamail.MimeMessageHelper;
import org.springframework.stereotype.Component;

@Component
public class JavaMailSenderAdapter implements EmailSenderPort {

    private static final Logger log = LoggerFactory.getLogger(JavaMailSenderAdapter.class);

    private final JavaMailSender mailSender;
    private final String fromAddress;

    public JavaMailSenderAdapter(
            JavaMailSender mailSender,
            @Value("${notification.mail.from:NEXUS Platform <no-reply@nexus.vn>}") String fromAddress
    ) {
        this.mailSender = mailSender;
        this.fromAddress = fromAddress;
    }

    @Override
    public void sendHtmlEmail(String to, String subject, String htmlBody) {
        log.info("Sending HTML email to [{}] with subject [{}]", to, subject);

        try {
            MimeMessage message = mailSender.createMimeMessage();
            MimeMessageHelper helper = new MimeMessageHelper(message, true, "UTF-8");

            helper.setFrom(fromAddress);
            helper.setTo(to);
            helper.setSubject(subject);
            helper.setText(htmlBody, true); // true = HTML

            mailSender.send(message);
            log.info("Successfully delivered email to [{}]", to);
        } catch (MessagingException | MailException e) {
            log.error("Failed to send email to [{}]: {}", to, e.getMessage());
            throw new RuntimeException("Email delivery failed: " + e.getMessage(), e);
        }
    }
}
