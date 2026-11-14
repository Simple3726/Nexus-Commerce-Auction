-- =====================================================================
-- auction_svc :: V5__auction_optional_settings
-- Hỗ trợ các thiết lập nâng cao cho phiên đấu giá:
-- 1. Buy Now (Giá mua ngay / chốt bán tức thì khi có lượt đặt giá >= buy_now_price)
-- 2. Reserve Price (Giá sàn bảo đảm để phiên thành công khi kết thúc)
-- 3. Deposit (Yêu cầu đặt cọc cố định < 50% giá khởi điểm để tham gia đấu giá)
-- 4. Bảng auction_deposits ghi nhận các giao dịch cọc ví ký quỹ (Escrow)
-- =====================================================================

SET search_path TO auction_svc;

-- 1. Bổ sung các cột tùy chọn vào bảng auctions
ALTER TABLE auctions ADD COLUMN IF NOT EXISTS buy_now_price NUMERIC(19, 2);
ALTER TABLE auctions ADD COLUMN IF NOT EXISTS reserve_price NUMERIC(19, 2);
ALTER TABLE auctions ADD COLUMN IF NOT EXISTS deposit_required BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE auctions ADD COLUMN IF NOT EXISTS deposit_amount NUMERIC(19, 2);
ALTER TABLE auctions ADD COLUMN IF NOT EXISTS ended_by_buy_now BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE auctions ADD COLUMN IF NOT EXISTS fail_reason VARCHAR(50);

-- Ràng buộc kiểm tra tính hợp lệ cơ bản
ALTER TABLE auctions DROP CONSTRAINT IF EXISTS ck_auctions_buy_now_price;
ALTER TABLE auctions ADD CONSTRAINT ck_auctions_buy_now_price
    CHECK (buy_now_price IS NULL OR buy_now_price > starting_price);

ALTER TABLE auctions DROP CONSTRAINT IF EXISTS ck_auctions_reserve_price;
ALTER TABLE auctions ADD CONSTRAINT ck_auctions_reserve_price
    CHECK (reserve_price IS NULL OR reserve_price >= starting_price);

ALTER TABLE auctions DROP CONSTRAINT IF EXISTS ck_auctions_deposit_amount;
ALTER TABLE auctions ADD CONSTRAINT ck_auctions_deposit_amount
    CHECK (deposit_amount IS NULL OR deposit_amount > 0);

-- 2. Tạo bảng lưu trữ trạng thái tiền cọc của người tham gia đấu giá
CREATE TABLE IF NOT EXISTS auction_deposits (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    auction_id UUID NOT NULL REFERENCES auctions(id) ON DELETE CASCADE,
    bidder_id UUID NOT NULL,
    amount NUMERIC(19, 2) NOT NULL,
    status VARCHAR(30) NOT NULL DEFAULT 'HELD', -- 'HELD', 'REFUNDED', 'FORFEITED'
    wallet_tx_id UUID,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT ck_auction_deposits_amount CHECK (amount > 0),
    CONSTRAINT uq_auction_deposits_bidder UNIQUE (auction_id, bidder_id)
);

CREATE INDEX IF NOT EXISTS ix_auction_deposits_bidder ON auction_deposits (bidder_id, status);
CREATE INDEX IF NOT EXISTS ix_auction_deposits_auction ON auction_deposits (auction_id, status);
