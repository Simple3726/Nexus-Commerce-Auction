-- =====================================================================
-- user_svc :: V18__create_consumed_address_tokens_table
-- Durable PostgreSQL transactional replay ledger for address verification
-- tokens (Phase B2.3 P0-1 security hardening).
-- =====================================================================
SET search_path TO user_svc, public;

CREATE TABLE IF NOT EXISTS user_svc.consumed_address_tokens (
    jti         VARCHAR(64) PRIMARY KEY,
    user_id     UUID        NOT NULL,
    purpose     VARCHAR(40) NOT NULL,
    expires_at  TIMESTAMPTZ NOT NULL,
    consumed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_consumed_address_tokens_purpose
        CHECK (purpose IN ('USER_ADDRESS', 'STORE_REGISTRATION', 'SELLER_REGISTRATION'))
);

CREATE INDEX IF NOT EXISTS idx_consumed_address_tokens_expires_at
    ON user_svc.consumed_address_tokens (expires_at);

CREATE INDEX IF NOT EXISTS idx_consumed_address_tokens_user_consumed
    ON user_svc.consumed_address_tokens (user_id, consumed_at DESC);
