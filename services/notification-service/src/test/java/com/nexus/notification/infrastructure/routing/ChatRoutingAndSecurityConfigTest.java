package com.nexus.notification.infrastructure.routing;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.nexus.notification.application.port.WebSocketTicketPort;
import com.nexus.notification.infrastructure.security.SecurityConfig;
import com.nexus.notification.interfaces.rest.WsTicketController;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.context.annotation.ClassPathScanningCandidateComponentProvider;
import org.springframework.context.annotation.Import;
import org.springframework.core.type.filter.AnnotationTypeFilter;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.stereotype.Controller;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.web.bind.annotation.RestController;

/**
 * Verifies Phase A routing & security configuration:
 * 1. SecurityConfig enforces authentication (HTTP 401) for /api/v1/chat/** and /api/v1/notifications/**.
 * 2. Zero Chat controllers are registered prior to Phase D.
 * 3. Nginx location resolver routes /api/v1/chat/** and /api/v1/notifications/** and /ws to NOTIFICATION_SERVICE_URL,
 *    never falling through to USER_SERVICE_URL or COMMERCE_SERVICE_URL.
 * 4. Vite direct proxy map routes /api/v1/chat/** to :8085 before /api fallback.
 */
@WebMvcTest(controllers = WsTicketController.class)
@Import(SecurityConfig.class)
class ChatRoutingAndSecurityConfigTest {

    @Autowired
    private MockMvc mockMvc;

    @MockBean
    private JwtDecoder jwtDecoder;

    @MockBean
    private WebSocketTicketPort webSocketTicketPort;

    @Test
    void securityConfig_requiresAuthenticationForChatAndNotificationEndpoints_andChatControllerRegistered() throws Exception {
        // Confirm Phase D/E controllers + Security Fix 2 sync controller exist (no Phase H participant controller yet)
        ClassPathScanningCandidateComponentProvider scanner = new ClassPathScanningCandidateComponentProvider(false);
        scanner.addIncludeFilter(new AnnotationTypeFilter(RestController.class));
        scanner.addIncludeFilter(new AnnotationTypeFilter(Controller.class));
        assertThat(scanner.findCandidateComponents("com.nexus.notification.chat"))
                .extracting(bd -> bd.getBeanClassName())
                .containsExactlyInAnyOrder(
                        "com.nexus.notification.chat.interfaces.rest.ChatConversationController",
                        "com.nexus.notification.chat.interfaces.rest.ChatMessageController",
                        "com.nexus.notification.chat.interfaces.rest.InternalChatDisputeSyncController"
                );

        // Confirm /api/v1/chat/**, /api/v1/notifications/**, and /api/v1/internal/** require authentication (NOT permitAll)
        mockMvc.perform(get("/api/v1/chat/conversations"))
                .andExpect(status().isUnauthorized());

        mockMvc.perform(post("/api/v1/chat/conversations"))
                .andExpect(status().isUnauthorized());

        mockMvc.perform(get("/api/v1/chat/conversations/00000000-0000-0000-0000-000000000001/messages"))
                .andExpect(status().isUnauthorized());

        mockMvc.perform(post("/api/v1/chat/conversations/00000000-0000-0000-0000-000000000001/messages"))
                .andExpect(status().isUnauthorized());

        mockMvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch(
                        "/api/v1/chat/conversations/00000000-0000-0000-0000-000000000001/read"))
                .andExpect(status().isUnauthorized());

        mockMvc.perform(post("/api/v1/internal/chat/disputes/DSP-1/assignments/sync"))
                .andExpect(status().isUnauthorized());

        mockMvc.perform(post("/api/v1/notifications/ws-ticket"))
                .andExpect(status().isUnauthorized());

