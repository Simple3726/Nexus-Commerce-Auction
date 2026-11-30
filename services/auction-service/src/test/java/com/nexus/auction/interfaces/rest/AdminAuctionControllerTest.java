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
import com.nexus.auction.application.dto.AdminAuctionSummaryDto;
import com.nexus.auction.application.dto.AuctionResponse;
import com.nexus.auction.application.dto.PageResponse;
import com.nexus.auction.application.port.in.AdminAuctionUseCase;
import com.nexus.auction.application.service.AdminAuctionDossierService;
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

@WebMvcTest({AdminAuctionController.class, AdminAuctionDossierController.class})
@Import({SecurityConfig.class, GlobalExceptionHandler.class})
class AdminAuctionControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @MockBean
    private AdminAuctionUseCase adminService;
    @MockBean
    private AdminAuctionDossierService dossierService;

    @MockBean
    private JwtDecoder jwtDecoder;

    private UUID adminId;
    private UUID auctionId;
    private UUID sellerId;
    private UUID productId;
    private UUID skuId;
    private Instant now;

    @Test
    void dossierRequiresAdminAndReturnsTheRequestedAuction() throws Exception {
        String endpoint = "/api/v1/admin/auctions/" + auctionId;
        mockMvc.perform(get(endpoint).with(jwt().authorities(new SimpleGrantedAuthority("ROLE_BUYER"))))
                .andExpect(status().isForbidden());

        when(dossierService.get(auctionId)).thenReturn(new AdminAuctionDossierService.Dossier(
                sampleResponse(AuctionStatus.CANCELLED, true), null));
        mockMvc.perform(get(endpoint).with(jwt().authorities(new SimpleGrantedAuthority("ROLE_ADMIN"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.auction.id").value(auctionId.toString()))
                .andExpect(jsonPath("$.data.auction.cancelled_by_admin").value(true));
    }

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

    @Test
    @DisplayName("GET /api/v1/admin/auctions: serializes snapshot aliases, sellerName, skuCode, and summary")
    void listAdminAuctions_serializesSnapshotsAndSummary() throws Exception {
        AuctionResponse enriched = new AuctionResponse(
                auctionId, productId, skuId, sellerId,
                "Rolex Daytona", "https://cdn.nexus.com/daytona.jpg",
                new BigDecimal("10000000"), new BigDecimal("500000"), VisibilityType.PUBLIC,
                new BigDecimal("12000000"), null, 3,
                now.minusSeconds(3600), now.plusSeconds(86400), now.plusSeconds(86400),
                0, 2, AuctionStatus.ACTIVE,
                null, null, null, false, null, null, null, null, null,
                "RES-001", Set.of(), now, now,
                null, null, true, new BigDecimal("1000000"), false, null, null,
                "Luxury Watch Store", "ROLEX-DAYTONA-01"
        );
        AdminAuctionSummaryDto summary = new AdminAuctionSummaryDto(
                10L, 3L, 2L, 4L, 1L, 2L, 1L, 1L, 0L, 15L, new BigDecimal("45000000")
        );
        PageResponse<AuctionResponse> pageResponse = new PageResponse<>(
                List.of(enriched), 1, 10, 10L, 1, false, summary
        );

        when(adminService.listAdminAuctions(any(), any(), any(), any(), any())).thenReturn(pageResponse);

        mockMvc.perform(get("/api/v1/admin/auctions")
                        .with(jwt().jwt(j -> j.subject(adminId.toString()).claim("role", "ADMIN"))
                                .authorities(new SimpleGrantedAuthority("ROLE_ADMIN"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.items[0].product_name").value("Rolex Daytona"))
                .andExpect(jsonPath("$.data.items[0].productNameSnapshot").value("Rolex Daytona"))
                .andExpect(jsonPath("$.data.items[0].product_name_snapshot").value("Rolex Daytona"))
                .andExpect(jsonPath("$.data.items[0].image_url").value("https://cdn.nexus.com/daytona.jpg"))
                .andExpect(jsonPath("$.data.items[0].imageUrlSnapshot").value("https://cdn.nexus.com/daytona.jpg"))
                .andExpect(jsonPath("$.data.items[0].image_url_snapshot").value("https://cdn.nexus.com/daytona.jpg"))
                .andExpect(jsonPath("$.data.items[0].seller_name").value("Luxury Watch Store"))
                .andExpect(jsonPath("$.data.items[0].sellerName").value("Luxury Watch Store"))
                .andExpect(jsonPath("$.data.items[0].sku_code").value("ROLEX-DAYTONA-01"))
                .andExpect(jsonPath("$.data.items[0].skuCode").value("ROLEX-DAYTONA-01"))
                .andExpect(jsonPath("$.data.summary.active_count").value(3))
                .andExpect(jsonPath("$.data.summary.activeCount").value(3))
                .andExpect(jsonPath("$.data.summary.total_auctions").value(10))
                .andExpect(jsonPath("$.data.summary.totalAuctions").value(10));
    }

    @Test
    @DisplayName("GET /api/v1/admin/auctions/stats: enforces ADMIN RBAC (401/403) and returns DB stats (200)")
    void getAdminAuctionStats_rbacAndSuccess() throws Exception {
        mockMvc.perform(get("/api/v1/admin/auctions/stats"))
                .andExpect(status().isUnauthorized());

        mockMvc.perform(get("/api/v1/admin/auctions/stats")
                        .with(jwt().jwt(j -> j.subject(sellerId.toString()).claim("role", "BUYER"))
                                .authorities(new SimpleGrantedAuthority("ROLE_BUYER"))))
                .andExpect(status().isForbidden());

        AdminAuctionSummaryDto summary = new AdminAuctionSummaryDto(
                8L, 3L, 1L, 3L, 1L, 1L, 1L, 1L, 0L, 22L, new BigDecimal("30000000")
        );
        when(adminService.getAdminAuctionStats(any(), any(), any())).thenReturn(summary);

        mockMvc.perform(get("/api/v1/admin/auctions/stats")
                        .with(jwt().jwt(j -> j.subject(adminId.toString()).claim("role", "ADMIN"))
                                .authorities(new SimpleGrantedAuthority("ROLE_ADMIN"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.active_count").value(3))
                .andExpect(jsonPath("$.data.activeCount").value(3))
                .andExpect(jsonPath("$.data.ended_count").value(3))
                .andExpect(jsonPath("$.data.cancelled_count").value(1));
    }
}
