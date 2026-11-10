-- =====================================================================
-- user_svc :: V11__create_seller_registrations_stores_and_wallets.sql
-- Store Applications, eKYC Verification, Dual-Wallets, VNPay Top-Up & Payouts
-- =====================================================================

-- 1. BẢNG GIAN HÀNG (STORES)
CREATE TABLE IF NOT EXISTS stores (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    seller_id UUID NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
    name VARCHAR(120) NOT NULL,
    slug VARCHAR(150) NOT NULL UNIQUE,
    bio TEXT,
    logo_url TEXT,
    banner_url TEXT,
    contact_email VARCHAR(200),
    contact_phone VARCHAR(20),
    pickup_address VARCHAR(255) NOT NULL,
    pickup_ward VARCHAR(100),
    pickup_district VARCHAR(100),
    pickup_city VARCHAR(100) NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'ACTIVE', -- ACTIVE, SUSPENDED, CLOSED
    rating NUMERIC(3, 2) NOT NULL DEFAULT 5.00,
    total_sales INT NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS ix_stores_slug ON stores(slug);
CREATE INDEX IF NOT EXISTS ix_stores_seller ON stores(seller_id);

-- 2. BẢNG HỒ SƠ ĐĂNG KÝ SELLER & eKYC (SELLER_REGISTRATIONS)
CREATE TABLE IF NOT EXISTS seller_registrations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    
    -- Thông tin Store đăng ký
    store_name VARCHAR(120) NOT NULL,
    store_slug VARCHAR(150) NOT NULL,
    store_bio TEXT,
    store_logo_url TEXT,
    store_banner_url TEXT,
    contact_email VARCHAR(200),
    contact_phone VARCHAR(20),
    pickup_address VARCHAR(255) NOT NULL,
    pickup_city VARCHAR(100) NOT NULL,
    pickup_district VARCHAR(100),
    pickup_ward VARCHAR(100),

    -- Định danh & eKYC cá nhân
    identity_full_name VARCHAR(120) NOT NULL,
    identity_number VARCHAR(20) NOT NULL, -- Số CCCD (12 số)
    identity_issue_date DATE,
    identity_issue_place VARCHAR(150),
    cccd_front_url TEXT NOT NULL,
    cccd_back_url TEXT NOT NULL,
    portrait_url TEXT NOT NULL, -- Ảnh chụp chân dung / selfie kèm CCCD

    -- Pháp nhân & Mã số thuế
    business_type VARCHAR(20) NOT NULL DEFAULT 'INDIVIDUAL', -- INDIVIDUAL, HOUSEHOLD, ENTERPRISE
    tax_code VARCHAR(30) NOT NULL, -- MST
    tax_registered_name VARCHAR(200), -- Tên công ty / NNT theo MST
    tax_registered_address TEXT,
    business_license_url TEXT, -- Ảnh GPĐKKD nếu là Doanh nghiệp / Hộ KD

    -- Thông tin Ngân hàng thụ hưởng đối soát
    bank_code VARCHAR(30) NOT NULL, -- Vd: VCB, TCB, MB
    bank_account_number VARCHAR(50) NOT NULL,
    bank_account_holder VARCHAR(120) NOT NULL,

    -- Trạng thái xét duyệt & Audit
    status VARCHAR(30) NOT NULL DEFAULT 'PENDING_APPROVAL', -- PENDING_APPROVAL, UNDER_REVIEW, APPROVED, REJECTED, CANCELLED
    rejection_reason TEXT,
    admin_note TEXT,
    reviewed_by UUID REFERENCES users(id),
    reviewed_at TIMESTAMPTZ,
    
    -- Cache dữ liệu đối soát VietQR
    vietqr_verified_at TIMESTAMPTZ,
    vietqr_tax_matched BOOLEAN DEFAULT FALSE,
    vietqr_lookup_status VARCHAR(30), -- MATCHED, MISMATCH, NOT_FOUND, RATE_LIMITED
    vietqr_business_name TEXT,
    vietqr_business_address TEXT,

    terms_accepted BOOLEAN NOT NULL DEFAULT TRUE,
    version BIGINT NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS ix_seller_reg_user ON seller_registrations(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS ix_seller_reg_status ON seller_registrations(status, created_at DESC);
CREATE INDEX IF NOT EXISTS ix_seller_reg_tax ON seller_registrations(tax_code);

-- 3. BẢNG VÍ ĐIỆN TỬ (WALLETS - Tách biệt BUYER và SELLER)
CREATE TABLE IF NOT EXISTS wallets (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    store_id UUID REFERENCES stores(id) ON DELETE SET NULL, -- NULL với Ví BUYER, có giá trị với Ví SELLER
    type VARCHAR(20) NOT NULL, -- BUYER, SELLER
    currency VARCHAR(10) NOT NULL DEFAULT 'VND',
    balance NUMERIC(19, 2) NOT NULL DEFAULT 0.00, -- Số dư khả dụng
    hold_balance NUMERIC(19, 2) NOT NULL DEFAULT 0.00, -- Số dư đang đóng băng (chờ rút / ký quỹ / escrow)
    status VARCHAR(20) NOT NULL DEFAULT 'ACTIVE', -- ACTIVE, FROZEN, LOCKED
    version BIGINT NOT NULL DEFAULT 0, -- Optimistic locking
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT uq_wallets_user_type UNIQUE (user_id, type),
    CONSTRAINT chk_wallets_type CHECK (type IN ('BUYER', 'SELLER')),
    CONSTRAINT chk_wallets_balance_non_negative CHECK (balance >= 0),
    CONSTRAINT chk_wallets_hold_non_negative CHECK (hold_balance >= 0)
);

CREATE INDEX IF NOT EXISTS ix_wallets_user ON wallets(user_id);
CREATE INDEX IF NOT EXISTS ix_wallets_store ON wallets(store_id);

-- 4. BẢNG ĐƠN NẠP TIỀN VNPAY (WALLET_TOPUP_PAYMENTS)
CREATE TABLE IF NOT EXISTS wallet_topup_payments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    wallet_id UUID NOT NULL REFERENCES wallets(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    provider VARCHAR(30) NOT NULL DEFAULT 'VNPAY',
    txn_ref VARCHAR(100) NOT NULL UNIQUE, -- Mã tham chiếu gửi sang VNPay (vnp_TxnRef)
    amount NUMERIC(19, 2) NOT NULL,
    currency VARCHAR(10) NOT NULL DEFAULT 'VND',
    bank_code VARCHAR(30),
    payment_url TEXT,
    vnp_transaction_no VARCHAR(100),
    vnp_response_code VARCHAR(20),
    status VARCHAR(20) NOT NULL DEFAULT 'PENDING', -- PENDING, COMPLETED, FAILED, EXPIRED
    paid_at TIMESTAMPTZ,
    expires_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT chk_topup_amount_positive CHECK (amount > 0)
);

CREATE INDEX IF NOT EXISTS ix_topup_user ON wallet_topup_payments(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS ix_topup_txn_ref ON wallet_topup_payments(txn_ref);

-- 5. BẢNG LỊCH SỬ BIẾN ĐỘNG SỐ DƯ VÍ (WALLET_TRANSACTIONS)
CREATE TABLE IF NOT EXISTS wallet_transactions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    wallet_id UUID NOT NULL REFERENCES wallets(id) ON DELETE CASCADE,
    reference_id VARCHAR(100) NOT NULL, -- topup_id, payout_id, order_id
    reference_type VARCHAR(50) NOT NULL, -- TOP_UP, WITHDRAWAL, ORDER_PAYMENT, ESCROW_RELEASE, AUCTION_DEPOSIT, PLATFORM_FEE, REFUND
    amount NUMERIC(19, 2) NOT NULL,
    balance_before NUMERIC(19, 2) NOT NULL,
    balance_after NUMERIC(19, 2) NOT NULL,
    direction VARCHAR(10) NOT NULL, -- CREDIT (+), DEBIT (-)
    status VARCHAR(20) NOT NULL DEFAULT 'COMPLETED', -- PENDING, COMPLETED, FAILED, CANCELLED
    description TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT chk_wallet_tx_direction CHECK (direction IN ('CREDIT', 'DEBIT'))
);

CREATE INDEX IF NOT EXISTS ix_wallet_tx_wallet ON wallet_transactions(wallet_id, created_at DESC);
CREATE INDEX IF NOT EXISTS ix_wallet_tx_ref ON wallet_transactions(reference_id);

-- 6. BẢNG YÊU CẦU RÚT TIỀN (PAYOUT_REQUESTS)
CREATE TABLE IF NOT EXISTS payout_requests (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    wallet_id UUID NOT NULL REFERENCES wallets(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    wallet_type VARCHAR(20) NOT NULL, -- BUYER, SELLER
    amount NUMERIC(19, 2) NOT NULL,
    fee NUMERIC(19, 2) NOT NULL DEFAULT 0.00,
    net_amount NUMERIC(19, 2) NOT NULL,
    bank_code VARCHAR(30) NOT NULL,
    bank_account_number VARCHAR(50) NOT NULL,
    bank_account_holder VARCHAR(120) NOT NULL,
    status VARCHAR(30) NOT NULL DEFAULT 'PENDING', -- PENDING, COMPLETED, REJECTED
    provider_payout_ref VARCHAR(100),
    note TEXT,
    rejection_reason TEXT,
    processed_by UUID REFERENCES users(id),
    processed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT chk_payout_amount_positive CHECK (amount > 0)
);

CREATE INDEX IF NOT EXISTS ix_payout_user ON payout_requests(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS ix_payout_status ON payout_requests(status, created_at DESC);

-- 7. BACKFILL DỮ LIỆU TỰ ĐỘNG CHO CÁC TÀI KHOẢN HIỆN CÓ
-- Tự động tạo Ví BUYER cho tất cả user hiện có trong DB
INSERT INTO wallets (user_id, type, currency, balance, hold_balance, status)
SELECT id, 'BUYER', 'VND', 0.00, 0.00, 'ACTIVE'
FROM users
ON CONFLICT (user_id, type) DO NOTHING;

-- Tự động tạo Ví SELLER cho các tài khoản đang có role = 'SELLER'
INSERT INTO wallets (user_id, type, currency, balance, hold_balance, status)
SELECT id, 'SELLER', 'VND', 0.00, 0.00, 'ACTIVE'
FROM users
WHERE role = 'SELLER'
ON CONFLICT (user_id, type) DO NOTHING;

