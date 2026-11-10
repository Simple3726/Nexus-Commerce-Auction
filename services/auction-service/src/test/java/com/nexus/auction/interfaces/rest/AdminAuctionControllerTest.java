package com.nexus.auction.interfaces.rest;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.nexus.auction.application.dto.AuctionResponse;
import com.nexus.auction.application.dto.PageResponse;
import com.nexus.auction.application.port.in.AdminAuctionUseCase;
import com.nexus.auction.domain.model.AuctionStatus;
import com.nexus.auction.domain.model.VisibilityType;
import com.nexus.auction.infrastructure.config.SecurityConfig;
import com.nexus.auction.interfaces.rest.dto.CancelAuctionRequest;
import com.nexus.common.api.GlobalExceptionHandler;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.test.web.servlet.MockMvc;

@WebMvcTest(AdminAuctionController.class)
@Import({SecurityConfig.class, GlobalExceptionHandler.class})
class AdminAuctionControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @MockBean
    private AdminAuctionUseCase adminService;

    @MockBean
    private JwtDecoder jwtDecoder;

    private UUID adminId;
    private UUID auctionId;
    private UUID sellerId;
    private UUID productId;
    private UUID skuId;
    private Instant now;

    @BeforeEach
    void setUp() {
        adminId = UUID.fromString("99999999-9999-4999-8999-999999999999");
        auctionId = UUID.randomUUID();
        sellerId = UUID.randomUUID();
        productId = UUID.randomUUID();
        skuId = UUID.randomUUID();
        now = Instant.parse("2026-11-09T10:00:00Z");
    }

    private AuctionResponse sampleResponse(AuctionStatus status, boolean cancelledByAdmin) {
        return new AuctionResponse(
                auctionId,
                productId,
                skuId,
                sellerId,
                "Rolex Cosmograph Daytona",
                "https://image.url",
                new BigDecimal("10000000"),
                new BigDecimal("500000"),
                VisibilityType.PUBLIC,
                new BigDecimal("10000000"),
                null,
                0,
                now.plusSeconds(3600),
                now.plusSeconds(86400),
                now.plusSeconds(86400),
                0,
                2,
                status,
                cancelledByAdmin ? now : null,
                cancelledByAdmin ? adminId : null,
                cancelledByAdmin ? "Khẩn cấp: Hàng giả" : null,
                cancelledByAdmin,
                null, null, null, null, null,
                "RES-001",
                Set.of(),
                now,
                now
        );
    }

    @Test
    @DisplayName("GET /api/v1/admin/auctions: 403 Forbidden khi người gọi là SELLER")
    void listAdminAuctions_asSeller_returns403() throws Exception {
        mockMvc.perform(get("/api/v1/admin/auctions")
                        .with(jwt().jwt(j -> j.subject(sellerId.toString()).claim("role", "SELLER"))
                                .authorities(new SimpleGrantedAuthority("ROLE_SELLER"))))
                .andExpect(status().isForbidden());
    }

    @Test
    @DisplayName("GET /api/v1/admin/auctions: 200 OK khi người gọi là ADMIN")
    void listAdminAuctions_asAdmin_returns200() throws Exception {
        PageResponse<AuctionResponse> pageResponse = new PageResponse<>(
                List.of(sampleResponse(AuctionStatus.ACTIVE, false)),
                1, 10, 1L, 1, false
        );

        when(adminService.listAdminAuctions(any(), any(), any(), any(), any()))
                .thenReturn(pageResponse);

        mockMvc.perform(get("/api/v1/admin/auctions")
                        .with(jwt().jwt(j -> j.subject(adminId.toString()).claim("role", "ADMIN"))
                                .authorities(new SimpleGrantedAuthority("ROLE_ADMIN"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.items").isArray())
                .andExpect(jsonPath("$.data.items[0].id").value(auctionId.toString()));
    }

    @Test
    @DisplayName("POST /api/v1/admin/auctions/{id}/force-cancel: 200 OK khi Admin cưỡng chế hủy")
    void forceCancel_asAdmin_returns200() throws Exception {
        CancelAuctionRequest request = new CancelAuctionRequest("Khẩn cấp: Hàng giả");

        when(adminService.forceCancelAuction(eq(adminId), eq(auctionId), eq("Khẩn cấp: Hàng giả")))
                .thenReturn(sampleResponse(AuctionStatus.CANCELLED, true));

        mockMvc.perform(post("/api/v1/admin/auctions/" + auctionId + "/force-cancel")
                        .with(jwt().jwt(j -> j.subject(adminId.toString()).claim("role", "ADMIN"))
                                .authorities(new SimpleGrantedAuthority("ROLE_ADMIN")))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.status").value("CANCELLED"))
                .andExpect(jsonPath("$.data.cancelled_by_admin").value(true));
    }

    @Test
    @DisplayName("POST /api/v1/admin/auctions/{id}/cancel: 200 OK alias tương thích Frontend")
    void cancelAlias_asAdmin_returns200() throws Exception {
        CancelAuctionRequest request = new CancelAuctionRequest("Khẩn cấp: Hàng giả");

        when(adminService.forceCancelAuction(eq(adminId), eq(auctionId), eq("Khẩn cấp: Hàng giả")))
                .thenReturn(sampleResponse(AuctionStatus.CANCELLED, true));

        mockMvc.perform(post("/api/v1/admin/auctions/" + auctionId + "/cancel")
                        .with(jwt().jwt(j -> j.subject(adminId.toString()).claim("role", "ADMIN"))
                                .authorities(new SimpleGrantedAuthority("ROLE_ADMIN")))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.status").value("CANCELLED"))
                .andExpect(jsonPath("$.data.cancelled_by_admin").value(true));
    }
}
