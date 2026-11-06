SET search_path TO user_svc;

-- =====================================================================
-- user_svc :: V11__create_store_registrations_table
-- Store Registration & Merchant KYC Approvals Workflow (Buyer -> Seller)
-- =====================================================================

CREATE TABLE IF NOT EXISTS store_registrations (
    id                     UUID           PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id                UUID           NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    store_name             VARCHAR(120)   NOT NULL,
    phone                  VARCHAR(20)    NOT NULL,
    email                  VARCHAR(200)   NOT NULL,
    business_type          VARCHAR(30)    NOT NULL DEFAULT 'INDIVIDUAL',
    identification_number  VARCHAR(50)    NOT NULL,
    pickup_address         VARCHAR(255)   NOT NULL,
    city                   VARCHAR(100)   NOT NULL,
    ward                   VARCHAR(100),
    description            TEXT,
    status                 VARCHAR(30)    NOT NULL DEFAULT 'PENDING_REVIEW',
    rejection_reason       TEXT,
    reviewed_by            UUID           REFERENCES users(id) ON DELETE SET NULL,
    reviewed_at            TIMESTAMPTZ,
    created_at             TIMESTAMPTZ    NOT NULL DEFAULT NOW(),
    updated_at             TIMESTAMPTZ    NOT NULL DEFAULT NOW(),

    CONSTRAINT chk_store_registration_status CHECK (status IN ('PENDING_REVIEW', 'APPROVED', 'REJECTED')),
    CONSTRAINT chk_store_business_type CHECK (business_type IN ('INDIVIDUAL', 'HOUSEHOLD', 'ENTERPRISE'))
);

CREATE INDEX IF NOT EXISTS idx_store_registrations_user_id
    ON store_registrations (user_id, status);

CREATE INDEX IF NOT EXISTS idx_store_registrations_status_created
    ON store_registrations (status, created_at DESC);

COMMENT ON TABLE  store_registrations IS 'Hồ sơ đăng ký mở gian hàng từ Buyer lên Seller chờ Admin phê duyệt';
COMMENT ON COLUMN store_registrations.status IS 'Trạng thái xét duyệt: PENDING_REVIEW, APPROVED, REJECTED';

