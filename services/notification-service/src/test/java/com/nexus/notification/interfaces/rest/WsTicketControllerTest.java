package com.nexus.notification.interfaces.rest;

import com.nexus.notification.application.dto.WsTicketResponse;
import com.nexus.notification.application.port.WebSocketTicketPort;
import com.nexus.notification.infrastructure.security.SecurityConfig;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.context.annotation.Import;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.test.web.servlet.MockMvc;

import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(WsTicketController.class)
@Import(SecurityConfig.class)
class WsTicketControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @MockBean
    private WebSocketTicketPort ticketPort;

    @MockBean
    private JwtDecoder jwtDecoder;

    @Test
    void issueTicket_withoutJwt_shouldReturn401() throws Exception {
        mockMvc.perform(post("/api/v1/notifications/ws-ticket"))
                .andExpect(status().isUnauthorized());

        verifyNoInteractions(ticketPort);
    }

    @Test
    void issueTicket_withAuthenticatedJwt_shouldPreserveServerVerifiedUserIdAndRole() throws Exception {
        UUID adminId = UUID.randomUUID();
        when(ticketPort.generateTicket(adminId, "ADMIN"))
                .thenReturn(WsTicketResponse.builder()
                        .ticket("ws-ticket-abc123")
                        .expiresInSeconds(60)
                        .build());

        mockMvc.perform(post("/api/v1/notifications/ws-ticket")
                        .with(jwt().jwt(builder -> builder
                                .subject(adminId.toString())
                                .claim("role", "ADMIN"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.ticket").value("ws-ticket-abc123"))
                .andExpect(jsonPath("$.expiresInSeconds").value(60));

        verify(ticketPort).generateTicket(adminId, "ADMIN");
    }
}
