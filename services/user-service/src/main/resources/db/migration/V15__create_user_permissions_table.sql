SET search_path TO user_svc, public;

-- =====================================================================
-- user_svc :: V15__create_user_permissions_table
-- D10 Step 1: Authoritative per-user permissions for ADMIN governance
-- Supports DISPUTE_ASSIGN and USER_PERMISSION_MANAGE with immutable
-- status history, partial unique active constraint, and V5 bootstrap.
-- =====================================================================

CREATE TABLE IF NOT EXISTS user_permissions (
    id               UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id          UUID         NOT NULL REFERENCES user_svc.users(id) ON DELETE CASCADE,
    permission_code  VARCHAR(64)  NOT NULL,
    status           VARCHAR(20)  NOT NULL DEFAULT 'ACTIVE',
    grant_source     VARCHAR(30)  NOT NULL DEFAULT 'ADMIN_GRANT',
    granted_by       UUID         NOT NULL REFERENCES user_svc.users(id),
    granted_at       TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    grant_reason     VARCHAR(255),
    revoked_by       UUID         REFERENCES user_svc.users(id),
    revoked_at       TIMESTAMPTZ,
    revoke_reason    VARCHAR(255),
    version          BIGINT       NOT NULL DEFAULT 0,

    CONSTRAINT ck_user_perm_code
        CHECK (permission_code IN ('DISPUTE_ASSIGN', 'USER_PERMISSION_MANAGE')),
    CONSTRAINT ck_user_perm_status
        CHECK (status IN ('ACTIVE', 'REVOKED')),
    CONSTRAINT ck_user_perm_grant_source
        CHECK (grant_source IN ('SYSTEM_BOOTSTRAP', 'ADMIN_GRANT')),
    CONSTRAINT ck_user_perm_no_self_grant
        CHECK (grant_source = 'SYSTEM_BOOTSTRAP' OR user_id <> granted_by),
    CONSTRAINT ck_user_perm_bootstrap_scope
        CHECK (grant_source <> 'SYSTEM_BOOTSTRAP' OR permission_code = 'USER_PERMISSION_MANAGE'),
    CONSTRAINT ck_user_perm_revoked_meta
        CHECK (status <> 'REVOKED' OR (revoked_at IS NOT NULL AND revoked_by IS NOT NULL)),
    CONSTRAINT ck_user_perm_version_non_negative
        CHECK (version >= 0)
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_user_permission_active
    ON user_permissions (user_id, permission_code)
    WHERE status = 'ACTIVE';

CREATE INDEX IF NOT EXISTS idx_user_permission_lookup
    ON user_permissions (user_id, status, permission_code);

CREATE INDEX IF NOT EXISTS idx_user_permission_history
    ON user_permissions (user_id, permission_code, granted_at DESC);

-- Controlled governance bootstrap from V5 seeded root administrator ONLY.
-- Grants USER_PERMISSION_MANAGE (never DISPUTE_ASSIGN) and only if the V5 account
-- still exists with role='ADMIN', active=TRUE, status='ACTIVE', deleted_at IS NULL.
INSERT INTO user_permissions (
    id,
    user_id,
    permission_code,
    status,
    grant_source,
    granted_by,
    granted_at,
    grant_reason,
    version
)
SELECT
    'b1000000-0000-4000-8000-000000000001',
    u.id,
    'USER_PERMISSION_MANAGE',
    'ACTIVE',
    'SYSTEM_BOOTSTRAP',
    u.id,
    NOW(),
    'D10 controlled governance bootstrap for V5 root administrator',
    0
FROM users u
WHERE u.id = '0c11b6db-53ea-4646-9034-5d327b77553c'
  AND u.role = 'ADMIN'
  AND u.active = TRUE
  AND UPPER(u.status) = 'ACTIVE'
  AND u.deleted_at IS NULL
ON CONFLICT DO NOTHING;

-- Record immutable bootstrap audit entry if and only if the V5 bootstrap grant was created.
INSERT INTO admin_audit_logs (
    id,
    action,
    service,
    category,
    actor_id,
    actor_name,
    actor_role,
    ip_address,
    location,
    target_type,
    target_id,
    payload,
    sha256_hash
)
SELECT
    'a1000000-0000-4000-8000-000000000015',
    'ADMIN_PERMISSION_BOOTSTRAPPED',
    'user-service',
    'auth',
    'SYSTEM_BOOTSTRAP',
    'Flyway V15 Migration',
    'SYSTEM',
    '127.0.0.1',
    'Ho Chi Minh City, VN',
    'USER_PERMISSION',
    up.user_id::text,
    '{"permissionCode":"USER_PERMISSION_MANAGE","event":"GRANTED","grantSource":"SYSTEM_BOOTSTRAP"}',
    '0xd10b007572a90000000000000000000000000000000000000000000000000015'
FROM user_permissions up
WHERE up.id = 'b1000000-0000-4000-8000-000000000001'
ON CONFLICT (id) DO NOTHING;
