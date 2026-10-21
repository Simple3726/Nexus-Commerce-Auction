package com.nexus.notification.application.port;

public interface EmailSenderPort {
    void sendHtmlEmail(String to, String subject, String htmlBody);
}
