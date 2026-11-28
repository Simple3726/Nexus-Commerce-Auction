package com.nexus.commerce.interfaces.rest;

import com.nexus.commerce.application.dto.response.AdminOrderAnalyticsResponse;
import com.nexus.commerce.application.dto.response.AnalyticsTimeframe;
import com.nexus.commerce.application.dto.response.SellerOrderAnalyticsResponse;
import com.nexus.commerce.application.service.OrderAnalyticsApplicationService;
import com.nexus.commerce.application.service.OrderApplicationService;
import com.nexus.commerce.infrastructure.security.SecurityConfig;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.test.web.servlet.MockMvc;

import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;

import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(controllers = {SellerOrderController.class, AdminOrderController.class})
@Import(SecurityConfig.class)
class OrderAnalyticsControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @MockBean
    private OrderApplicationService orderApplicationService;

    @MockBean
    private OrderAnalyticsApplicationService orderAnalyticsApplicationService;

    @MockBean
    private JwtDecoder jwtDecoder;

    @Test
    void sellerAnalytics_validTimeframe_returns200() throws Exception {
        UUID sellerId = UUID.randomUUID();
        when(orderAnalyticsApplicationService.getSellerAnalytics(eq(sellerId), eq(AnalyticsTimeframe.SEVEN_DAYS)))
                .thenReturn(new SellerOrderAnalyticsResponse(
                        "7D", "7d", BigDecimal.valueOf(100000), BigDecimal.valueOf(100000),
                        BigDecimal.ZERO, BigDecimal.ZERO, 100.0, 1, 1, 0, 100.0,
                        BigDecimal.valueOf(100000), List.of()
                ));

        mockMvc.perform(get("/api/v1/seller/orders/analytics")
                        .param("timeframe", "7D")
                        .header("X-User-Id", sellerId.toString()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.timeframe").value("7D"))
                .andExpect(jsonPath("$.data.totalRevenue").value(100000));
    }

    @Test
    void sellerAnalytics_invalidTimeframe_returns400() throws Exception {
        UUID sellerId = UUID.randomUUID();
        mockMvc.perform(get("/api/v1/seller/orders/analytics")
                        .param("timeframe", "INVALID")
                        .header("X-User-Id", sellerId.toString()))
                .andExpect(status().isBadRequest());
    }

    @Test
    void adminAnalytics_withoutAdminRole_returnsForbiddenOrUnauthorized() throws Exception {
        mockMvc.perform(get("/api/v1/admin/orders/analytics"))
                .andExpect(status().isUnauthorized());

        mockMvc.perform(get("/api/v1/admin/orders/analytics")
                        .with(jwt()
                                .jwt(j -> j.claim("role", "SELLER"))
                                .authorities(new SimpleGrantedAuthority("ROLE_SELLER"))))
                .andExpect(status().isForbidden());
    }

    @Test
    void adminAnalytics_withAdminRole_returns200() throws Exception {
        when(orderAnalyticsApplicationService.getAdminAnalytics())
                .thenReturn(new AdminOrderAnalyticsResponse(
                        BigDecimal.valueOf(500000), BigDecimal.valueOf(500000), BigDecimal.ZERO,
                        BigDecimal.valueOf(200000), 1L, 2L, 1L, 50.0, BigDecimal.valueOf(250000),
                        List.of(), List.of(), List.of()
                ));

        mockMvc.perform(get("/api/v1/admin/orders/analytics")
                        .with(jwt()
                                .jwt(j -> j.claim("role", "ADMIN"))
                                .authorities(new SimpleGrantedAuthority("ROLE_ADMIN"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.totalGmv").value(500000))
                .andExpect(jsonPath("$.data.escrowLocked").value(200000))
                .andExpect(jsonPath("$.data.escrowLockedCount").value(1))
                .andExpect(jsonPath("$.data.totalOrders").value(2));
    }
}
