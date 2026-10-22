package com.nexus.notification.application.port;

import java.util.Locale;
import java.util.Map;

public interface TemplateRendererPort {
    String renderHtml(String templateName, Map<String, Object> variables, Locale locale);
    String renderSubject(String templateName, Map<String, Object> variables, Locale locale);
}
