package com.nexus.notification.infrastructure.mail;

import com.nexus.notification.application.port.TemplateRendererPort;
import com.nexus.notification.domain.repository.NotificationTemplateRepository;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import org.thymeleaf.TemplateEngine;
import org.thymeleaf.context.Context;

@Component
public class ThymeleafTemplateRenderer implements TemplateRendererPort {

    private static final Logger log = LoggerFactory.getLogger(ThymeleafTemplateRenderer.class);

    private final TemplateEngine templateEngine;
    private final NotificationTemplateRepository templateRepository;
    private final String frontendBaseUrl;

    private static final Map<String, String> DEFAULT_SUBJECTS = Map.ofEntries(
            Map.entry("outbid", "[Nexus] You have been outbid!"),
            Map.entry("welcome", "[Nexus] Welcome to Nexus Auction & E-Commerce!"),
            Map.entry("registration-otp", "[Nexus] Your Account Registration OTP Code"),
            Map.entry("withdraw-otp", "[Nexus] Mã xác thực OTP rút tiền Ví NEXUS"),
            Map.entry("order-paid", "[Nexus] Order Payment Confirmation"),
            Map.entry("order-cancelled", "[Nexus] Thông báo hủy đơn hàng"),
            Map.entry("order-refund", "[Nexus] Thông báo hoàn tiền đơn hàng"),
            Map.entry("password-reset", "[Nexus] Your Password Reset OTP Code"),
            Map.entry("password-changed", "[Nexus] Security Alert: Your password has been changed"),
            Map.entry("auction-won", "[Nexus] Congratulations, You Won the Auction!"),
            Map.entry("category-mapping-reviewed", "[Nexus Partner Console] Kết quả duyệt liên kết danh mục cửa hàng"),
            Map.entry("generic", "[Nexus] Thông báo từ hệ thống Nexus")
    );

    public ThymeleafTemplateRenderer(TemplateEngine templateEngine, NotificationTemplateRepository templateRepository) {
        this(templateEngine, templateRepository, "http://localhost:5173");
    }

    @Autowired
    public ThymeleafTemplateRenderer(
            TemplateEngine templateEngine,
            NotificationTemplateRepository templateRepository,
            @Value("${notification.frontend-base-url:http://localhost:5173}") String frontendBaseUrl
    ) {
        this.templateEngine = templateEngine;
        this.templateRepository = templateRepository;
        this.frontendBaseUrl = normalizeBaseUrl(frontendBaseUrl);
    }

    private static String normalizeBaseUrl(String raw) {
        if (raw == null || raw.isBlank()) {
            return "http://localhost:5173";
        }
        return raw.trim().replaceAll("/+$", "");
    }

    @Override
    public String renderHtml(String templateName, Map<String, Object> variables, Locale locale) {
        Locale targetLocale = locale != null ? locale : Locale.forLanguageTag("vi");
        Map<String, Object> effectiveVars = variables != null ? new HashMap<>(variables) : new HashMap<>();
        effectiveVars.putIfAbsent("frontendBaseUrl", frontendBaseUrl);

        Context context = new Context(targetLocale);
        context.setVariables(effectiveVars);

        try {
            // Render the inner body fragment
            String innerContent = templateEngine.process("email/" + templateName, context);

            // Render into the main email layout
            Context layoutContext = new Context(targetLocale);
            layoutContext.setVariables(effectiveVars);
            layoutContext.setVariable("content", innerContent);
            layoutContext.setVariable("subject", renderSubject(templateName, effectiveVars, targetLocale));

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
        if ("generic".equalsIgnoreCase(templateName)
                && variables != null
                && variables.get("subject") instanceof String explicitSubject
                && !explicitSubject.isBlank()) {
            return explicitSubject;
        }
        Locale targetLocale = locale != null ? locale : Locale.forLanguageTag("vi");
        String normalizedType = templateName.toUpperCase().replace("-", "_");

        return templateRepository.findSubject(normalizedType, "EMAIL", targetLocale.getLanguage())
                .orElseGet(() -> DEFAULT_SUBJECTS.getOrDefault(templateName.toLowerCase(), "[Nexus Notification]"));
    }
}
