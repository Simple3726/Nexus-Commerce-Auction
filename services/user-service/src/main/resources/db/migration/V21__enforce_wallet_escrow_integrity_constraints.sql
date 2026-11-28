-- =====================================================================
-- user_svc :: V21__enforce_wallet_escrow_integrity_constraints.sql
-- Enforces hold_balance <= balance invariant at DB level, prevents
-- duplicate COMPLETED wallet ledger entries for the same business ref,
-- and adds hold_reference_id for explicit cross-reference settlement
-- obligation linkage (e.g. auction order settling auction deposit hold).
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

ALTER TABLE wallet_transactions
    ADD COLUMN IF NOT EXISTS hold_reference_id VARCHAR(100);

CREATE UNIQUE INDEX IF NOT EXISTS uq_wallet_tx_wallet_ref_type
    ON wallet_transactions (wallet_id, reference_id, reference_type)
    WHERE status = 'COMPLETED';

CREATE INDEX IF NOT EXISTS ix_wallet_tx_hold_ref
    ON wallet_transactions (wallet_id, hold_reference_id)
    WHERE hold_reference_id IS NOT NULL;
