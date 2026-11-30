ALTER TABLE user_svc.support_ticket ADD COLUMN IF NOT EXISTS auction_id uuid;

CREATE INDEX IF NOT EXISTS ix_support_ticket_auction
    ON user_svc.support_ticket (auction_id, created_at DESC, ticket_id DESC)
    WHERE auction_id IS NOT NULL;
