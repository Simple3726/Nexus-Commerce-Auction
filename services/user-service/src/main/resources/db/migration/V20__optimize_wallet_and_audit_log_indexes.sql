SET search_path TO user_svc;

-- =====================================================================
-- user_svc :: V20__optimize_wallet_and_audit_log_indexes.sql
-- SCRUM-199: Ensure high-frequency composite indexes for wallet balance
-- lookup, wallet transactions pagination, admin audit logs, and outbox
-- =====================================================================

-- 1. Wallets lookup by (user_id, type) used on every auction bid & balance check
CREATE INDEX IF NOT EXISTS ix_wallets_user_type
    ON wallets (user_id, type);

-- 2. Wallet transactions pagination by (wallet_id, created_at DESC)
CREATE INDEX IF NOT EXISTS ix_wallet_tx_wallet
    ON wallet_transactions (wallet_id, created_at DESC);

-- 3. Admin audit logs sorted & filtered by category and created_at DESC
CREATE INDEX IF NOT EXISTS idx_admin_audit_logs_created_at
    ON admin_audit_logs (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_admin_audit_logs_category_created_at
    ON admin_audit_logs (category, created_at DESC);

-- 4. Outbox events ordered by created_at DESC (for Admin event log viewer)
CREATE INDEX IF NOT EXISTS idx_outbox_event_created_at
    ON outbox_event (created_at DESC);

