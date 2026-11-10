package com.nexus.auction.interfaces.rest;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.nexus.auction.application.dto.AuctionResponse;
import com.nexus.auction.application.dto.PageResponse;
import com.nexus.auction.application.dto.SellerDashboardDto;
import com.nexus.auction.application.port.in.SellerAuctionUseCase;
import com.nexus.auction.domain.model.AuctionStatus;
import com.nexus.auction.domain.model.VisibilityType;
import com.nexus.auction.infrastructure.config.SecurityConfig;
import com.nexus.auction.interfaces.rest.dto.CancelAuctionRequest;
import com.nexus.auction.interfaces.rest.dto.CreateAuctionRequest;
import com.nexus.auction.interfaces.rest.dto.UpdateAuctionRequest;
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

@WebMvcTest(SellerAuctionController.class)
@Import({SecurityConfig.class, GlobalExceptionHandler.class})
class SellerAuctionControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @MockBean
    private SellerAuctionUseCase sellerService;

    @MockBean
    private JwtDecoder jwtDecoder;

    private UUID sellerId;
    private UUID auctionId;
    private UUID productId;
    private UUID skuId;
    private Instant now;

    @BeforeEach
    void setUp() {
        sellerId = UUID.fromString("11111111-1111-4111-8111-111111111111");
        auctionId = UUID.randomUUID();
        productId = UUID.randomUUID();
        skuId = UUID.randomUUID();
        now = Instant.parse("2026-11-09T10:00:00Z");
    }

    private AuctionResponse sampleResponse(AuctionStatus status) {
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
                null, null, null, null,
                null, null, null, null, null,
                "RES-001",
                Set.of(),
                now,
                now
        );
    }

    @Test
    @DisplayName("POST /api/v1/seller/auctions: 401 khi chưa đăng nhập")
    void createAuction_unauthenticated_returns401() throws Exception {
        CreateAuctionRequest request = new CreateAuctionRequest(
                productId,
                skuId,
                new BigDecimal("10000000"),
                new BigDecimal("500000"),
                VisibilityType.PUBLIC,
                now.plusSeconds(3600),
                now.plusSeconds(86400),
                "Rolex Cosmograph Daytona",
                "https://image.url",
                null
        );

        mockMvc.perform(post("/api/v1/seller/auctions")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isUnauthorized());
    }

    @Test
    @DisplayName("POST /api/v1/seller/auctions: 403 khi đăng nhập bằng vai trò BUYER")
    void createAuction_asBuyer_returns403() throws Exception {
        CreateAuctionRequest request = new CreateAuctionRequest(
                productId,
                skuId,
                new BigDecimal("10000000"),
                new BigDecimal("500000"),
                VisibilityType.PUBLIC,
                now.plusSeconds(3600),
                now.plusSeconds(86400),
                "Rolex Cosmograph Daytona",
                "https://image.url",
                null
        );

        mockMvc.perform(post("/api/v1/seller/auctions")
                        .with(jwt().jwt(j -> j.subject(sellerId.toString()).claim("role", "BUYER"))
                                .authorities(new SimpleGrantedAuthority("ROLE_BUYER")))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isForbidden());
    }

    @Test
    @DisplayName("POST /api/v1/seller/auctions: 201 Created khi đăng nhập bằng vai trò SELLER")
    void createAuction_asSeller_returns201() throws Exception {
        CreateAuctionRequest request = new CreateAuctionRequest(
                productId,
                skuId,
                new BigDecimal("10000000"),
                new BigDecimal("500000"),
                VisibilityType.PUBLIC,
                now.plusSeconds(3600),
                now.plusSeconds(86400),
                "Rolex Cosmograph Daytona",
                "https://image.url",
                null
        );

        when(sellerService.createAuction(eq(sellerId), any())).thenReturn(sampleResponse(AuctionStatus.SCHEDULED));

        mockMvc.perform(post("/api/v1/seller/auctions")
                        .with(jwt().jwt(j -> j.subject(sellerId.toString()).claim("role", "SELLER"))
                                .authorities(new SimpleGrantedAuthority("ROLE_SELLER")))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.id").value(auctionId.toString()))
                .andExpect(jsonPath("$.data.status").value("SCHEDULED"));
    }

    @Test
    @DisplayName("PUT /api/v1/seller/auctions/{id}: 200 OK khi Seller cập nhật cấu hình trước giờ mở")
    void updateAuction_asSeller_returns200() throws Exception {
        UpdateAuctionRequest request = new UpdateAuctionRequest(
                new BigDecimal("12000000"),
                new BigDecimal("1000000"),
                now.plusSeconds(7200),
                now.plusSeconds(90000),
                VisibilityType.PUBLIC,
                null
        );

        when(sellerService.updateAuction(eq(sellerId), eq(auctionId), any()))
                .thenReturn(sampleResponse(AuctionStatus.SCHEDULED));

        mockMvc.perform(put("/api/v1/seller/auctions/" + auctionId)
                        .with(jwt().jwt(j -> j.subject(sellerId.toString()).claim("role", "SELLER"))
                                .authorities(new SimpleGrantedAuthority("ROLE_SELLER")))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.id").value(auctionId.toString()));
    }

    @Test
    @DisplayName("POST /api/v1/seller/auctions/{id}/cancel: 200 OK khi Seller hủy phiên")
    void cancelAuction_asSeller_returns200() throws Exception {
        CancelAuctionRequest request = new CancelAuctionRequest("Lỗi sản phẩm, cần thu hồi");

        when(sellerService.cancelAuction(eq(sellerId), eq(auctionId), eq("Lỗi sản phẩm, cần thu hồi")))
                .thenReturn(sampleResponse(AuctionStatus.CANCELLED));

        mockMvc.perform(post("/api/v1/seller/auctions/" + auctionId + "/cancel")
                        .with(jwt().jwt(j -> j.subject(sellerId.toString()).claim("role", "SELLER"))
                                .authorities(new SimpleGrantedAuthority("ROLE_SELLER")))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.status").value("CANCELLED"));
    }

    @Test
    @DisplayName("GET /api/v1/seller/auctions: 200 OK trả về danh sách phiên của Seller phân trang")
    void listSellerAuctions_asSeller_returns200() throws Exception {
        PageResponse<AuctionResponse> pageResponse = new PageResponse<>(
                List.of(sampleResponse(AuctionStatus.SCHEDULED)),
                1, 10, 1L, 1, false
        );

        when(sellerService.listSellerAuctions(eq(sellerId), any(), any(), any()))
                .thenReturn(pageResponse);

        mockMvc.perform(get("/api/v1/seller/auctions")
                        .with(jwt().jwt(j -> j.subject(sellerId.toString()).claim("role", "SELLER"))
                                .authorities(new SimpleGrantedAuthority("ROLE_SELLER"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.items").isArray())
                .andExpect(jsonPath("$.data.items[0].id").value(auctionId.toString()));
    }

    @Test
    @DisplayName("GET /api/v1/seller/dashboard: 200 OK trả về KPI thống kê cho Seller")
    void getSellerDashboard_asSeller_returns200() throws Exception {
        SellerDashboardDto dashboard = new SellerDashboardDto(
                10L, 2L, 3L, 1L, 3L, 1L, 0L, 0L, 25L,
                new BigDecimal("50000000"),
                new BigDecimal("35000000")
        );

        when(sellerService.getSellerDashboard(eq(sellerId))).thenReturn(dashboard);

        mockMvc.perform(get("/api/v1/seller/dashboard")
                        .with(jwt().jwt(j -> j.subject(sellerId.toString()).claim("role", "SELLER"))
                                .authorities(new SimpleGrantedAuthority("ROLE_SELLER"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.total_auctions").value(10))
                .andExpect(jsonPath("$.data.completed_revenue").value(50000000))
                .andExpect(jsonPath("$.data.active_projected_value").value(35000000));
    }
}
