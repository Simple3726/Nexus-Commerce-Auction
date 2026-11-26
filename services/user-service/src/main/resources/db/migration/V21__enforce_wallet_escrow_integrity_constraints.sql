-- =====================================================================
-- user_svc :: V21__enforce_wallet_escrow_integrity_constraints.sql
-- Enforces hold_balance <= balance invariant at DB level and prevents
-- duplicate COMPLETED wallet ledger entries for the same business ref.
-- =====================================================================

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'chk_wallets_hold_lte_balance'
    ) THEN
        ALTER TABLE wallets
            ADD CONSTRAINT chk_wallets_hold_lte_balance CHECK (hold_balance <= balance);
    END IF;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS uq_wallet_tx_wallet_ref_type
    ON wallet_transactions (wallet_id, reference_id, reference_type)
    WHERE status = 'COMPLETED';
