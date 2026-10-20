package com.nexus.notification.infrastructure.mail;

import com.nexus.notification.domain.repository.NotificationTemplateRepository;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.thymeleaf.spring6.SpringTemplateEngine;
import org.thymeleaf.templatemode.TemplateMode;
import org.thymeleaf.templateresolver.ClassLoaderTemplateResolver;

import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class ThymeleafTemplateRendererTest {

    @Mock
    private NotificationTemplateRepository templateRepository;

    private ThymeleafTemplateRenderer renderer;

    @BeforeEach
    void setUp() {
        SpringTemplateEngine engine = new SpringTemplateEngine();
        ClassLoaderTemplateResolver resolver = new ClassLoaderTemplateResolver();
        resolver.setPrefix("templates/");
        resolver.setSuffix(".html");
        resolver.setTemplateMode(TemplateMode.HTML);
        resolver.setCharacterEncoding("UTF-8");
        engine.setTemplateResolver(resolver);

        renderer = new ThymeleafTemplateRenderer(engine, templateRepository);
    }

    @Test
    void renderHtml_outbidTemplate_shouldRenderFullLayout() {
        Map<String, Object> vars = Map.of(
                "fullName", "Nguyen Van A",
                "auctionTitle", "Rolex Submariner Date",
                "newAmount", 15000000,
                "auctionId", "123e4567-e89b-12d3-a456-426614174000"
        );

        String html = renderer.renderHtml("outbid", vars, Locale.forLanguageTag("vi"));

        assertNotNull(html);
        assertTrue(html.contains("NEXUS"));
        assertTrue(html.contains("Nguyen Van A"));
        assertTrue(html.contains("Rolex Submariner Date"));
        assertTrue(html.contains("15.000.000"));
    }

    @Test
    void renderHtml_welcomeTemplate_shouldRenderWelcomeMessage() {
        Map<String, Object> vars = Map.of(
                "fullName", "Tran Thi B"
        );

        String html = renderer.renderHtml("welcome", vars, Locale.forLanguageTag("vi"));

        assertNotNull(html);
        assertTrue(html.contains("Tran Thi B"));
        assertTrue(html.contains("Khám Phá Nexus Ngay"));
    }

    @Test
    void renderSubject_whenDefault_shouldReturnDefaultSubject() {
        when(templateRepository.findSubject("OUTBID", "EMAIL", "vi")).thenReturn(Optional.empty());

        String subject = renderer.renderSubject("outbid", Map.of(), Locale.forLanguageTag("vi"));
        assertTrue(subject.contains("Bạn đã bị trả giá cao hơn"));
    }
}
