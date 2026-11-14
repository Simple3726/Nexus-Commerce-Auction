SET search_path TO commerce_svc;

-- =====================================================================
-- commerce_svc :: V4__create_real_estate_tables_and_seed_data
-- Real Estate Buyer Offers, Deposits (VNPAY Sandbox Payment Order) & Transactions
-- =====================================================================

-- 1. Bảng đề nghị mua bất động sản (Property Offers)
CREATE TABLE IF NOT EXISTS re_property_offer (
    offer_id              VARCHAR(50)   PRIMARY KEY,
    property_id           VARCHAR(50)   NOT NULL,
    property_title        VARCHAR(255)  NOT NULL,
    listed_price          NUMERIC(19,2) NOT NULL,
    buyer_id              UUID          NOT NULL,
    seller_id             UUID,
    seller_name           VARCHAR(255),
    current_offered_price NUMERIC(19,2) NOT NULL,
    last_counter_price    NUMERIC(19,2),
    final_agreed_price    NUMERIC(19,2),
    payment_plan          VARCHAR(50)   DEFAULT 'INSTALLMENT',
    contingencies         TEXT,
    valid_until           DATE,
    status                VARCHAR(30)   NOT NULL DEFAULT 'PENDING_SELLER',
    created_at            TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
    updated_at            TIMESTAMPTZ   NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS ix_re_offer_buyer ON re_property_offer (buyer_id, updated_at DESC);
CREATE INDEX IF NOT EXISTS ix_re_offer_status ON re_property_offer (status, updated_at DESC);

-- 2. Bảng lịch sử thương lượng đề nghị mua (Negotiation Logs)
CREATE TABLE IF NOT EXISTS re_offer_negotiation_log (
    log_id         UUID          PRIMARY KEY DEFAULT gen_random_uuid(),
    offer_id       VARCHAR(50)   NOT NULL REFERENCES re_property_offer(offer_id) ON DELETE CASCADE,
    actor_role     VARCHAR(20)   NOT NULL,
    proposed_price NUMERIC(19,2) NOT NULL,
    message        TEXT,
    created_at     TIMESTAMPTZ   NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS ix_re_negotiation_log_offer ON re_offer_negotiation_log (offer_id, created_at ASC);

-- 3. Bảng đặt cọc bất động sản & Đơn thanh toán VNPAY Sandbox (Property Deposits)
CREATE TABLE IF NOT EXISTS re_property_deposit (
    deposit_id      VARCHAR(50)   PRIMARY KEY,
    offer_id        VARCHAR(50)   REFERENCES re_property_offer(offer_id),
    property_id     VARCHAR(50)   NOT NULL,
    property_title  VARCHAR(255)  NOT NULL,
    buyer_id        UUID          NOT NULL,
    agreed_price    NUMERIC(19,2) NOT NULL,
    deposit_amount  NUMERIC(19,2) NOT NULL,
    payment_method  VARCHAR(30)   NOT NULL DEFAULT 'VNPAY',
    order_id        UUID,
    payment_id      UUID,
    transfer_code   VARCHAR(100),
    payment_url     TEXT,
    agreed_terms    BOOLEAN       NOT NULL DEFAULT TRUE,
    status          VARCHAR(30)   NOT NULL DEFAULT 'AWAITING_PAYMENT',
    transaction_ref VARCHAR(100),
    receipt_qr_url  TEXT,
    transaction_id  VARCHAR(50),
    expires_at      TIMESTAMPTZ,
    paid_at         TIMESTAMPTZ,
    created_at      TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ   NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS ix_re_deposit_buyer ON re_property_deposit (buyer_id, created_at DESC);
CREATE INDEX IF NOT EXISTS ix_re_deposit_status ON re_property_deposit (status);

-- 4. Bảng giao dịch bất động sản (Property Transactions)
CREATE TABLE IF NOT EXISTS re_property_transaction (
    transaction_id VARCHAR(50)   PRIMARY KEY,
    deposit_id     VARCHAR(50)   REFERENCES re_property_deposit(deposit_id),
    offer_id       VARCHAR(50)   REFERENCES re_property_offer(offer_id),
    property_id    VARCHAR(50)   NOT NULL,
    property_title VARCHAR(255)  NOT NULL,
    legal_status   VARCHAR(100)  NOT NULL DEFAULT 'Sổ hồng riêng',
    total_value    NUMERIC(19,2) NOT NULL,
    deposit_paid   NUMERIC(19,2) NOT NULL,
    current_stage  VARCHAR(30)   NOT NULL DEFAULT 'CONTRACT_SIGNING',
    buyer_id       UUID          NOT NULL,
    buyer_name     VARCHAR(255)  NOT NULL DEFAULT 'Nguyễn Văn A',
    seller_id      UUID,
    seller_name    VARCHAR(255)  NOT NULL DEFAULT 'Công ty BĐS Nam Phát',
    created_at     TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
    updated_at     TIMESTAMPTZ   NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS ix_re_tx_buyer ON re_property_transaction (buyer_id, updated_at DESC);
CREATE INDEX IF NOT EXISTS ix_re_tx_stage ON re_property_transaction (current_stage);

-- 5. Bảng hồ sơ pháp lý & ký số hợp đồng (Transaction Documents)
CREATE TABLE IF NOT EXISTS re_transaction_document (
    doc_id              VARCHAR(50)  PRIMARY KEY,
    transaction_id      VARCHAR(50)  NOT NULL REFERENCES re_property_transaction(transaction_id) ON DELETE CASCADE,
    title               VARCHAR(255) NOT NULL,
    doc_type            VARCHAR(50)  NOT NULL,
    file_url            TEXT,
    verification_status VARCHAR(30)  NOT NULL DEFAULT 'PENDING_REVIEW',
    is_signed_by_buyer  BOOLEAN      NOT NULL DEFAULT FALSE,
    is_signed_by_seller BOOLEAN      NOT NULL DEFAULT FALSE,
    signature_hash      VARCHAR(255),
    certificate_id      VARCHAR(100),
    signed_at           TIMESTAMPTZ,
    uploaded_at         TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS ix_re_doc_tx ON re_transaction_document (transaction_id, uploaded_at ASC);

-- =====================================================================
-- Seed Data khớp đặc tả API (off-301, dep-401, trx-901, doc-701, doc-702)
-- =====================================================================

INSERT INTO re_property_offer (
    offer_id, property_id, property_title, listed_price,
    buyer_id, seller_id, seller_name,
    current_offered_price, last_counter_price, final_agreed_price,
    payment_plan, contingencies, valid_until, status, created_at, updated_at
) VALUES (
    'off-301', 'prop-101', 'Căn hộ 2PN Vinhomes', 4500000000,
    '11111111-1111-4111-8111-111111111111', '33333333-3333-4333-8333-333333333333', 'Công ty BĐS Nam Phát',
    4350000000, 4420000000, NULL,
    'INSTALLMENT', 'Bao phí sang tên', '2026-11-07', 'COUNTERED',
    '2026-11-01T10:00:00Z', '2026-11-02T09:30:00Z'
) ON CONFLICT (offer_id) DO NOTHING;

INSERT INTO re_offer_negotiation_log (
    log_id, offer_id, actor_role, proposed_price, message, created_at
) VALUES
    ('a0000001-0000-4000-8000-000000000001', 'off-301', 'BUYER', 4350000000, 'Thanh toán nhanh', '2026-11-01T10:00:00Z'),
    ('a0000002-0000-4000-8000-000000000002', 'off-301', 'SELLER', 4420000000, 'Bớt tối đa 80tr', '2026-11-02T09:30:00Z')
ON CONFLICT (log_id) DO NOTHING;

INSERT INTO re_property_deposit (
    deposit_id, offer_id, property_id, property_title,
    buyer_id, agreed_price, deposit_amount, payment_method,
    transfer_code, agreed_terms, status, transaction_ref,
    receipt_qr_url, transaction_id, paid_at, created_at, updated_at
) VALUES (
    'dep-401', 'off-301', 'prop-101', 'Căn hộ 2PN Vinhomes',
    '11111111-1111-4111-8111-111111111111', 4420000000, 100000000, 'QR_PAY',
    'NEXUS DEP401', TRUE, 'ESCROW_HELD', 'TXN-849201',
    'https://cdn.nexus.vn/qr/receipt-dep-401.png', 'trx-901',
    '2026-11-02T14:05:00Z', '2026-11-02T13:55:00Z', '2026-11-02T14:05:00Z'
) ON CONFLICT (deposit_id) DO NOTHING;

INSERT INTO re_property_transaction (
    transaction_id, deposit_id, offer_id, property_id, property_title,
    legal_status, total_value, deposit_paid, current_stage,
    buyer_id, buyer_name, seller_id, seller_name, created_at, updated_at
) VALUES (
    'trx-901', 'dep-401', 'off-301', 'prop-101', 'Căn hộ 2PN Vinhomes',
    'Sổ hồng riêng', 4420000000, 100000000, 'CONTRACT_SIGNING',
    '11111111-1111-4111-8111-111111111111', 'Nguyễn Văn A',
    '33333333-3333-4333-8333-333333333333', 'Công ty BĐS Nam Phát',
    '2026-11-02T14:05:00Z', '2026-11-02T15:00:00Z'
) ON CONFLICT (transaction_id) DO NOTHING;

INSERT INTO re_transaction_document (
    doc_id, transaction_id, title, doc_type, file_url,
    verification_status, is_signed_by_buyer, is_signed_by_seller,
    signature_hash, certificate_id, signed_at, uploaded_at
) VALUES
    (
        'doc-701', 'trx-901', 'Hợp đồng đặt cọc BĐS', 'DEPOSIT_AGREEMENT',
        'https://cdn.nexus.vn/docs/hd-coc-901.pdf',
        'VERIFIED', TRUE, TRUE,
        'sha256-8a9d1e01884c7d659a2feaa0c55ad011', 'ESIGN-VN-2026-9980',
        '2026-11-02T14:15:00Z', '2026-11-02T14:10:00Z'
    ),
    (
        'doc-702', 'trx-901', 'Hợp đồng mua bán chuyển nhượng', 'SALES_CONTRACT',
        'https://cdn.nexus.vn/docs/hd-mua-ban-901.pdf',
        'VERIFIED', FALSE, TRUE,
        NULL, NULL,
        NULL, '2026-11-02T14:40:00Z'
    )
ON CONFLICT (doc_id) DO NOTHING;

