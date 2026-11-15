# Plan: Tích hợp API Seller Trả Lời Đánh Giá Sản Phẩm

> **Ghi chú:** Frontend (`frontend/src/components/seller/products/ProductReviewsDetailModal.jsx` và `frontend/src/api/reviews.js`) đã có sẵn UI và hàm `replyToProductReview` gọi `POST /api/v1/reviews/{reviewId}/reply` (hiện đang fallback `localStorage`). Plan này mô tả phần Database + Backend API tại `commerce-service` và đồng bộ với Frontend.

---

## 1. Database Migration (`commerce-service`)

- Tạo file migration Flyway mới:
  `services/commerce-service/src/main/resources/db/migration/V11__add_seller_reply_to_product_reviews.sql`
- Thêm 2 cột vào bảng `commerce_svc.product_reviews`:
  - `seller_reply TEXT`
  - `seller_replied_at TIMESTAMPTZ`
- Ví dụ SQL:

```sql
SET search_path TO commerce_svc, public;

ALTER TABLE product_reviews
    ADD COLUMN IF NOT EXISTS seller_reply TEXT,
    ADD COLUMN IF NOT EXISTS seller_replied_at TIMESTAMPTZ;

COMMENT ON COLUMN product_reviews.seller_reply IS 'Nội dung phản hồi của người bán đối với đánh giá';
COMMENT ON COLUMN product_reviews.seller_replied_at IS 'Thời điểm người bán gửi/cập nhật phản hồi';
```

---

## 2. Domain & Persistence (`commerce-service`)

- **`services/commerce-service/src/main/java/com/nexus/commerce/domain/model/ProductReview.java`**
  - Thêm field `sellerReply` (`String`) và `sellerRepliedAt` (`Instant`).
  - Thêm domain method `replyBySeller(UUID actingSellerId, String replyText)`:
    - Kiểm tra `actingSellerId` phải trùng với `this.sellerId` (nếu không khớp ném `BusinessException`).
    - Validate nội dung không rỗng và độ dài tối đa (`<= 2000` ký tự).
    - Cập nhật `this.sellerReply = replyText.trim()` và `this.sellerRepliedAt = Instant.now()`.
- **`ProductReviewJpaEntity.java`** & **`ProductReviewRepositoryAdapter.java`**
  - Map 2 cột `seller_reply` và `seller_replied_at` giữa JPA Entity và Domain Model.
- **`ProductReviewRepository.java`** & **`ProductReviewSpringDataRepository.java`**
  - Đảm bảo có `findById(UUID reviewId)` và `save(ProductReview)` để cập nhật phản hồi.
- **`CommerceErrorCode.java`**
  - Bổ sung các mã lỗi (nếu chưa có):
    - `REVIEW_NOT_FOUND`
    - `FORBIDDEN_SELLER_ONLY`
    - `REVIEW_NOT_SELLER_OWNER`
    - `REVIEW_REPLY_EMPTY`
    - `REVIEW_REPLY_TOO_LONG`

---

## 3. Application Service, DTO & REST API (`commerce-service`)

- **Request DTO mới:** `ReplyReviewRequest.java`
  - `@NotBlank` và `@Size(max = 2000)` cho field `String reply`.
- **Response DTO:** `ProductReviewResponse.java`
  - Bổ sung `String sellerReply` và `Instant sellerRepliedAt` để cả `GET /api/v1/products/{productId}/reviews`, `GET /api/v1/reviews/me` và API reply đều trả về đầy đủ.
- **`ProductReviewApplicationService.java`**
  - Thêm `@Transactional public ProductReviewResponse replyToReview(UUID sellerId, UUID reviewId, ReplyReviewRequest request)`:
    - Tìm review theo `reviewId` -> gọi `review.replyBySeller(sellerId, request.reply())` -> lưu qua `reviewRepository.save(review)` -> trả về `ProductReviewResponse`.
- **`ProductReviewController.java`**
  - Thêm endpoint:
    - `POST /api/v1/reviews/{reviewId}/reply`
  - Kiểm tra role `SELLER` (qua JWT `CurrentUser.isSeller(auth)` hoặc `X-User-Role`), lấy `sellerId = resolveUserId(...)`.
  - Trả về `ApiResponse.ok("Phản hồi đánh giá thành công", response, traceId())`.
- **API Gateway / Security Config**
  - Kiểm tra route `/api/v1/reviews/**` đã định tuyến tới `commerce-service` và cho phép method `POST` với role `SELLER`.

---

## 4. Đồng bộ Frontend

- **`frontend/src/api/reviews.js`**
  - `mapBackendReviewToUi` đã đọc `review.sellerReply` và `review.sellerRepliedAt` -> tự động hiển thị dữ liệu thật từ DB trên cả Seller (`ProductReviewsDetailModal.jsx`) và Buyer (`ProductBuyerReviews.jsx`).
  - `replyToProductReview(reviewId, reply)` đã gọi `POST /api/v1/reviews/{reviewId}/reply` với payload `{ reply }`. Sau khi backend hoàn thiện, có thể giữ hoặc gỡ bỏ fallback `localStorage` tùy nhu cầu.

---

## 5. Kiểm thử (Verification)

1. **Backend (`services/commerce-service`):**
   - Viết unit/integration test cho `ProductReview.replyBySeller`, `ProductReviewApplicationService.replyToReview` (thành công, sai seller, review không tồn tại, nội dung rỗng/quá dài) và `ProductReviewController`.
   - Chạy `mvn test` trong `services/commerce-service`.
2. **Frontend (`frontend`):**
   - Chạy `npm --prefix frontend test -- --run` cho các test review.
   - Chạy `npm --prefix frontend run build`.

