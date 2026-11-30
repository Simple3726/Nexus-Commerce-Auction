package com.nexus.commerce.interfaces.rest;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.nexus.commerce.application.dto.request.CreateReviewRequest;
import com.nexus.commerce.application.dto.request.ReplyReviewRequest;
import com.nexus.commerce.application.dto.response.ProductReviewListResponse;
import com.nexus.commerce.application.dto.response.ProductReviewResponse;
import com.nexus.commerce.application.dto.response.ProductReviewSummaryResponse;
import com.nexus.commerce.application.service.ProductReviewApplicationService;
import com.nexus.commerce.infrastructure.security.SecurityConfig;
import com.nexus.common.api.GlobalExceptionHandler;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.test.web.servlet.MockMvc;

import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(ProductReviewController.class)
@Import({SecurityConfig.class, GlobalExceptionHandler.class})
class ProductReviewControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @MockBean
    private ProductReviewApplicationService reviewApplicationService;

    @MockBean
    private JwtDecoder jwtDecoder;

    @Test
    @DisplayName("SELLER gửi phản hồi đánh giá thành công")
    void replyToReview_sellerSuccess() throws Exception {
        UUID sellerId = UUID.randomUUID();
        UUID reviewId = UUID.randomUUID();
        ReplyReviewRequest request = new ReplyReviewRequest("Cảm ơn bạn đã đánh giá tốt!");

        ProductReviewResponse response = ProductReviewResponse.builder()
                .reviewId(reviewId)
                .orderId(UUID.randomUUID())
                .orderItemId(UUID.randomUUID())
                .productId(UUID.randomUUID())
                .sellerId(sellerId)
                .buyerId(UUID.randomUUID())
                .rating(5)
                .comment("Rất đẹp")
                .sellerReply("Cảm ơn bạn đã đánh giá tốt!")
                .sellerRepliedAt(Instant.now())
                .createdAt(Instant.now())
                .build();

        when(reviewApplicationService.replyToReview(eq(sellerId), eq(reviewId), any(ReplyReviewRequest.class)))
                .thenReturn(response);

        mockMvc.perform(post("/api/v1/reviews/{reviewId}/reply", reviewId)
                        .with(jwt().jwt(builder -> builder.claim("sub", sellerId.toString()).claim("role", "SELLER")))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.sellerReply").value("Cảm ơn bạn đã đánh giá tốt!"))
                .andExpect(jsonPath("$.data.sellerRepliedAt").isNotEmpty());
    }

    @Test
    @DisplayName("BUYER gửi phản hồi đánh giá bị từ chối 403")
    void replyToReview_buyerForbidden() throws Exception {
        UUID buyerId = UUID.randomUUID();
        UUID reviewId = UUID.randomUUID();
        ReplyReviewRequest request = new ReplyReviewRequest("Cố tình trả lời");

        mockMvc.perform(post("/api/v1/reviews/{reviewId}/reply", reviewId)
                        .with(jwt().jwt(builder -> builder.claim("sub", buyerId.toString()).claim("role", "BUYER")))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isForbidden());
    }

    @Test
    @DisplayName("Nội dung phản hồi rỗng trả về 400 Bad Request")
    void replyToReview_blankContentBadRequest() throws Exception {
        UUID sellerId = UUID.randomUUID();
        UUID reviewId = UUID.randomUUID();
        ReplyReviewRequest request = new ReplyReviewRequest("   ");

        mockMvc.perform(post("/api/v1/reviews/{reviewId}/reply", reviewId)
                        .with(jwt().jwt(builder -> builder.claim("sub", sellerId.toString()).claim("role", "SELLER")))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isBadRequest());
    }

    @Test
    @DisplayName("BUYER tạo đánh giá thành công")
    void createReview_buyerSuccess() throws Exception {
        UUID buyerId = UUID.randomUUID();
        CreateReviewRequest request = new CreateReviewRequest(
                UUID.randomUUID(), 5, "Hài lòng", List.of()
        );

        ProductReviewResponse response = ProductReviewResponse.builder()
                .reviewId(UUID.randomUUID())
                .rating(5)
                .comment("Hài lòng")
                .buyerId(buyerId)
                .build();

        when(reviewApplicationService.createReview(eq(buyerId), any(CreateReviewRequest.class)))
                .thenReturn(response);

        mockMvc.perform(post("/api/v1/reviews")
                        .with(jwt().jwt(builder -> builder.claim("sub", buyerId.toString()).claim("role", "BUYER")))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.rating").value(5));
    }

    @Test
    @DisplayName("SELLER tạo đánh giá cho sản phẩm đã mua thành công")
    void createReview_sellerSuccess() throws Exception {
        UUID sellerBuyerId = UUID.randomUUID();
        CreateReviewRequest request = new CreateReviewRequest(
                UUID.randomUUID(), 5, "Sản phẩm rất tốt", List.of()
        );

        ProductReviewResponse response = ProductReviewResponse.builder()
                .reviewId(UUID.randomUUID())
                .rating(5)
                .comment("Sản phẩm rất tốt")
                .buyerId(sellerBuyerId)
                .build();

        when(reviewApplicationService.createReview(eq(sellerBuyerId), any(CreateReviewRequest.class)))
                .thenReturn(response);

        mockMvc.perform(post("/api/v1/reviews")
                        .with(jwt().jwt(builder -> builder.claim("sub", sellerBuyerId.toString()).claim("role", "SELLER")))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.rating").value(5));
    }

    @Test
    @DisplayName("SELLER lấy danh sách đánh giá đã gửi của mình thành công")
    void getMyReviews_sellerSuccess() throws Exception {
        UUID sellerBuyerId = UUID.randomUUID();
        ProductReviewListResponse listResponse = ProductReviewListResponse.builder()
                .items(List.of())
                .pagination(ProductReviewListResponse.PaginationDto.builder()
                        .page(1)
                        .limit(10)
                        .total(0)
                        .totalPages(0)
                        .build())
                .build();

        when(reviewApplicationService.getMyReviews(eq(sellerBuyerId), eq(1), eq(10)))
                .thenReturn(listResponse);

        mockMvc.perform(get("/api/v1/reviews/me")
                        .with(jwt().jwt(builder -> builder.claim("sub", sellerBuyerId.toString()).claim("role", "SELLER"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true));
    }

    @Test
    @DisplayName("ADMIN tạo đánh giá bị từ chối 403")
    void createReview_adminForbidden() throws Exception {
        UUID adminId = UUID.randomUUID();
        CreateReviewRequest request = new CreateReviewRequest(
                UUID.randomUUID(), 5, "Không hợp lệ", List.of()
        );

        mockMvc.perform(post("/api/v1/reviews")
                        .with(jwt().jwt(builder -> builder.claim("sub", adminId.toString()).claim("role", "ADMIN")))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.error.code").value("COMMERCE_FORBIDDEN_BUYER_ONLY"));
    }

    @Test
    @DisplayName("ADMIN lấy danh sách đánh giá của mình bị từ chối 403")
    void getMyReviews_adminForbidden() throws Exception {
        UUID adminId = UUID.randomUUID();

        mockMvc.perform(get("/api/v1/reviews/me")
                        .with(jwt().jwt(builder -> builder.claim("sub", adminId.toString()).claim("role", "ADMIN"))))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.error.code").value("COMMERCE_FORBIDDEN_BUYER_ONLY"));
    }

    @Test
    @DisplayName("Lấy danh sách đánh giá sản phẩm công khai")
    void getProductReviews_public() throws Exception {
        UUID productId = UUID.randomUUID();
        ProductReviewListResponse listResponse = ProductReviewListResponse.builder()
                .items(List.of())
                .pagination(ProductReviewListResponse.PaginationDto.builder()
                        .page(1)
                        .limit(10)
                        .total(0)
                        .totalPages(0)
                        .build())
                .build();

        when(reviewApplicationService.getProductReviews(eq(productId), any(), eq(1), eq(10)))
                .thenReturn(listResponse);

        mockMvc.perform(get("/api/v1/products/{productId}/reviews", productId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true));
    }
}
