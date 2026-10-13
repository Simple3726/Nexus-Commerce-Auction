SET search_path TO user_svc;

-- =====================================================================
-- user_svc :: V3__user_profile_roles_and_reputation
-- Supporting User Profile, Admin User Management, Role Management,
-- and Reputation & Reviews Subsystems (SRS 3.1.1, 3.1.2; UC-US-03..24)
-- =====================================================================

-- 1) Bổ sung các trường profile, định danh, trạng thái và soft delete vào bảng users
ALTER TABLE users
    ADD COLUMN IF NOT EXISTS identification_number VARCHAR(30),
    ADD COLUMN IF NOT EXISTS address VARCHAR(255),
    ADD COLUMN IF NOT EXISTS dob DATE,
    ADD COLUMN IF NOT EXISTS status VARCHAR(20) NOT NULL DEFAULT 'ACTIVE',
    ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ NULL;

CREATE INDEX IF NOT EXISTS idx_users_status ON users (status);
CREATE INDEX IF NOT EXISTS idx_users_deleted_at ON users (deleted_at);
CREATE INDEX IF NOT EXISTS idx_users_full_name ON users (full_name);

-- 2) Quản trị Vai trò (Roles) và Quyền hạn (Permissions)
CREATE TABLE IF NOT EXISTS roles (
    id          UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
    name        VARCHAR(50)  NOT NULL,
    role_code   VARCHAR(50)  NOT NULL UNIQUE,
    description VARCHAR(255),
    created_at  TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at  TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS role_permissions (
    id         UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
    role_id    UUID         NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
    permission VARCHAR(100) NOT NULL,
    CONSTRAINT uq_role_permission UNIQUE (role_id, permission)
);

-- Seed các vai trò cốt lõi của hệ thống
INSERT INTO roles (id, name, role_code, description)
VALUES
    ('a0000000-0000-0000-0000-000000000001', 'ADMIN', 'ADMIN', 'System Administrator with full governance access'),
    ('a0000000-0000-0000-0000-000000000002', 'BUYER', 'BUYER', 'Standard Buyer platform account'),
    ('a0000000-0000-0000-0000-000000000003', 'SELLER', 'SELLER', 'Merchant / Seller platform account')
ON CONFLICT (role_code) DO NOTHING;

-- Seed default privileges
INSERT INTO role_permissions (role_id, permission)
SELECT id, 'READ_ONLY' FROM roles WHERE role_code IN ('BUYER', 'SELLER')
ON CONFLICT DO NOTHING;

INSERT INTO role_permissions (role_id, permission)
SELECT id, unnest(ARRAY[
    'PRODUCT.CREATE',
    'ROLE.MANAGE',
    'USER.LIST',
    'USER.VIEW',
    'USER.UPDATE',
    'USER.DELETE',
    'ROLE.CREATE',
    'ROLE.LIST',
    'USER.REPUTATION.ADJUST'
])
FROM roles WHERE role_code = 'ADMIN'
ON CONFLICT DO NOTHING;

-- 3) Đánh giá đối tác giao dịch (User Reviews)
CREATE TABLE IF NOT EXISTS user_reviews (
    id               UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
    reviewer_id      UUID         NOT NULL REFERENCES users(id),
    target_user_id   UUID         NOT NULL REFERENCES users(id),
    transaction_id   UUID         NOT NULL,
    transaction_type VARCHAR(50)  NOT NULL DEFAULT 'DIRECT_ORDER',
    score            INT          NOT NULL CHECK (score BETWEEN 1 AND 5),
    comment          TEXT,
    created_at       TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_review_tx_reviewer UNIQUE (transaction_id, reviewer_id),
    CONSTRAINT chk_no_self_rating CHECK (reviewer_id != target_user_id)
);

CREATE INDEX IF NOT EXISTS idx_reviews_target_user ON user_reviews (target_user_id);
CREATE INDEX IF NOT EXISTS idx_reviews_created_at ON user_reviews (created_at);

-- 4) Lịch sử điều chỉnh điểm uy tín thủ công (Audit Log - Reputation History)
CREATE TABLE IF NOT EXISTS reputation_history (
    id             UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id        UUID         NOT NULL REFERENCES users(id),
    adjusted_by    UUID         NOT NULL REFERENCES users(id),
    delta_score    INT          NOT NULL,
    previous_score INT          NOT NULL,
    new_score      INT          NOT NULL,
    reason         TEXT         NOT NULL,
    created_at     TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_reputation_history_user ON reputation_history (user_id);
