package com.nexus.auction.interfaces.rest;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.nexus.auction.application.dto.AuctionSettlementResponse;
import com.nexus.auction.application.dto.BidHistoryItemResponse;
import com.nexus.auction.application.dto.BidResult;
import com.nexus.auction.application.dto.BuyerAuctionDetailResponse;
import com.nexus.auction.application.dto.BuyerAuctionSummaryResponse;
import com.nexus.auction.application.dto.PageResponse;
import com.nexus.auction.application.dto.PlaceBidCommand;
import com.nexus.auction.application.dto.UserBidItemResponse;
import com.nexus.auction.application.port.in.BuyerAuctionUseCase;
import com.nexus.auction.application.port.in.BuyerBidUseCase;
import com.nexus.auction.application.port.in.PlaceBidUseCase;
import com.nexus.auction.domain.exception.AuctionErrorCode;
import com.nexus.auction.domain.model.AuctionStatus;
import com.nexus.auction.domain.model.BidStatus;
import com.nexus.auction.domain.model.PaymentStatus;
import com.nexus.auction.domain.model.VisibilityType;
import com.nexus.auction.infrastructure.config.SecurityConfig;
import com.nexus.auction.interfaces.rest.dto.PlaceBidRequest;
import com.nexus.common.api.GlobalExceptionHandler;
import com.nexus.common.exception.BusinessException;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationConverter;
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
import org.springframework.test.web.servlet.request.RequestPostProcessor;

