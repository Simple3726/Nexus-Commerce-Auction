package com.nexus.notification.infrastructure.mail;

import jakarta.mail.Session;
import jakarta.mail.internet.MimeMessage;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.mail.MailSendException;
import org.springframework.mail.javamail.JavaMailSender;

import static org.junit.jupiter.api.Assertions.assertDoesNotThrow;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class JavaMailSenderAdapterTest {

    @Mock
    private JavaMailSender mailSender;

    private JavaMailSenderAdapter adapter;

    @BeforeEach
    void setUp() {
        adapter = new JavaMailSenderAdapter(mailSender, "NEXUS <no-reply@nexus.vn>");
    }

    @Test
    void sendHtmlEmail_success() {
        MimeMessage mimeMessage = new MimeMessage((Session) null);
        when(mailSender.createMimeMessage()).thenReturn(mimeMessage);

        assertDoesNotThrow(() -> adapter.sendHtmlEmail("test@nexus.vn", "Test Subject", "<p>Hello</p>"));
        verify(mailSender).send(any(MimeMessage.class));
    }

    @Test
    void sendHtmlEmail_failure_throwsRuntimeException() {
        MimeMessage mimeMessage = new MimeMessage((Session) null);
        when(mailSender.createMimeMessage()).thenReturn(mimeMessage);
        doThrow(new MailSendException("SMTP connection refused")).when(mailSender).send(any(MimeMessage.class));

        assertThrows(RuntimeException.class, () ->
                adapter.sendHtmlEmail("test@nexus.vn", "Test Subject", "<p>Hello</p>")
        );
    }

    @Test
    void sendHtmlEmail_concurrentCalls_shouldSerializeSmtpSendsWithSemaphoreLimit() throws Exception {
        JavaMailSenderAdapter throttled = new JavaMailSenderAdapter(mailSender, "NEXUS Platform <no-reply@nexus.vn>", 1, 10L);
        java.util.concurrent.atomic.AtomicInteger inFlight = new java.util.concurrent.atomic.AtomicInteger(0);
        java.util.concurrent.atomic.AtomicInteger maxObserved = new java.util.concurrent.atomic.AtomicInteger(0);

        when(mailSender.createMimeMessage()).thenAnswer(inv -> new MimeMessage((Session) null));
        org.mockito.Mockito.doAnswer(inv -> {
            int current = inFlight.incrementAndGet();
            maxObserved.accumulateAndGet(current, Math::max);
            Thread.sleep(35L);
            inFlight.decrementAndGet();
            return null;
        }).when(mailSender).send(any(MimeMessage.class));

        java.util.concurrent.ExecutorService pool = java.util.concurrent.Executors.newFixedThreadPool(4);
        try {
            java.util.List<java.util.concurrent.Future<?>> futures = new java.util.ArrayList<>();
            for (int i = 0; i < 4; i++) {
                final int idx = i;
                futures.add(pool.submit(() ->
                        throttled.sendHtmlEmail("user" + idx + "@nexus.vn", "Subject " + idx, "<p>Body</p>")
                ));
            }
            for (java.util.concurrent.Future<?> f : futures) {
                f.get();
            }
        } finally {
            pool.shutdownNow();
        }

        org.junit.jupiter.api.Assertions.assertEquals(1, maxObserved.get());
        verify(mailSender, org.mockito.Mockito.times(4)).send(any(MimeMessage.class));
    }

    @Test
    void sendHtmlEmail_shouldSanitizeNewlinesAndNormalizeSpacedGoogleAppPassword() throws Exception {
        org.springframework.mail.javamail.JavaMailSenderImpl impl = new org.springframework.mail.javamail.JavaMailSenderImpl();
        impl.setUsername("  sender@gmail.com  ");
        impl.setPassword("abcd efgh ijkl mnop");

        new JavaMailSenderAdapter(impl, "NEXUS Platform <sender@gmail.com>", 1, 0L);

        org.junit.jupiter.api.Assertions.assertEquals("sender@gmail.com", impl.getUsername());
        org.junit.jupiter.api.Assertions.assertEquals("abcdefghijklmnop", impl.getPassword());

        MimeMessage mimeMessage = new MimeMessage((Session) null);
        when(mailSender.createMimeMessage()).thenReturn(mimeMessage);

        adapter.sendHtmlEmail("  buyer@nexus.vn\r\n", "Line1\r\nLine2", "<p>Clean</p>");

        org.junit.jupiter.api.Assertions.assertEquals("Line1 Line2", mimeMessage.getSubject());
        org.junit.jupiter.api.Assertions.assertEquals(
                "buyer@nexus.vn",
                ((jakarta.mail.internet.InternetAddress) mimeMessage.getAllRecipients()[0]).getAddress()
        );
    }
}
