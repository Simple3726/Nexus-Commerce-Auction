-- ============================================================================
-- Flyway Migration V13: Add Seller Reply To Product Reviews
-- Schema: commerce_svc
-- ============================================================================
SET search_path TO commerce_svc, public;

ALTER TABLE product_reviews
    ADD COLUMN IF NOT EXISTS seller_reply TEXT,
    ADD COLUMN IF NOT EXISTS seller_replied_at TIMESTAMPTZ;

COMMENT ON COLUMN product_reviews.seller_reply IS 'Nội dung phản hồi của người bán đối với đánh giá';
COMMENT ON COLUMN product_reviews.seller_replied_at IS 'Thời điểm người bán gửi/cập nhật phản hồi';
