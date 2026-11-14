package com.nexus.auction.interfaces.rest;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyBoolean;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.nexus.auction.application.dto.AuctionInquiryResponse;
import com.nexus.auction.application.dto.PageResponse;
import com.nexus.auction.application.port.in.AuctionInquiryUseCase;
import com.nexus.auction.domain.model.InquiryStatus;
import com.nexus.auction.infrastructure.config.SecurityConfig;
import com.nexus.common.api.GlobalExceptionHandler;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.context.annotation.Import;
import org.springframework.data.domain.Pageable;
import org.springframework.http.MediaType;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.test.web.servlet.MockMvc;

@WebMvcTest(AuctionInquiryController.class)
@Import({SecurityConfig.class, GlobalExceptionHandler.class})
class AuctionInquiryControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @MockBean
    private AuctionInquiryUseCase inquiryUseCase;

    @MockBean
    private JwtDecoder jwtDecoder;

    private UUID auctionId;
    private UUID inquiryId;
    private UUID buyerId;
    private UUID sellerId;
    private UUID adminId;
    private Instant now;

    @BeforeEach
    void setUp() {
        auctionId = UUID.randomUUID();
        inquiryId = UUID.randomUUID();
        buyerId = UUID.randomUUID();
        sellerId = UUID.randomUUID();
        adminId = UUID.randomUUID();
        now = Instant.parse("2026-11-13T10:00:00Z");
    }

    // =========================================================================
    // 1. GET /api/v1/auctions/{auctionId}/inquiries (Public Access)
    // =========================================================================

    @Test
    @DisplayName("GET /api/v1/auctions/{auctionId}/inquiries: Khách vãng lai (Anonymous) truy cập thành công 200 OK")
    void getInquiries_anonymous_success200() throws Exception {
        AuctionInquiryResponse item = new AuctionInquiryResponse(
                inquiryId,
                auctionId,
                "Có kiểm định chưa?",
                "Đã kiểm định đầy đủ.",
                InquiryStatus.ANSWERED,
                "B***1",
                now.plusSeconds(100),
                now,
                now.plusSeconds(100)
        );

        when(inquiryUseCase.listInquiries(eq(auctionId), eq(null), eq(false), eq(null), any(Pageable.class)))
                .thenReturn(new PageResponse<>(List.of(item), 1, 20, 1, 1, false));

        mockMvc.perform(get("/api/v1/auctions/{auctionId}/inquiries", auctionId)
                        .contentType(MediaType.APPLICATION_JSON))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.items[0].id").value(inquiryId.toString()))
                .andExpect(jsonPath("$.data.items[0].question").value("Có kiểm định chưa?"))
                .andExpect(jsonPath("$.data.items[0].message").value("Có kiểm định chưa?"))
                .andExpect(jsonPath("$.data.items[0].masked_sender").value("B***1"))
                .andExpect(jsonPath("$.data.items[0].masked_sender_name").value("B***1"))
                .andExpect(jsonPath("$.data.items[0].status").value("ANSWERED"));
    }

    @Test
    @DisplayName("GET /api/v1/auctions/{auctionId}/inquiries?status=PENDING: lọc theo status")
    void getInquiries_withStatusFilter_success200() throws Exception {
        when(inquiryUseCase.listInquiries(eq(auctionId), eq(null), eq(false), eq(InquiryStatus.PENDING), any(Pageable.class)))
                .thenReturn(new PageResponse<>(List.of(), 1, 20, 0, 0, false));

        mockMvc.perform(get("/api/v1/auctions/{auctionId}/inquiries", auctionId)
                        .param("status", "PENDING")
                        .contentType(MediaType.APPLICATION_JSON))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.items").isEmpty());
    }

    // =========================================================================
    // 2. POST /api/v1/auctions/{auctionId}/inquiries (Buyer Create Inquiry)
    // =========================================================================

    @Test
    @DisplayName("POST /api/v1/auctions/{auctionId}/inquiries: Chưa đăng nhập -> 401 Unauthorized")
    void createInquiry_anonymous_returns401() throws Exception {
        String json = """
                {
                    "message": "Có đầy đủ phụ kiện không?"
                }
                """;

        mockMvc.perform(post("/api/v1/auctions/{auctionId}/inquiries", auctionId)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json))
                .andExpect(status().isUnauthorized());
    }

    @Test
    @DisplayName("POST /api/v1/auctions/{auctionId}/inquiries: Đã đăng nhập gửi message -> 201 Created")
    void createInquiry_authenticated_withMessage_returns201() throws Exception {
        AuctionInquiryResponse response = new AuctionInquiryResponse(
                inquiryId,
                auctionId,
                "Có bảo hành chính hãng không?",
                null,
                InquiryStatus.PENDING,
                "B***2",
                null,
                now,
                now
        );

        when(inquiryUseCase.createInquiry(eq(auctionId), eq(buyerId), eq("Có bảo hành chính hãng không?")))
                .thenReturn(response);

        String json = """
                {
                    "message": "Có bảo hành chính hãng không?"
                }
                """;

        mockMvc.perform(post("/api/v1/auctions/{auctionId}/inquiries", auctionId)
                        .with(jwt().jwt(j -> j.subject(buyerId.toString()).claim("role", "BUYER"))
                                .authorities(new SimpleGrantedAuthority("ROLE_BUYER")))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.id").value(inquiryId.toString()))
                .andExpect(jsonPath("$.data.question").value("Có bảo hành chính hãng không?"))
                .andExpect(jsonPath("$.data.message").value("Có bảo hành chính hãng không?"))
                .andExpect(jsonPath("$.data.masked_sender_name").value("B***2"))
                .andExpect(jsonPath("$.data.status").value("PENDING"));
    }

    @Test
    @DisplayName("POST /api/v1/auctions/{auctionId}/inquiries: Nhận trường question qua alias -> 201 Created")
    void createInquiry_withQuestionAlias_returns201() throws Exception {
        AuctionInquiryResponse response = new AuctionInquiryResponse(
                inquiryId,
                auctionId,
                "Câu hỏi qua alias question",
                null,
                InquiryStatus.PENDING,
                "B***3",
                null,
                now,
                now
        );

        when(inquiryUseCase.createInquiry(eq(auctionId), eq(buyerId), eq("Câu hỏi qua alias question")))
                .thenReturn(response);

        String json = """
                {
                    "question": "Câu hỏi qua alias question"
                }
                """;

        mockMvc.perform(post("/api/v1/auctions/{auctionId}/inquiries", auctionId)
                        .with(jwt().jwt(j -> j.subject(buyerId.toString()).claim("role", "BUYER"))
                                .authorities(new SimpleGrantedAuthority("ROLE_BUYER")))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.question").value("Câu hỏi qua alias question"));
    }

    @Test
    @DisplayName("POST /api/v1/auctions/{auctionId}/inquiries: Nội dung trống -> 400 Bad Request")
    void createInquiry_blankMessage_returns400() throws Exception {
        String json = """
                {
                    "message": "   "
                }
                """;

        mockMvc.perform(post("/api/v1/auctions/{auctionId}/inquiries", auctionId)
                        .with(jwt().jwt(j -> j.subject(buyerId.toString()).claim("role", "BUYER"))
                                .authorities(new SimpleGrantedAuthority("ROLE_BUYER")))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json))
                .andExpect(status().isBadRequest());
    }

    @Test
    @DisplayName("POST /api/v1/auctions/{auctionId}/inquiries: Vượt quá 1000 ký tự -> 400 Bad Request")
    void createInquiry_oversizedMessage_returns400() throws Exception {
        String longMessage = "M".repeat(1001);
        String json = "{\"message\": \"" + longMessage + "\"}";

        mockMvc.perform(post("/api/v1/auctions/{auctionId}/inquiries", auctionId)
                        .with(jwt().jwt(j -> j.subject(buyerId.toString()).claim("role", "BUYER"))
                                .authorities(new SimpleGrantedAuthority("ROLE_BUYER")))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json))
                .andExpect(status().isBadRequest());
    }

    // =========================================================================
    // 3. PATCH /api/v1/auctions/{auctionId}/inquiries/{inquiryId}/answer (Answer)
    // =========================================================================

    @Test
    @DisplayName("PATCH .../answer: Role BUYER cố trả lời -> 403 Forbidden")
    void answerInquiry_buyerRole_returns403() throws Exception {
        String json = """
                {
                    "answer": "Buyer không có quyền trả lời"
                }
                """;

        mockMvc.perform(patch("/api/v1/auctions/{auctionId}/inquiries/{inquiryId}/answer", auctionId, inquiryId)
                        .with(jwt().jwt(j -> j.subject(buyerId.toString()).claim("role", "BUYER"))
                                .authorities(new SimpleGrantedAuthority("ROLE_BUYER")))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json))
                .andExpect(status().isForbidden());
    }

    @Test
    @DisplayName("PATCH .../answer: Role SELLER trả lời thành công -> 200 OK")
    void answerInquiry_sellerRole_patch_returns200() throws Exception {
        AuctionInquiryResponse response = new AuctionInquiryResponse(
                inquiryId,
                auctionId,
                "Có giấy khai sinh đồng hồ không?",
                "Có đầy đủ Extract from the Archives.",
                InquiryStatus.ANSWERED,
                "B***1",
                now.plusSeconds(30),
                now,
                now.plusSeconds(30)
        );

        when(inquiryUseCase.answerInquiry(eq(auctionId), eq(inquiryId), eq(sellerId), eq("Có đầy đủ Extract from the Archives.")))
                .thenReturn(response);

        String json = """
                {
                    "answer": "Có đầy đủ Extract from the Archives."
                }
                """;

        mockMvc.perform(patch("/api/v1/auctions/{auctionId}/inquiries/{inquiryId}/answer", auctionId, inquiryId)
                        .with(jwt().jwt(j -> j.subject(sellerId.toString()).claim("role", "SELLER"))
                                .authorities(new SimpleGrantedAuthority("ROLE_SELLER")))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.status").value("ANSWERED"))
                .andExpect(jsonPath("$.data.answer").value("Có đầy đủ Extract from the Archives."));
    }

    @Test
    @DisplayName("PATCH .../answer: Role ADMIN đơn thuần không có ROLE_SELLER bị từ chối -> 403 Forbidden")
    void answerInquiry_adminRole_withoutSellerRole_returns403() throws Exception {
        String json = """
                {
                    "answer": "Admin không thể tự ý trả lời thay Seller"
                }
                """;

        mockMvc.perform(patch("/api/v1/auctions/{auctionId}/inquiries/{inquiryId}/answer", auctionId, inquiryId)
                        .with(jwt().jwt(j -> j.subject(adminId.toString()).claim("role", "ADMIN"))
                                .authorities(new SimpleGrantedAuthority("ROLE_ADMIN")))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json))
                .andExpect(status().isForbidden());
    }

    @Test
    @DisplayName("PATCH .../answer: Câu trả lời rỗng -> 400 Bad Request")
    void answerInquiry_blankAnswer_returns400() throws Exception {
        String json = """
                {
                    "answer": "   "
                }
                """;

        mockMvc.perform(patch("/api/v1/auctions/{auctionId}/inquiries/{inquiryId}/answer", auctionId, inquiryId)
                        .with(jwt().jwt(j -> j.subject(sellerId.toString()).claim("role", "SELLER"))
                                .authorities(new SimpleGrantedAuthority("ROLE_SELLER")))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json))
                .andExpect(status().isBadRequest());
    }
}
