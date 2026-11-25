-- =====================================================================
-- V16: Add hold_balance_before, hold_balance_after, available_balance_after
-- snapshots to wallet_transactions so hold/release operations (e.g.
-- AUCTION_DEPOSIT_HOLD / AUCTION_DEPOSIT_RELEASE) expose clear available
-- balance changes on wallet statements without breaking ledger balance_after.
-- =====================================================================

ALTER TABLE wallet_transactions
    ADD COLUMN IF NOT EXISTS hold_balance_before NUMERIC(19, 2),
    ADD COLUMN IF NOT EXISTS hold_balance_after NUMERIC(19, 2),
    ADD COLUMN IF NOT EXISTS available_balance_after NUMERIC(19, 2);