@WebMvcTest({AuctionController.class, UserBidController.class})
@Import({SecurityConfig.class, GlobalExceptionHandler.class})
class AuctionControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @MockBean
    private PlaceBidUseCase placeBid;

    @MockBean
    private BuyerAuctionUseCase buyerAuctionUseCase;

    @MockBean
    private BuyerBidUseCase buyerBidUseCase;

    @MockBean
    private JwtDecoder jwtDecoder;

    private UUID buyerId;
    private UUID auctionId;
    private Instant now;

    @BeforeEach
    void setUp() {
        buyerId = UUID.randomUUID();
        auctionId = UUID.randomUUID();
        now = Instant.parse("2026-11-09T10:00:00Z");
    }

    private RequestPostProcessor buyerJwt() {
        return jwt().jwt(j -> j.subject(buyerId.toString()).claim("role", "BUYER"))
                .authorities(new SimpleGrantedAuthority("ROLE_BUYER"));
    }

    // --- API 1: GET /api/v1/auctions ---

    @Test
    @DisplayName("API 1 - Guest khám phá danh sách đấu giá thành công mà không cần JWT (200 OK)")
    void listAuctions_asGuest_returns200() throws Exception {
        BuyerAuctionSummaryResponse item = new BuyerAuctionSummaryResponse(
                auctionId, UUID.randomUUID(), UUID.randomUUID(), UUID.randomUUID(),
                "Rolex Submariner", "http://image.png", new BigDecimal("10000000"), new BigDecimal("500000"),
                new BigDecimal("10000000"), new BigDecimal("10500000"), 0,
                AuctionStatus.ACTIVE, VisibilityType.PUBLIC, now, now.plusSeconds(3600),
                3600L, 0L, false, null, now
        );
        PageResponse<BuyerAuctionSummaryResponse> pageResponse = new PageResponse<>(
                List.of(item), 1, 12, 1, 1, false
        );

        when(buyerAuctionUseCase.listDiscoveryAuctions(any(), any(), any(), any(), eq(false), eq(0), eq(12)))
                .thenReturn(pageResponse);

        mockMvc.perform(get("/api/v1/auctions")
                        .contentType(MediaType.APPLICATION_JSON))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.items[0].id").value(auctionId.toString()))
                .andExpect(jsonPath("$.data.items[0].product_name").value("Rolex Submariner"))
                .andExpect(jsonPath("$.data.items[0].title").value("Rolex Submariner"))
                .andExpect(jsonPath("$.data.items[0].current_price").value(10000000))
                .andExpect(jsonPath("$.data.items[0].currentBid").value(10000000));
    }

    @Test
    @DisplayName("API 1 - Lọc theo status, q và sort trả về 200 OK")
    void listAuctions_withStatusAndKeywordAndSort_returns200() throws Exception {
        when(buyerAuctionUseCase.listDiscoveryAuctions(eq("LIVE"), eq("Rolex"), eq("PRICE_HIGH"), any(), eq(false), eq(0), eq(10)))
                .thenReturn(new PageResponse<>(List.of(), 1, 10, 0, 0, false));

        mockMvc.perform(get("/api/v1/auctions")
                        .param("status", "LIVE")
                        .param("q", "Rolex")
                        .param("sort", "PRICE_HIGH")
                        .param("page", "0")
                        .param("size", "10")
                        .contentType(MediaType.APPLICATION_JSON))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true));
    }

    // --- API 2: GET /api/v1/auctions/{id} ---

    @Test
    @DisplayName("API 2 - Guest xem chi tiết phiên đấu giá PUBLIC thành công (200 OK)")
    void getAuctionDetail_publicAsGuest_returns200() throws Exception {
        BuyerAuctionDetailResponse detail = new BuyerAuctionDetailResponse(
                auctionId, UUID.randomUUID(), UUID.randomUUID(), UUID.randomUUID(),
                "Rolex Submariner", "http://image.png", new BigDecimal("10000000"), new BigDecimal("500000"),
                new BigDecimal("10000000"), new BigDecimal("10500000"), 0,
                AuctionStatus.ACTIVE, VisibilityType.PUBLIC, now, now.plusSeconds(3600), now.plusSeconds(3600),
                0, 2, 3600L, 0L, false, false, null, List.of(), now
        );

        when(buyerAuctionUseCase.getAuctionDetail(eq(auctionId), any(), eq(false)))
                .thenReturn(detail);

        mockMvc.perform(get("/api/v1/auctions/{id}", auctionId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.id").value(auctionId.toString()))
                .andExpect(jsonPath("$.data.minimum_next_bid").value(10500000))
                .andExpect(jsonPath("$.data.is_participating").value(false))
                .andExpect(jsonPath("$.data.unique_bidder_count").exists())
                .andExpect(jsonPath("$.data.bidder_count").exists())
                .andExpect(jsonPath("$.data.view_count").exists())
                .andExpect(jsonPath("$.data.viewer_count").exists());
    }

    @Test
    @DisplayName("API 2 - GET chi tiết phiên có đầy đủ 6 trường chứng chỉ kiểm định")
    void getAuctionDetail_withCertificate_returnsAllSixCertificateFields() throws Exception {
        var certDto = new com.nexus.auction.application.dto.InspectionCertificateDto(
                "NX-CERT-6FIELDS",
                "Chuyên gia Thẩm Định",
                java.time.LocalDate.of(2026, 11, 10),
                "AUTHENTIC_EXCELLENT",
                "Đồng hồ chính hãng nguyên bản",
                List.of(new com.nexus.auction.application.dto.InspectionCertificateDto.FindingItemDto("Mặt số", "Hoàn hảo"))
        );

        BuyerAuctionDetailResponse detail = new BuyerAuctionDetailResponse(
                auctionId, UUID.randomUUID(), UUID.randomUUID(), UUID.randomUUID(),
                "Rolex Submariner", "http://image.png", new BigDecimal("10000000"), new BigDecimal("500000"),
                new BigDecimal("10000000"), new BigDecimal("10500000"), 0,
                AuctionStatus.ACTIVE, VisibilityType.PUBLIC, now, now.plusSeconds(3600), now.plusSeconds(3600),
                0, 2, 3600L, 0L, false, false, null, List.of(), now,
                certDto
        );

        when(buyerAuctionUseCase.getAuctionDetail(eq(auctionId), any(), eq(false)))
                .thenReturn(detail);

        mockMvc.perform(get("/api/v1/auctions/{id}", auctionId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.inspection_certificate.certificate_code").value("NX-CERT-6FIELDS"))
                .andExpect(jsonPath("$.data.inspection_certificate.inspector").value("Chuyên gia Thẩm Định"))
                .andExpect(jsonPath("$.data.inspection_certificate.inspection_date").value("2026-11-10"))
                .andExpect(jsonPath("$.data.inspection_certificate.status_badge").value("AUTHENTIC_EXCELLENT"))
                .andExpect(jsonPath("$.data.inspection_certificate.summary").value("Đồng hồ chính hãng nguyên bản"))
                .andExpect(jsonPath("$.data.inspection_certificate.findings[0].label").value("Mặt số"))
                .andExpect(jsonPath("$.data.inspection_certificate.findings[0].value").value("Hoàn hảo"))
                .andExpect(jsonPath("$.data.inspectionCertificate").doesNotExist());
    }

    @Test
    @DisplayName("API 2 - Fail-closed: Guest hoặc Buyer ngoài danh sách xem phiên RESTRICTED trả về 404 Not Found")
    void getAuctionDetail_restrictedUnauthorized_returns404() throws Exception {
        when(buyerAuctionUseCase.getAuctionDetail(eq(auctionId), any(), eq(false)))
                .thenThrow(new BusinessException(AuctionErrorCode.AUCTION_NOT_FOUND));

        mockMvc.perform(get("/api/v1/auctions/{id}", auctionId))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.error.code").value("AUC_001"));
    }

    @Test
    @DisplayName("API 2 - Deep Visibility: VIP Buyer trong danh sách được phép xem phiên RESTRICTED (200 OK)")
    void getAuctionDetail_restrictedAsAllowedBuyer_returns200() throws Exception {
        BuyerAuctionDetailResponse detail = new BuyerAuctionDetailResponse(
                auctionId, UUID.randomUUID(), UUID.randomUUID(), UUID.randomUUID(),
                "VIP Diamond", "http://image.png", new BigDecimal("50000000"), new BigDecimal("1000000"),
                new BigDecimal("50000000"), new BigDecimal("51000000"), 0,
                AuctionStatus.ACTIVE, VisibilityType.RESTRICTED, now, now.plusSeconds(3600), now.plusSeconds(3600),
                0, 2, 3600L, 0L, false, false, null, List.of(), now
        );

        when(buyerAuctionUseCase.getAuctionDetail(eq(auctionId), eq(buyerId), eq(false)))
                .thenReturn(detail);

        mockMvc.perform(get("/api/v1/auctions/{id}", auctionId)
                        .with(buyerJwt()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.visibility").value("RESTRICTED"));
    }

    @Test
    @DisplayName("API 2 - Định danh không hợp lệ trả về 400 Bad Request")
    void getAuctionDetail_invalidIdentifier_returns400() throws Exception {
        mockMvc.perform(get("/api/v1/auctions/{id}", "bad slug!@#"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.error.code").value("COMMON_VALIDATION"));
    }

    @Test
    @DisplayName("API 2 - Guest xem chi tiết phiên đấu giá theo SEO slug (/api/v1/auctions/{slug}) trả về 200 OK")
    void getAuctionDetail_bySlugPath_returns200() throws Exception {
        String slug = "dong-ho-christopher-ward-c60";
        BuyerAuctionDetailResponse detail = new BuyerAuctionDetailResponse(
                auctionId, UUID.randomUUID(), UUID.randomUUID(), UUID.randomUUID(),
                "Đồng hồ Christopher Ward C60", "http://image.png", new BigDecimal("18000000"), new BigDecimal("500000"),
                new BigDecimal("21500000"), new BigDecimal("22000000"), 2,
                AuctionStatus.ACTIVE, VisibilityType.PUBLIC, now, now.plusSeconds(3600), now.plusSeconds(3600),
                0, 2, 3600L, 0L, false, false, null, List.of(), now,
                null, false, null, null, "NONE", null, 1, 5,
                null, null, null, null, null, List.of(), null, slug
        );

        when(buyerAuctionUseCase.getAuctionDetailBySlug(eq(slug), any(), eq(false)))
                .thenReturn(detail);

        mockMvc.perform(get("/api/v1/auctions/{idOrSlug}", slug))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.id").value(auctionId.toString()))
                .andExpect(jsonPath("$.data.slug").value(slug));
    }

    @Test
    @DisplayName("API 2 - Guest xem chi tiết qua /api/v1/auctions/by-slug/{slug} trả về 200 OK")
    void getAuctionDetail_explicitBySlugEndpoint_returns200() throws Exception {
        String slug = "rolex-submariner";
        BuyerAuctionDetailResponse detail = new BuyerAuctionDetailResponse(
                auctionId, UUID.randomUUID(), UUID.randomUUID(), UUID.randomUUID(),
                "Rolex Submariner", "http://image.png", new BigDecimal("10000000"), new BigDecimal("500000"),
                new BigDecimal("10000000"), new BigDecimal("10500000"), 0,
                AuctionStatus.ACTIVE, VisibilityType.PUBLIC, now, now.plusSeconds(3600), now.plusSeconds(3600),
                0, 2, 3600L, 0L, false, false, null, List.of(), now,
                null, false, null, null, "NONE", null, 0, 1,
                null, null, null, null, null, List.of(), null, slug
        );

        when(buyerAuctionUseCase.getAuctionDetailBySlug(eq(slug), any(), eq(false)))
                .thenReturn(detail);

        mockMvc.perform(get("/api/v1/auctions/by-slug/{slug}", slug))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.slug").value(slug));
    }

    @Test
    @DisplayName("API 2 - Slug không tồn tại trả về 404 Not Found")
    void getAuctionDetail_unknownSlug_returns404() throws Exception {
        when(buyerAuctionUseCase.getAuctionDetailBySlug(eq("khong-ton-tai"), any(), eq(false)))
                .thenThrow(new BusinessException(AuctionErrorCode.AUCTION_NOT_FOUND));

        mockMvc.perform(get("/api/v1/auctions/{idOrSlug}", "khong-ton-tai"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.error.code").value("AUC_001"));
    }

    // --- API 3: POST /api/v1/auctions/{id}/bids ---

    @Test
    @DisplayName("API 3 - Guest đặt giá không có JWT bị chặn với 401 Unauthorized")
    void placeBid_asGuest_returns401() throws Exception {
        PlaceBidRequest body = new PlaceBidRequest(new BigDecimal("11000000"));

        mockMvc.perform(post("/api/v1/auctions/{id}/bids", auctionId)
                        .header("Idempotency-Key", "key-123")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(body)))
                .andExpect(status().isUnauthorized());
    }

    @Test
    @DisplayName("API 3 - Buyer đặt giá thành công trả về 201 Created")
    void placeBid_validBuyer_returns201() throws Exception {
        UUID bidId = UUID.randomUUID();
        PlaceBidRequest body = new PlaceBidRequest(new BigDecimal("11000000"));
        BidResult result = new BidResult(bidId, auctionId, new BigDecimal("11000000"), new BigDecimal("11000000"), now);

        when(placeBid.placeBid(any(PlaceBidCommand.class))).thenReturn(result);

        mockMvc.perform(post("/api/v1/auctions/{id}/bids", auctionId)
                        .with(buyerJwt())
                        .header("Idempotency-Key", "key-123")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(body)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.bid_id").value(bidId.toString()))
                .andExpect(jsonPath("$.data.amount").value(11000000));
    }

    @Test
    @DisplayName("API 3 - Thiếu header Idempotency-Key trả về 400 Bad Request (AUC_015)")
    void placeBid_missingIdempotencyKey_returns400() throws Exception {
        PlaceBidRequest body = new PlaceBidRequest(new BigDecimal("11000000"));

        when(placeBid.placeBid(any(PlaceBidCommand.class)))
                .thenThrow(new BusinessException(AuctionErrorCode.INVALID_IDEMPOTENCY_KEY));

        mockMvc.perform(post("/api/v1/auctions/{id}/bids", auctionId)
                        .with(buyerJwt())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(body)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.error.code").value("AUC_015"));
    }

    @Test
    @DisplayName("API 3 - Amount âm hoặc bằng 0 trả về 400 Bad Request")
    void placeBid_invalidAmount_returns400() throws Exception {
        PlaceBidRequest body = new PlaceBidRequest(new BigDecimal("0"));

        mockMvc.perform(post("/api/v1/auctions/{id}/bids", auctionId)
                        .with(buyerJwt())
                        .header("Idempotency-Key", "key-123")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(body)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.error.code").value("COMMON_VALIDATION"));
    }

    @Test
    @DisplayName("API 3 - Seller tự đặt giá phiên của mình trả về 403 Forbidden (AUC_004)")
    void placeBid_sellerSelfBid_returns403() throws Exception {
        PlaceBidRequest body = new PlaceBidRequest(new BigDecimal("11000000"));

        when(placeBid.placeBid(any(PlaceBidCommand.class)))
                .thenThrow(new BusinessException(AuctionErrorCode.SELLER_CANNOT_BID));

        mockMvc.perform(post("/api/v1/auctions/{id}/bids", auctionId)
                        .with(buyerJwt())
                        .header("Idempotency-Key", "key-123")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(body)))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.error.code").value("AUC_004"));
    }

    @Test
    @DisplayName("API 3 / T02 - Role SELLER đặt giá phiên của shop khác thành công (201 Created)")
    void placeBid_asSellerOnOtherShopAuction_returns201() throws Exception {
        UUID bidId = UUID.randomUUID();
        UUID crossShopSellerId = UUID.randomUUID();
        PlaceBidRequest body = new PlaceBidRequest(new BigDecimal("14910000"));
        BidResult result = new BidResult(bidId, auctionId, new BigDecimal("14910000"), new BigDecimal("14910000"), now);

        when(placeBid.placeBid(eq(new PlaceBidCommand(auctionId, crossShopSellerId, new BigDecimal("14910000"), "key-seller-cross-shop"))))
                .thenReturn(result);

        mockMvc.perform(post("/api/v1/auctions/{id}/bids", auctionId)
                        .with(jwt().jwt(j -> j.subject(crossShopSellerId.toString()).claim("role", "SELLER"))
                                .authorities(new SimpleGrantedAuthority("ROLE_SELLER")))
                        .header("Idempotency-Key", "key-seller-cross-shop")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(body)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.bid_id").value(bidId.toString()))
                .andExpect(jsonPath("$.data.amount").value(14910000));
    }

    @Test
    @DisplayName("API 3 / T03 - Role SELLER tự đặt giá phiên của chính mình trả về 403 AUC_004")
    void placeBid_asSellerSelfBid_returns403WithAuc004() throws Exception {
        PlaceBidRequest body = new PlaceBidRequest(new BigDecimal("14910000"));

        when(placeBid.placeBid(any(PlaceBidCommand.class)))
                .thenThrow(new BusinessException(AuctionErrorCode.SELLER_CANNOT_BID));

        mockMvc.perform(post("/api/v1/auctions/{id}/bids", auctionId)
                        .with(jwt().jwt(j -> j.subject(buyerId.toString()).claim("role", "SELLER"))
                                .authorities(new SimpleGrantedAuthority("ROLE_SELLER")))
                        .header("Idempotency-Key", "key-seller-self")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(body)))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.error.code").value("AUC_004"));
    }

    @Test
    @DisplayName("API 3 / T14 - Seller sau khi nâng cấp role và refresh token (claim role=SELLER) đặt giá hợp lệ 201")
    void placeBid_afterSellerRoleUpgradeAndTokenRefresh_authorizesWithRoleSellerClaim() throws Exception {
        UUID upgradedUserId = UUID.randomUUID();
        UUID bidId = UUID.randomUUID();
        PlaceBidRequest body = new PlaceBidRequest(new BigDecimal("12500000"));
        BidResult result = new BidResult(bidId, auctionId, new BigDecimal("12500000"), new BigDecimal("12500000"), now);

        when(placeBid.placeBid(any(PlaceBidCommand.class))).thenReturn(result);

        Jwt refreshedSellerJwt = Jwt.withTokenValue("refreshed-seller-token")
                .header("alg", "RS256")
                .subject(upgradedUserId.toString())
                .claim("role", "SELLER")
                .issuedAt(now)
                .expiresAt(now.plusSeconds(1800))
                .build();
        when(jwtDecoder.decode("refreshed-seller-token")).thenReturn(refreshedSellerJwt);

        mockMvc.perform(post("/api/v1/auctions/{id}/bids", auctionId)
                        .header("Authorization", "Bearer refreshed-seller-token")
                        .header("Idempotency-Key", "key-refreshed-seller")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(body)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.bid_id").value(bidId.toString()));
    }

    @Test
    @DisplayName("API 3 / T15 - Seller dùng stale BUYER token đặt giá vào phiên của chính mình vẫn bị chặn bởi sub (403 AUC_004)")
    void placeBid_sellerWithStaleBuyerToken_stillEnforcesSelfBidPreventionBySub() throws Exception {
        PlaceBidRequest body = new PlaceBidRequest(new BigDecimal("12500000"));
        when(placeBid.placeBid(eq(new PlaceBidCommand(auctionId, buyerId, new BigDecimal("12500000"), "key-stale-token"))))
                .thenThrow(new BusinessException(AuctionErrorCode.SELLER_CANNOT_BID));

        mockMvc.perform(post("/api/v1/auctions/{id}/bids", auctionId)
                        .with(buyerJwt())
                        .header("Idempotency-Key", "key-stale-token")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(body)))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.error.code").value("AUC_004"));
    }

    @Test
    @DisplayName("T21 - JwtAuthenticationConverter ánh xạ đúng claim role/roles/scope cho BUYER và SELLER")
    void jwtConverter_roleAndRolesClaimsForBuyerAndSeller_grantExpectedAuthorities() {
        JwtAuthenticationConverter converter = new SecurityConfig().jwtAuthenticationConverter();

        Jwt sellerJwt = Jwt.withTokenValue("tok-seller")
                .header("alg", "RS256")
                .subject(UUID.randomUUID().toString())
                .claim("role", "seller")
                .build();
        var sellerAuth = converter.convert(sellerJwt);
        org.assertj.core.api.Assertions.assertThat(sellerAuth.getAuthorities())
                .extracting("authority")
                .containsExactly("ROLE_SELLER");

        Jwt dualClaimJwt = Jwt.withTokenValue("tok-both")
                .header("alg", "RS256")
                .subject(UUID.randomUUID().toString())
                .claim("roles", List.of("BUYER", "SELLER"))
                .claim("scope", "bids.write")
                .build();
        var dualAuth = converter.convert(dualClaimJwt);
        org.assertj.core.api.Assertions.assertThat(dualAuth.getAuthorities())
                .extracting("authority")
                .contains("ROLE_BUYER", "ROLE_SELLER", "SCOPE_bids.write");
    }

    @Test
    @DisplayName("API 3 / T24 - Role ADMIN và role lạ bị từ chối đặt giá ở Security filter (403 Forbidden)")
    void adminAndUnknownRoles_deniedOnPlaceBidAndGetMyBids() throws Exception {
        PlaceBidRequest body = new PlaceBidRequest(new BigDecimal("11000000"));

        mockMvc.perform(post("/api/v1/auctions/{id}/bids", auctionId)
                        .with(jwt().jwt(j -> j.subject(buyerId.toString()).claim("role", "ADMIN"))
                                .authorities(new SimpleGrantedAuthority("ROLE_ADMIN")))
                        .header("Idempotency-Key", "key-123")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(body)))
                .andExpect(status().isForbidden());

        mockMvc.perform(post("/api/v1/auctions/{id}/bids", auctionId)
                        .with(jwt().jwt(j -> j.subject(buyerId.toString()).claim("role", "MODERATOR"))
                                .authorities(new SimpleGrantedAuthority("ROLE_MODERATOR")))
                        .header("Idempotency-Key", "key-mod")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(body)))
                .andExpect(status().isForbidden());

        // Task 1: default-deny anyRequest().denyAll() must remain active for unmapped routes
        mockMvc.perform(get("/api/v1/unmapped-endpoint-check")
                        .with(jwt().jwt(j -> j.subject(buyerId.toString()).claim("role", "SELLER"))
                                .authorities(new SimpleGrantedAuthority("ROLE_SELLER"))))
                .andExpect(status().isForbidden());
    }

    @Test
    @DisplayName("API 3 - Người mua không nằm trong allowed_bidders của phiên RESTRICTED nhận 404 Not Found")
    void placeBid_restrictedUnauthorized_returns404() throws Exception {
        PlaceBidRequest body = new PlaceBidRequest(new BigDecimal("11000000"));

        when(placeBid.placeBid(any(PlaceBidCommand.class)))
                .thenThrow(new BusinessException(AuctionErrorCode.AUCTION_NOT_FOUND));

        mockMvc.perform(post("/api/v1/auctions/{id}/bids", auctionId)
                        .with(buyerJwt())
                        .header("Idempotency-Key", "key-123")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(body)))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.error.code").value("AUC_001"));
    }

    @Test
    @DisplayName("API 3 - Đặt giá phiên chưa ACTIVE hoặc hết giờ trả về 409 Conflict (AUC_002)")
    void placeBid_notActive_returns409() throws Exception {
        PlaceBidRequest body = new PlaceBidRequest(new BigDecimal("11000000"));

        when(placeBid.placeBid(any(PlaceBidCommand.class)))
                .thenThrow(new BusinessException(AuctionErrorCode.AUCTION_NOT_ACTIVE));

        mockMvc.perform(post("/api/v1/auctions/{id}/bids", auctionId)
                        .with(buyerJwt())
                        .header("Idempotency-Key", "key-123")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(body)))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.error.code").value("AUC_002"));
    }

    @Test
    @DisplayName("API 3 - Đặt giá bị xung đột CAS vượt quá retry trả về 409 Conflict (AUC_005)")
    void placeBid_concurrentBid_returns409() throws Exception {
        PlaceBidRequest body = new PlaceBidRequest(new BigDecimal("11000000"));

        when(placeBid.placeBid(any(PlaceBidCommand.class)))
                .thenThrow(new BusinessException(AuctionErrorCode.CONCURRENT_BID));

        mockMvc.perform(post("/api/v1/auctions/{id}/bids", auctionId)
                        .with(buyerJwt())
                        .header("Idempotency-Key", "key-123")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(body)))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.error.code").value("AUC_005"));
    }

    @Test
    @DisplayName("API 3 - Giá đặt thấp hơn mức tối thiểu trả về 422 Unprocessable Entity (AUC_003)")
    void placeBid_bidTooLow_returns422() throws Exception {
        PlaceBidRequest body = new PlaceBidRequest(new BigDecimal("9000000"));

        when(placeBid.placeBid(any(PlaceBidCommand.class)))
                .thenThrow(new BusinessException(AuctionErrorCode.BID_TOO_LOW));

        mockMvc.perform(post("/api/v1/auctions/{id}/bids", auctionId)
                        .with(buyerJwt())
                        .header("Idempotency-Key", "key-123")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(body)))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.error.code").value("AUC_003"));
    }

    // --- API 4: GET /api/v1/auctions/{id}/bids ---

    @Test
    @DisplayName("API 4 - Guest xem lịch sử đặt giá: che danh tính BR-08, is_mine = false, không lộ bidder_id")
    void getAuctionBids_asGuest_masksBidderAndIsMineFalse() throws Exception {
        BidHistoryItemResponse item = new BidHistoryItemResponse(
                UUID.randomUUID(), auctionId, new BigDecimal("11000000"),
                BidStatus.WINNING, "T***B #0002", false, true, now
        );

        when(buyerBidUseCase.getAuctionBidHistory(eq(auctionId), any(), eq(false), any(), eq(0), eq(20)))
                .thenReturn(new PageResponse<>(List.of(item), 1, 20, 1, 1, false));

        mockMvc.perform(get("/api/v1/auctions/{id}/bids", auctionId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.items[0].masked_bidder_name").value("T***B #0002"))
                .andExpect(jsonPath("$.data.items[0].is_mine").value(false))
                .andExpect(jsonPath("$.data.items[0].is_winning").value(true))
                .andExpect(jsonPath("$.data.items[0].bidder_id").doesNotExist())
                .andExpect(jsonPath("$.data.items[0].idempotency_key").doesNotExist());
    }

    @Test
    @DisplayName("API 4 - Buyer xem lịch sử đặt giá: bid của chính mình có is_mine = true")
    void getAuctionBids_asBuyer_marksOwnBidIsMineTrue() throws Exception {
        BidHistoryItemResponse item = new BidHistoryItemResponse(
                UUID.randomUUID(), auctionId, new BigDecimal("11000000"),
                BidStatus.WINNING, "M***E #1234", true, true, now
        );

        when(buyerBidUseCase.getAuctionBidHistory(eq(auctionId), eq(buyerId), eq(false), any(), eq(0), eq(20)))
                .thenReturn(new PageResponse<>(List.of(item), 1, 20, 1, 1, false));

        mockMvc.perform(get("/api/v1/auctions/{id}/bids", auctionId)
                        .with(buyerJwt()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.items[0].is_mine").value(true));
    }

    @Test
    @DisplayName("API 4 - Phiên RESTRICTED nhưng không có quyền truy cập trả về 404 Not Found")
    void getAuctionBids_restrictedUnauthorized_returns404() throws Exception {
        when(buyerBidUseCase.getAuctionBidHistory(eq(auctionId), any(), eq(false), any(), eq(0), eq(20)))
                .thenThrow(new BusinessException(AuctionErrorCode.AUCTION_NOT_FOUND));

        mockMvc.perform(get("/api/v1/auctions/{id}/bids", auctionId))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.error.code").value("AUC_001"));
    }

    // --- API 5: GET /api/v1/users/me/bids ---

    @Test
    @DisplayName("API 5 - Guest gọi /users/me/bids bị chặn với 401 Unauthorized")
    void getMyBids_asGuest_returns401() throws Exception {
        mockMvc.perform(get("/api/v1/users/me/bids"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    @DisplayName("API 5 - Buyer gọi /users/me/bids thành công trả về danh sách bid của chính mình (200 OK)")
    void getMyBids_asBuyer_returns200() throws Exception {
        UserBidItemResponse item = new UserBidItemResponse(
                UUID.randomUUID(), auctionId, new BigDecimal("11000000"),
                BidStatus.WINNING, true, true, now,
                "Rolex Submariner", "http://image.png", AuctionStatus.ACTIVE,
                new BigDecimal("11000000"), now.plusSeconds(3600),
                null, null, null, null
        );

        when(buyerBidUseCase.getUserBids(eq(buyerId), any(), eq(0), eq(10)))
                .thenReturn(new PageResponse<>(List.of(item), 1, 10, 1, 1, false));

        mockMvc.perform(get("/api/v1/users/me/bids")
                        .with(buyerJwt()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.items[0].is_mine").value(true))
                .andExpect(jsonPath("$.data.items[0].product_name").value("Rolex Submariner"));
    }

    @Test
    @DisplayName("API 5 / T11 - Role SELLER gọi /users/me/bids thành công trả về danh sách bid của chính mình (200 OK)")
    void getMyBids_asSeller_returns200() throws Exception {
        UUID sellerId = UUID.randomUUID();
        UserBidItemResponse item = new UserBidItemResponse(
                UUID.randomUUID(), auctionId, new BigDecimal("14910000"),
                BidStatus.WINNING, true, true, now,
                "Vintage Chronometer", "https://cdn.nexus.test/watch.png", AuctionStatus.ACTIVE,
                new BigDecimal("14910000"), now.plusSeconds(3600),
                null, null, null, null
        );

        when(buyerBidUseCase.getUserBids(eq(sellerId), any(), eq(0), eq(10)))
                .thenReturn(new PageResponse<>(List.of(item), 1, 10, 1, 1, false));

        mockMvc.perform(get("/api/v1/users/me/bids")
                        .with(jwt().jwt(j -> j.subject(sellerId.toString()).claim("role", "SELLER"))
                                .authorities(new SimpleGrantedAuthority("ROLE_SELLER"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.items[0].is_mine").value(true))
                .andExpect(jsonPath("$.data.items[0].amount").value(14910000));

        verify(buyerBidUseCase).getUserBids(eq(sellerId), eq(null), eq(0), eq(10));
    }

    @Test
    @DisplayName("API 5 / T12 - Truyền userId/bidderId giả mạo vào /users/me/bids luôn bị bỏ qua, chỉ truy vấn JWT sub")
    void getMyBids_asSellerWithSpoofedUserIdParam_ignoresParamAndQueriesJwtSub() throws Exception {
        UUID sellerId = UUID.randomUUID();
        UUID victimUserId = UUID.randomUUID();

        when(buyerBidUseCase.getUserBids(eq(sellerId), any(), eq(0), eq(10)))
                .thenReturn(new PageResponse<>(List.of(), 0, 10, 0, 0, false));

        mockMvc.perform(get("/api/v1/users/me/bids")
                        .param("userId", victimUserId.toString())
                        .param("bidderId", victimUserId.toString())
                        .with(jwt().jwt(j -> j.subject(sellerId.toString()).claim("role", "SELLER"))
                                .authorities(new SimpleGrantedAuthority("ROLE_SELLER"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true));

        verify(buyerBidUseCase).getUserBids(eq(sellerId), eq(null), eq(0), eq(10));
    }

    @Test
    @DisplayName("API 5 / T13 - Role SELLER chưa có lượt đặt giá nào nhận 200 OK với danh sách rỗng")
    void getMyBids_asSellerEmptyHistory_returns200WithEmptyItems() throws Exception {
        UUID sellerId = UUID.randomUUID();

        when(buyerBidUseCase.getUserBids(eq(sellerId), any(), eq(1), eq(5)))
                .thenReturn(new PageResponse<>(List.of(), 1, 5, 0, 0, false));

        mockMvc.perform(get("/api/v1/users/me/bids")
                        .param("page", "1")
                        .param("size", "5")
                        .with(jwt().jwt(j -> j.subject(sellerId.toString()).claim("role", "SELLER"))
                                .authorities(new SimpleGrantedAuthority("ROLE_SELLER"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.items").isArray())
                .andExpect(jsonPath("$.data.items").isEmpty())
                .andExpect(jsonPath("$.data.total_elements").value(0));
    }

    @Test
    @DisplayName("API 5 - Role ADMIN gọi /users/me/bids bị từ chối 403 Forbidden")
    void getMyBids_asAdmin_returns403() throws Exception {
        mockMvc.perform(get("/api/v1/users/me/bids")
                        .with(jwt().jwt(j -> j.subject(buyerId.toString()).claim("role", "ADMIN"))
                                .authorities(new SimpleGrantedAuthority("ROLE_ADMIN"))))
                .andExpect(status().isForbidden());
    }

    // --- API 6: GET /api/v1/auctions/{id}/settlement ---

    @Test
    @DisplayName("API 6 - Gọi Settlement khi phiên chưa quyết toán trả về 409 Conflict (AUC_019)")
    void getSettlement_activeAuction_returns409() throws Exception {
        when(buyerAuctionUseCase.getAuctionSettlement(eq(auctionId), any(), eq(false)))
                .thenThrow(new BusinessException(AuctionErrorCode.AUCTION_NOT_SETTLED));

        mockMvc.perform(get("/api/v1/auctions/{id}/settlement", auctionId))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.error.code").value("AUC_019"));
    }

    @Test
    @DisplayName("API 6 - Gọi Settlement khi phiên FAILED hoặc CANCELLED trả về 422 Unprocessable Entity (AUC_020)")
    void getSettlement_failedAuction_returns422() throws Exception {
        when(buyerAuctionUseCase.getAuctionSettlement(eq(auctionId), any(), eq(false)))
                .thenThrow(new BusinessException(AuctionErrorCode.AUCTION_SETTLEMENT_UNAVAILABLE));

        mockMvc.perform(get("/api/v1/auctions/{id}/settlement", auctionId))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.error.code").value("AUC_020"));
    }

    @Test
    @DisplayName("API 6 - Winner xem settlement thấy đầy đủ winner_id và payment_deadline_at (200 OK)")
    void getSettlement_settledAuction_asWinner_returns200() throws Exception {
        AuctionSettlementResponse settlement = new AuctionSettlementResponse(
                auctionId, UUID.randomUUID(), UUID.randomUUID(), UUID.randomUUID(),
                "Rolex Submariner", "http://image.png", AuctionStatus.SETTLED, VisibilityType.PUBLIC,
                new BigDecimal("15000000"), buyerId, "B***R #1234", true, 5,
                now, now.plusSeconds(86400), PaymentStatus.PENDING
        );

        when(buyerAuctionUseCase.getAuctionSettlement(eq(auctionId), eq(buyerId), eq(false)))
                .thenReturn(settlement);

        mockMvc.perform(get("/api/v1/auctions/{id}/settlement", auctionId)
                        .with(buyerJwt()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.is_winner").value(true))
                .andExpect(jsonPath("$.data.winner_id").value(buyerId.toString()))
                .andExpect(jsonPath("$.data.payment_deadline_at").isNotEmpty());
    }

    @Test
    @DisplayName("API 6 - Guest xem settlement bị ẩn winner_id, chỉ thấy masked_winner_name (200 OK)")
    void getSettlement_settledAuction_asGuest_returns200Masked() throws Exception {
        AuctionSettlementResponse settlement = new AuctionSettlementResponse(
                auctionId, UUID.randomUUID(), UUID.randomUUID(), UUID.randomUUID(),
                "Rolex Submariner", "http://image.png", AuctionStatus.SETTLED, VisibilityType.PUBLIC,
                new BigDecimal("15000000"), null, "W***R #9999", false, 5,
                now, null, PaymentStatus.PENDING
        );

        when(buyerAuctionUseCase.getAuctionSettlement(eq(auctionId), any(), eq(false)))
                .thenReturn(settlement);

        mockMvc.perform(get("/api/v1/auctions/{id}/settlement", auctionId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.is_winner").value(false))
                .andExpect(jsonPath("$.data.winner_id").doesNotExist())
                .andExpect(jsonPath("$.data.payment_deadline_at").doesNotExist())
                .andExpect(jsonPath("$.data.masked_winner_name").value("W***R #9999"));
    }
}

