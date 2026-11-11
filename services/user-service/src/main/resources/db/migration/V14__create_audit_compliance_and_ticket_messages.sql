SET search_path TO user_svc;

-- =====================================================================
-- user_svc :: V14__create_audit_compliance_and_ticket_messages.sql
-- 1. Immutable Admin Audit Logs (BE1-02)
-- 2. User Activity Trail & Compliance Logs (BE1-03)
-- 3. Support Ticket Extensions & Conversation Messages (BE1-04)
-- =====================================================================

-- 1. Admin Audit Logs
CREATE TABLE IF NOT EXISTS admin_audit_logs (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    action          VARCHAR(100) NOT NULL,
    service         VARCHAR(60)  NOT NULL DEFAULT 'user-service',
    category        VARCHAR(40)  NOT NULL DEFAULT 'auth',
    actor_id        VARCHAR(100),
    actor_name      VARCHAR(150) NOT NULL DEFAULT 'System Administrator',
    actor_role      VARCHAR(60)  NOT NULL DEFAULT 'ADMIN',
    ip_address      VARCHAR(60)  NOT NULL DEFAULT '127.0.0.1',
    location        VARCHAR(100) NOT NULL DEFAULT 'Ho Chi Minh City, VN',
    target_type     VARCHAR(60),
    target_id       VARCHAR(100),
    payload         TEXT         NOT NULL DEFAULT '{}',
    sha256_hash     VARCHAR(128) NOT NULL,
    created_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_admin_audit_logs_created_at ON admin_audit_logs(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_admin_audit_logs_category   ON admin_audit_logs(category);
CREATE INDEX IF NOT EXISTS idx_admin_audit_logs_action     ON admin_audit_logs(action);

-- Seed initial immutable audit records
INSERT INTO admin_audit_logs (
    id, action, service, category, actor_id, actor_name, actor_role, ip_address, location, target_type, target_id, payload, sha256_hash
) VALUES
(
    'a1000000-0000-4000-8000-000000000001',
    'ADMIN_SECURITY_POLICY_INITIALIZED',
    'user-service',
    'auth',
    '0c11b6db-53ea-4646-9034-5d327b77553c',
    'System Administrator',
    'ADMIN',
    '14.241.112.89',
    'Ho Chi Minh City, VN',
    'SYSTEM',
    'NEXUS-IAM-CORE',
    '{"policy":"OAUTH2_RS256_RBAC","mfaRequired":true,"immutableLedger":true}',
    '0x8f4e2b9a1c3d5e7f90123456789abcdef0123456789abcdef0123456789abc01'
),
(
    'a1000000-0000-4000-8000-000000000002',
    'STORE_KYC_COMPLIANCE_VERIFIED',
    'user-service',
    'compliance',
    '0c11b6db-53ea-4646-9034-5d327b77553c',
    'Elena Rostova (Compliance Desk)',
    'ADMIN',
    '14.241.112.90',
    'Ho Chi Minh City, VN',
    'STORE_REGISTRATION',
    'STR-KYC-2026',
    '{"kycTier":"TIER_2_CCCD_VIETQR","verificationResult":"APPROVED"}',
    '0x7a3b9c8d2e1f4a5b6c7d8e9f0123456789abcdef0123456789abcdef01234502'
),
(
    'a1000000-0000-4000-8000-000000000003',
    'WALLET_ESCROW_LEDGER_SYNC',
    'user-service',
    'financial',
    'SYS-ESCROW',
    'Hệ thống Ký quỹ Nexus',
    'SYSTEM',
    '127.0.0.1',
    'Singapore (ap-southeast-1)',
    'WALLET_LEDGER',
    'DUAL-WALLET-V1',
    '{"currency":"VND","reconciliation":"MATCHED_100_PERCENT"}',
    '0x9d1e4f6a8b2c3d4e5f60718293a4b5c6d7e8f90123456789abcdef0123456703'
)
ON CONFLICT (id) DO NOTHING;

-- 2. User Compliance Logs (for AdminUserDetailPage)
CREATE TABLE IF NOT EXISTS user_compliance_logs (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id         UUID         NOT NULL,
    incident        VARCHAR(255) NOT NULL,
    classification  VARCHAR(100) NOT NULL DEFAULT 'KYC / AML Tier-2',
    outcome         VARCHAR(60)  NOT NULL DEFAULT 'VERIFIED',
    auditor         VARCHAR(100) NOT NULL DEFAULT 'SYS-COMPLIANCE',
    icon            VARCHAR(50)  NOT NULL DEFAULT 'verified',
    is_primary      BOOLEAN      NOT NULL DEFAULT FALSE,
    reference_id    VARCHAR(100),
    created_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_user_compliance_logs_user_id ON user_compliance_logs(user_id, created_at DESC);

-- 3. User Activity Trail Logs (for AdminUserDetailPage)
CREATE TABLE IF NOT EXISTS user_activity_logs (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id         UUID         NOT NULL,
    action          VARCHAR(255) NOT NULL,
    sub_text        VARCHAR(255),
    telemetry       VARCHAR(150) NOT NULL DEFAULT '14.241.112.89 • VNPT AS45899',
    environment     VARCHAR(150) NOT NULL DEFAULT 'Web Client (Chrome / Windows)',
    icon            VARCHAR(50)  NOT NULL DEFAULT 'history',
    icon_primary    BOOLEAN      NOT NULL DEFAULT FALSE,
    created_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_user_activity_logs_user_id ON user_activity_logs(user_id, created_at DESC);

-- 4. Support Ticket Extensions & Conversation Messages (BE1-04)
ALTER TABLE support_ticket
    ADD COLUMN IF NOT EXISTS user_id        UUID,
    ADD COLUMN IF NOT EXISTS user_role      VARCHAR(30) DEFAULT 'BUYER',
    ADD COLUMN IF NOT EXISTS user_phone     VARCHAR(30),
    ADD COLUMN IF NOT EXISTS reference_code VARCHAR(100),
    ADD COLUMN IF NOT EXISTS assignee_id    UUID;

CREATE INDEX IF NOT EXISTS idx_support_ticket_user_id    ON support_ticket(user_id);
CREATE INDEX IF NOT EXISTS idx_support_ticket_user_email ON support_ticket(user_email);

CREATE TABLE IF NOT EXISTS support_ticket_messages (
    message_id      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    ticket_id       UUID         NOT NULL REFERENCES support_ticket(ticket_id) ON DELETE CASCADE,
    sender_id       UUID,
    sender_name     VARCHAR(100) NOT NULL,
    sender_role     VARCHAR(40)  NOT NULL DEFAULT 'ADMIN',
    mode            VARCHAR(30)  NOT NULL DEFAULT 'PUBLIC',
    message         TEXT         NOT NULL,
    attachments     TEXT         DEFAULT '[]',
    created_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_support_ticket_messages_ticket_id ON support_ticket_messages(ticket_id, created_at ASC);

-- Seed initial conversation messages for existing tickets if not already present
INSERT INTO support_ticket_messages (message_id, ticket_id, sender_name, sender_role, mode, message)
SELECT
    'b1000000-0000-4000-8000-000000000001'::uuid,
    t.ticket_id,
    t.user_name,
    'BUYER',
    'PUBLIC',
    t.description
FROM support_ticket t
WHERE t.ticket_number = 'TCK-1001'
ON CONFLICT (message_id) DO NOTHING;

INSERT INTO support_ticket_messages (message_id, ticket_id, sender_name, sender_role, mode, message)
SELECT
    'b1000000-0000-4000-8000-000000000002'::uuid,
    t.ticket_id,
    'Marcus Kane (Lead Investigator)',
    'ADMIN',
    'PUBLIC',
    'Đội ngũ An ninh Nexus đã tiếp nhận yêu cầu kiểm tra log đặt giá trên Lot #4421 và đang đối soát địa chỉ IP/Fingerprint.'
FROM support_ticket t
WHERE t.ticket_number = 'TCK-1001'
ON CONFLICT (message_id) DO NOTHING;
