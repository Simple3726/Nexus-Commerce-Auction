-- ============================================================================
-- Flyway Migration V10: Create Product Reviews Table
-- Schema: commerce_svc
-- ============================================================================
SET search_path TO commerce_svc, public;

CREATE TABLE IF NOT EXISTS product_reviews (
    review_id       UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    order_id        UUID NOT NULL REFERENCES orders(order_id) ON DELETE CASCADE,
    order_item_id   UUID NOT NULL UNIQUE REFERENCES order_item(order_item_id) ON DELETE CASCADE,
    product_id      UUID NOT NULL,
    sku_id          UUID,
    seller_id       UUID NOT NULL,
    buyer_id        UUID NOT NULL,
    rating          SMALLINT NOT NULL CHECK (rating >= 1 AND rating <= 5),
    comment         TEXT,
    image_urls      JSONB DEFAULT '[]'::jsonb,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

COMMENT ON TABLE product_reviews IS 'Đánh giá sản phẩm sau khi đơn hàng được giao thành công';
COMMENT ON COLUMN product_reviews.review_id IS 'Khóa chính đánh giá';
COMMENT ON COLUMN product_reviews.order_id IS 'ID đơn hàng liên kết';
COMMENT ON COLUMN product_reviews.order_item_id IS 'ID chi tiết đơn hàng được đánh giá (1 item chỉ được review 1 lần)';
COMMENT ON COLUMN product_reviews.product_id IS 'ID sản phẩm (tham chiếu catalog-service)';
COMMENT ON COLUMN product_reviews.sku_id IS 'ID phân loại SKU nếu có';
COMMENT ON COLUMN product_reviews.seller_id IS 'ID người bán';
COMMENT ON COLUMN product_reviews.buyer_id IS 'ID người mua / người đánh giá';
COMMENT ON COLUMN product_reviews.rating IS 'Điểm đánh giá từ 1 đến 5 sao';
COMMENT ON COLUMN product_reviews.comment IS 'Nội dung nhận xét';
COMMENT ON COLUMN product_reviews.image_urls IS 'Danh sách URL hình ảnh đính kèm (tối đa 5 ảnh)';
COMMENT ON COLUMN product_reviews.created_at IS 'Thời điểm tạo đánh giá';

CREATE INDEX IF NOT EXISTS idx_product_reviews_product_created
    ON product_reviews (product_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_product_reviews_product_rating
    ON product_reviews (product_id, rating);

CREATE INDEX IF NOT EXISTS idx_product_reviews_buyer
    ON product_reviews (buyer_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_product_reviews_seller
    ON product_reviews (seller_id, created_at DESC);
