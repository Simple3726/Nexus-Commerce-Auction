package com.nexus.auction.interfaces.rest;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.nexus.auction.application.dto.AuctionResponse;
import com.nexus.auction.application.dto.CreateSellerAuctionCommand;
import com.nexus.auction.application.dto.InspectionCertificateDto;
import com.nexus.auction.application.dto.UpdateSellerAuctionCommand;
import com.nexus.auction.application.port.in.SellerAuctionUseCase;
import com.nexus.auction.domain.model.AuctionStatus;
import com.nexus.auction.domain.model.VisibilityType;
import com.nexus.auction.infrastructure.config.SecurityConfig;
import com.nexus.common.api.GlobalExceptionHandler;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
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
class SellerAuctionCertificateApiTest {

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
        sellerId = UUID.randomUUID();
        auctionId = UUID.randomUUID();
        productId = UUID.randomUUID();
        skuId = UUID.randomUUID();
        now = Instant.parse("2026-11-13T10:00:00Z");
    }

    private AuctionResponse sampleResponse(InspectionCertificateDto certDto) {
        return new AuctionResponse(
                auctionId,
                productId,
                skuId,
                sellerId,
                "Rolex Daytona",
                "https://image.url/1.png",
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
                AuctionStatus.SCHEDULED,
                null, null, null, null,
                null, null, null, null, null,
                "RES-001",
                Set.of(),
                now,
                now,
                certDto
        );
    }

    @Test
    @DisplayName("POST /api/v1/seller/auctions với inspection_certificate snake_case: truyền qua Command và trả về response")
    void createAuction_withSnakeCaseCertificate_success() throws Exception {
        var certDto = new InspectionCertificateDto(
                "NX-CERT-001",
                "Dr. Watchmaker",
                LocalDate.of(2026, 11, 10),
                "GENUINE_GRADE_A",
                "Bộ máy Calibre 3135 nguyên bản",
                List.of(new InspectionCertificateDto.FindingItemDto("Sai số", "+1s/ngày"))
        );
        when(sellerService.createAuction(eq(sellerId), any())).thenReturn(sampleResponse(certDto));

        String body = """
                {
                  "product_id": "%s",
                  "sku_id": "%s",
                  "starting_price": 10000000,
                  "bid_increment": 500000,
                  "start_time": "%s",
                  "end_time": "%s",
                  "inspection_certificate": {
                    "certificate_code": "NX-CERT-001",
                    "inspector": "Dr. Watchmaker",
                    "inspection_date": "2026-11-10",
                    "status_badge": "GENUINE_GRADE_A",
                    "summary": "Bộ máy Calibre 3135 nguyên bản",
                    "findings": [
                      {"label": "Sai số", "value": "+1s/ngày"}
                    ]
                  }
                }
                """.formatted(productId, skuId, now.plusSeconds(3600), now.plusSeconds(86400));

        mockMvc.perform(post("/api/v1/seller/auctions")
                        .with(jwt().jwt(j -> j.claim("sub", sellerId.toString()))
                                .authorities(new SimpleGrantedAuthority("ROLE_SELLER")))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.inspection_certificate.certificate_code").value("NX-CERT-001"))
                .andExpect(jsonPath("$.data.inspection_certificate.inspector").value("Dr. Watchmaker"))
                .andExpect(jsonPath("$.data.inspection_certificate.status_badge").value("GENUINE_GRADE_A"))
                .andExpect(jsonPath("$.data.inspectionCertificate").doesNotExist());

        ArgumentCaptor<CreateSellerAuctionCommand> captor = ArgumentCaptor.forClass(CreateSellerAuctionCommand.class);
        verify(sellerService).createAuction(eq(sellerId), captor.capture());
        CreateSellerAuctionCommand cmd = captor.getValue();
        assertThat(cmd.inspectionCertificate()).isNotNull();
        assertThat(cmd.inspectionCertificate().certificateCode()).isEqualTo("NX-CERT-001");
        assertThat(cmd.inspectionCertificate().inspector()).isEqualTo("Dr. Watchmaker");
        assertThat(cmd.inspectionCertificate().inspectionDate()).isEqualTo(LocalDate.of(2026, 11, 10));
        assertThat(cmd.inspectionCertificate().findings()).hasSize(1);
    }

    @Test
    @DisplayName("POST /api/v1/seller/auctions với camelCase inspectionCertificate: parse chính xác")
    void createAuction_withCamelCaseCertificate_success() throws Exception {
        var certDto = new InspectionCertificateDto(
                "NX-CAMEL-999",
                "Chuyên gia thẩm định",
                LocalDate.of(2026, 11, 12),
                "VERIFIED",
                "Đạt chuẩn thẩm định",
                List.of()
        );
        when(sellerService.createAuction(eq(sellerId), any())).thenReturn(sampleResponse(certDto));

        String body = """
                {
                  "productId": "%s",
                  "skuId": "%s",
                  "startingPrice": 10000000,
                  "bidIncrement": 500000,
                  "startTime": "%s",
                  "endTime": "%s",
                  "inspectionCertificate": {
                    "certificateCode": "NX-CAMEL-999",
                    "inspector": "Chuyên gia thẩm định",
                    "inspectionDate": "2026-11-12",
                    "statusBadge": "VERIFIED",
                    "summary": "Đạt chuẩn thẩm định"
                  }
                }
                """.formatted(productId, skuId, now.plusSeconds(3600), now.plusSeconds(86400));

        mockMvc.perform(post("/api/v1/seller/auctions")
                        .with(jwt().jwt(j -> j.claim("sub", sellerId.toString()))
                                .authorities(new SimpleGrantedAuthority("ROLE_SELLER")))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.inspection_certificate.certificate_code").value("NX-CAMEL-999"));

        ArgumentCaptor<CreateSellerAuctionCommand> captor = ArgumentCaptor.forClass(CreateSellerAuctionCommand.class);
        verify(sellerService).createAuction(eq(sellerId), captor.capture());
        assertThat(captor.getValue().inspectionCertificate().certificateCode()).isEqualTo("NX-CAMEL-999");
    }

    @Test
    @DisplayName("PUT /api/v1/seller/auctions/{id} có inspection_certificate: truyền vào Update command")
    void updateAuction_withCertificate_success() throws Exception {
        var certDto = new InspectionCertificateDto(
                "NX-UPDATED-001",
                "Chuyên gia Rolex",
                LocalDate.of(2026, 11, 12),
                "AUTHENTIC",
                "Cập nhật kết luận",
                List.of()
        );
        when(sellerService.updateAuction(eq(sellerId), eq(auctionId), any())).thenReturn(sampleResponse(certDto));

        String body = """
                {
                  "starting_price": 12000000,
                  "bid_increment": 1000000,
                  "inspection_certificate": {
                    "certificate_code": "NX-UPDATED-001",
                    "summary": "Cập nhật kết luận"
                  }
                }
                """;

        mockMvc.perform(put("/api/v1/seller/auctions/{id}", auctionId)
                        .with(jwt().jwt(j -> j.claim("sub", sellerId.toString()))
                                .authorities(new SimpleGrantedAuthority("ROLE_SELLER")))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.inspection_certificate.certificate_code").value("NX-UPDATED-001"));

        ArgumentCaptor<UpdateSellerAuctionCommand> captor = ArgumentCaptor.forClass(UpdateSellerAuctionCommand.class);
        verify(sellerService).updateAuction(eq(sellerId), eq(auctionId), captor.capture());
        assertThat(captor.getValue().inspectionCertificate()).isNotNull();
        assertThat(captor.getValue().inspectionCertificate().certificateCode()).isEqualTo("NX-UPDATED-001");
        assertThat(captor.getValue().inspectionCertificate().summary()).isEqualTo("Cập nhật kết luận");
    }

    @Test
    @DisplayName("PUT /api/v1/seller/auctions/{id} không truyền inspection_certificate: command nhận null để không xóa chứng chỉ")
    void updateAuction_withoutCertificate_commandHasNull() throws Exception {
        when(sellerService.updateAuction(eq(sellerId), eq(auctionId), any())).thenReturn(sampleResponse(null));

        String body = """
                {
                  "starting_price": 15000000,
                  "bid_increment": 1000000
                }
                """;

        mockMvc.perform(put("/api/v1/seller/auctions/{id}", auctionId)
                        .with(jwt().jwt(j -> j.claim("sub", sellerId.toString()))
                                .authorities(new SimpleGrantedAuthority("ROLE_SELLER")))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body))
                .andExpect(status().isOk());

        ArgumentCaptor<UpdateSellerAuctionCommand> captor = ArgumentCaptor.forClass(UpdateSellerAuctionCommand.class);
        verify(sellerService).updateAuction(eq(sellerId), eq(auctionId), captor.capture());
        assertThat(captor.getValue().inspectionCertificate()).isNull();
    }

    @Test
    @DisplayName("Validation: POST /api/v1/seller/auctions với certificate_code vượt quá 100 ký tự trả về 400 Bad Request")
    void createAuction_withOversizedCertificateCode_returns400() throws Exception {
        String longCode = "A".repeat(101);
        String body = """
                {
                  "product_id": "%s",
                  "sku_id": "%s",
                  "starting_price": 10000000,
                  "bid_increment": 500000,
                  "start_time": "%s",
                  "end_time": "%s",
                  "inspection_certificate": {
                    "certificate_code": "%s"
                  }
                }
                """.formatted(productId, skuId, now.plusSeconds(3600), now.plusSeconds(86400), longCode);

        mockMvc.perform(post("/api/v1/seller/auctions")
                        .with(jwt().jwt(j -> j.claim("sub", sellerId.toString()))
                                .authorities(new SimpleGrantedAuthority("ROLE_SELLER")))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.success").value(false));
    }

    @Test
    @DisplayName("Validation: POST /api/v1/seller/auctions với finding label bị blank trả về 400 Bad Request")
    void createAuction_withBlankFindingLabel_returns400() throws Exception {
        String body = """
                {
                  "product_id": "%s",
                  "sku_id": "%s",
                  "starting_price": 10000000,
                  "bid_increment": 500000,
                  "start_time": "%s",
                  "end_time": "%s",
                  "inspection_certificate": {
                    "certificate_code": "NX-VALID",
                    "findings": [
                      {"label": "   ", "value": "Valid detail"}
                    ]
                  }
                }
                """.formatted(productId, skuId, now.plusSeconds(3600), now.plusSeconds(86400));

        mockMvc.perform(post("/api/v1/seller/auctions")
                        .with(jwt().jwt(j -> j.claim("sub", sellerId.toString()))
                                .authorities(new SimpleGrantedAuthority("ROLE_SELLER")))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.success").value(false));
    }
}
