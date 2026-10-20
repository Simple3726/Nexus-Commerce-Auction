package com.nexus.notification.infrastructure.mail;

import com.nexus.notification.application.port.TemplateRendererPort;
import com.nexus.notification.domain.repository.NotificationTemplateRepository;
import java.util.Locale;
import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;
import org.thymeleaf.TemplateEngine;
import org.thymeleaf.context.Context;

@Component
public class ThymeleafTemplateRenderer implements TemplateRendererPort {

    private static final Logger log = LoggerFactory.getLogger(ThymeleafTemplateRenderer.class);

    private final TemplateEngine templateEngine;
    private final NotificationTemplateRepository templateRepository;

    private static final Map<String, String> DEFAULT_SUBJECTS = Map.of(
            "outbid", "[Nexus] Bạn đã bị trả giá cao hơn!",
            "welcome", "[Nexus] Chào mừng bạn gia nhập sàn đấu giá Nexus!",
            "order-paid", "[Nexus] Xác nhận thanh toán thành công đơn hàng",
            "password-reset", "[Nexus] Mã OTP xác thực đặt lại mật khẩu",
            "auction-won", "[Nexus] Chúc mừng bạn đã thắng phiên đấu giá!"
    );

    public ThymeleafTemplateRenderer(TemplateEngine templateEngine, NotificationTemplateRepository templateRepository) {
        this.templateEngine = templateEngine;
        this.templateRepository = templateRepository;
    }

    @Override
    public String renderHtml(String templateName, Map<String, Object> variables, Locale locale) {
        Locale targetLocale = locale != null ? locale : Locale.forLanguageTag("vi");
        Context context = new Context(targetLocale);
        if (variables != null) {
            context.setVariables(variables);
        }

        try {
            // Render the inner body fragment
            String innerContent = templateEngine.process("email/" + templateName, context);

            // Render into the main email layout
            Context layoutContext = new Context(targetLocale);
            layoutContext.setVariables(variables);
            layoutContext.setVariable("content", innerContent);
            layoutContext.setVariable("subject", renderSubject(templateName, variables, targetLocale));

            return templateEngine.process("email/layout", layoutContext);
        } catch (Exception e) {
            log.warn("Thymeleaf template 'email/{}' failed: {}. Falling back to DB template", templateName, e.getMessage());
            // Fallback to database stored template if file not found
            return templateRepository.findBodyFormat(templateName.toUpperCase().replace("-", "_"), "EMAIL", targetLocale.getLanguage())
                    .orElse("<p>Notification from Nexus</p>");
        }
    }

    @Override
    public String renderSubject(String templateName, Map<String, Object> variables, Locale locale) {
        Locale targetLocale = locale != null ? locale : Locale.forLanguageTag("vi");
        String normalizedType = templateName.toUpperCase().replace("-", "_");

        return templateRepository.findSubject(normalizedType, "EMAIL", targetLocale.getLanguage())
                .orElseGet(() -> DEFAULT_SUBJECTS.getOrDefault(templateName.toLowerCase(), "[Nexus Notification]"));
    }
}
