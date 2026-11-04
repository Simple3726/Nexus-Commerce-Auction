SET search_path TO user_svc;

-- =====================================================================
-- user_svc :: V10__create_user_payment_methods_table
-- User Payment & Payout Methods (Bank Account / VietQR for Refunds & Escrow Payouts)
-- =====================================================================

CREATE TABLE IF NOT EXISTS user_payment_methods (
    id                  UUID           PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id             UUID           NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    payment_type        VARCHAR(30)    NOT NULL DEFAULT 'BANK_ACCOUNT',
    label               VARCHAR(80)    NOT NULL DEFAULT 'Tài khoản chính',
    bank_code           VARCHAR(30)    NOT NULL,
    bank_name           VARCHAR(150)   NOT NULL,
    account_number      VARCHAR(50)    NOT NULL,
    account_holder_name VARCHAR(120)   NOT NULL,
    branch_name         VARCHAR(150),
    is_default          BOOLEAN        NOT NULL DEFAULT FALSE,
    is_verified         BOOLEAN        NOT NULL DEFAULT TRUE,
    created_at          TIMESTAMPTZ    NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ    NOT NULL DEFAULT NOW(),

    CONSTRAINT chk_user_payment_type CHECK (payment_type IN ('BANK_ACCOUNT', 'CREDIT_CARD', 'E_WALLET'))
);

CREATE INDEX IF NOT EXISTS idx_user_payment_methods_user_id
    ON user_payment_methods (user_id, is_default DESC, created_at DESC);

-- Đảm bảo mỗi user chỉ có tối đa 1 tài khoản thanh toán mặc định (is_default = TRUE)
CREATE UNIQUE INDEX IF NOT EXISTS uq_user_payment_methods_one_default_per_user
    ON user_payment_methods (user_id)
    WHERE is_default = TRUE;

COMMENT ON TABLE  user_payment_methods IS 'Danh sách tài khoản ngân hàng / VietQR của người dùng phục vụ hoàn cọc đấu giá và giải ngân Seller';
COMMENT ON COLUMN user_payment_methods.bank_code IS 'Mã ngân hàng chuẩn VietQR / NAPAS (VD: VCB, TCB, MB, ACB, BIDV, ICB)';
COMMENT ON COLUMN user_payment_methods.account_holder_name IS 'Tên chủ tài khoản in hoa không dấu';