        // Confirm /ws HTTP handshake remains permitted (returns 404 in slice test, not 401/403)
        mockMvc.perform(get("/ws/info"))
                .andExpect(status().isNotFound());
    }

    @Test
    void nginxLocationResolution_routesChatNotificationsAndWsAccurately() throws Exception {
        Path repoRoot = locateRepoRoot();
        String nginx = Files.readString(repoRoot.resolve("infra/gateway/nginx.conf.template"));

        List<NginxLocationRule> rules = parseNginxLocations(nginx);
        assertThat(rules).isNotEmpty();

        assertThat(resolveNginxUpstream(rules, "/api/v1/chat/conversations"))
                .isEqualTo("${NOTIFICATION_SERVICE_URL}");
        assertThat(resolveNginxUpstream(rules, "/api/v1/chat/conversations/123e4567/messages"))
                .isEqualTo("${NOTIFICATION_SERVICE_URL}");
        assertThat(resolveNginxUpstream(rules, "/api/v1/notifications/ws-ticket"))
                .isEqualTo("${NOTIFICATION_SERVICE_URL}");
        assertThat(resolveNginxUpstream(rules, "/ws"))
                .isEqualTo("${NOTIFICATION_SERVICE_URL}");
        assertThat(resolveNginxUpstream(rules, "/ws/info"))
                .isEqualTo("${NOTIFICATION_SERVICE_URL}");
        assertThat(resolveNginxUpstream(rules, "/api/v1/users/me"))
                .isEqualTo("${USER_SERVICE_URL}");
        assertThat(resolveNginxUpstream(rules, "/api/v1/orders"))
                .isEqualTo("${COMMERCE_SERVICE_URL}");
        assertThat(resolveNginxUpstream(rules, "/api/v1/products/123/reviews"))
                .isEqualTo("${COMMERCE_SERVICE_URL}");
        assertThat(resolveNginxUpstream(rules, "/api/v1/internal"))
                .isEqualTo("BLOCKED_403");
        assertThat(resolveNginxUpstream(rules, "/api/v1/internal/"))
                .isEqualTo("BLOCKED_403");
        assertThat(resolveNginxUpstream(rules, "/api/v1/internal/commerce/disputes/DSP-8821"))
                .isEqualTo("BLOCKED_403");
        assertThat(resolveNginxUpstream(rules, "/api/v1/INTERNAL/wallets/escrow"))
                .isEqualTo("BLOCKED_403");
        assertThat(resolveNginxUpstream(rules, "/api/v1/internal-public-check"))
                .isEqualTo("${USER_SERVICE_URL}");
    }

    @Test
    void viteDirectProxyResolution_routesChatToNotificationServiceBeforeApiFallback() throws Exception {
        Path repoRoot = locateRepoRoot();
        String vite = Files.readString(repoRoot.resolve("frontend/vite.config.js"));

        Map<String, ProxyRule> directProxyRules = parseViteDirectProxyRules(vite);
        assertThat(directProxyRules).containsKeys("/api/v1/chat", "/api/v1/notifications", "/ws", "/api");

        ProxyRule chatRule = resolveViteDirectProxy(directProxyRules, "/api/v1/chat/conversations");
        assertThat(chatRule.targetExpr()).contains("VITE_NOTIFICATION_SERVICE_URL").contains("localhost:8085");

        ProxyRule notifRule = resolveViteDirectProxy(directProxyRules, "/api/v1/notifications/ws-ticket");
        assertThat(notifRule.targetExpr()).contains("VITE_NOTIFICATION_SERVICE_URL").contains("localhost:8085");

        ProxyRule wsRule = resolveViteDirectProxy(directProxyRules, "/ws");
        assertThat(wsRule.targetExpr()).contains("localhost:8085");
        assertThat(wsRule.ws()).isTrue();

        ProxyRule userRule = resolveViteDirectProxy(directProxyRules, "/api/v1/users/me");
        assertThat(userRule.targetExpr()).contains("VITE_USER_SERVICE_URL").contains("localhost:8081");
    }

    private record NginxLocationRule(String modifier, String pattern, String upstreamOrAction) {}

    private record ProxyRule(String targetExpr, boolean ws) {}

    private List<NginxLocationRule> parseNginxLocations(String nginxConfig) {
        List<NginxLocationRule> rules = new ArrayList<>();
        Pattern headerPattern = Pattern.compile("location\\s+(?:(=|\\^~|~\\*|~)\\s+)?(\\S+)\\s*\\{");
        Matcher matcher = headerPattern.matcher(nginxConfig);
        Pattern proxyPattern = Pattern.compile("proxy_pass\\s+([^;]+);");
        while (matcher.find()) {
            String modifier = matcher.group(1) != null ? matcher.group(1) : "";
            String pattern = matcher.group(2);
            int bodyStart = matcher.end();
            int depth = 1;
            int idx = bodyStart;
            while (idx < nginxConfig.length() && depth > 0) {
                char ch = nginxConfig.charAt(idx);
                if (ch == '{') {
                    depth++;
                } else if (ch == '}') {
                    depth--;
                }
                idx++;
            }
            String body = nginxConfig.substring(bodyStart, idx - 1);
            Matcher pm = proxyPattern.matcher(body);
            String action = pm.find() ? pm.group(1).trim() : (body.contains("return 403") ? "BLOCKED_403" : "OTHER");
            rules.add(new NginxLocationRule(modifier, pattern, action));
        }
        return rules;
    }

    /**
     * Simulates Nginx location resolution precedence:
     * 1. Exact (=) match
     * 2. Longest prefix match; if winner has ^~ modifier, stop immediately
     * 3. First matching regex (~ / ~*) in file order
     * 4. Otherwise longest prefix match
     */
    private String resolveNginxUpstream(List<NginxLocationRule> rules, String uri) {
        NginxLocationRule longestPrefix = null;
        for (NginxLocationRule rule : rules) {
            if ("=".equals(rule.modifier()) && uri.equals(rule.pattern())) {
                return rule.upstreamOrAction();
            }
            if (("".equals(rule.modifier()) || "^~".equals(rule.modifier()))
                    && !rule.pattern().startsWith("@")) {
                if (uri.startsWith(rule.pattern())
                        && (longestPrefix == null || rule.pattern().length() > longestPrefix.pattern().length())) {
                    longestPrefix = rule;
                }
            }
        }
        if (longestPrefix != null && "^~".equals(longestPrefix.modifier())) {
            return longestPrefix.upstreamOrAction();
        }
        for (NginxLocationRule rule : rules) {
            if ("~".equals(rule.modifier()) && Pattern.compile(rule.pattern()).matcher(uri).find()) {
                return rule.upstreamOrAction();
            }
            if ("~*".equals(rule.modifier())
                    && Pattern.compile(rule.pattern(), Pattern.CASE_INSENSITIVE).matcher(uri).find()) {
                return rule.upstreamOrAction();
            }
        }
        return longestPrefix != null ? longestPrefix.upstreamOrAction() : null;
    }

    private Map<String, ProxyRule> parseViteDirectProxyRules(String viteConfig) {
        int directStart = viteConfig.indexOf("'^/api/v1/products/[^/]+/reviews'");
        assertThat(directStart).isGreaterThan(0);
        String directSection = viteConfig.substring(directStart);
        int endBlock = directSection.indexOf("test:");
        if (endBlock > 0) {
            directSection = directSection.substring(0, endBlock);
        }

        Map<String, ProxyRule> rules = new LinkedHashMap<>();
        Pattern entryPattern = Pattern.compile("'([^']+)'\\s*:\\s*\\{([^}]*)\\}", Pattern.DOTALL);
        Matcher matcher = entryPattern.matcher(directSection);
        Pattern targetPattern = Pattern.compile("target\\s*:\\s*([^,\\n]+)");
        while (matcher.find()) {
            String key = matcher.group(1);
            String body = matcher.group(2);
            Matcher tm = targetPattern.matcher(body);
            String targetExpr = tm.find() ? tm.group(1).trim() : "";
            boolean ws = body.contains("ws: true");
            rules.put(key, new ProxyRule(targetExpr, ws));
        }
        return rules;
    }

    /**
     * Simulates Vite http-proxy matching order (first key matching path prefix or ^regex wins).
     */
    private ProxyRule resolveViteDirectProxy(Map<String, ProxyRule> rules, String uri) {
        for (Map.Entry<String, ProxyRule> entry : rules.entrySet()) {
            String key = entry.getKey();
            if (key.startsWith("^")) {
                if (Pattern.compile(key).matcher(uri).find()) {
                    return entry.getValue();
                }
            } else if (uri.startsWith(key)) {
                return entry.getValue();
            }
        }
        return null;
    }

    private Path locateRepoRoot() {
        Path current = Path.of("").toAbsolutePath();
        while (current != null) {
            if (Files.exists(current.resolve("infra/gateway/nginx.conf.template"))) {
                return current;
            }
            current = current.getParent();
        }
        throw new IllegalStateException("Could not locate repository root from " + Path.of("").toAbsolutePath());
    }
}
