ALTER TABLE commerce_svc.orders
    ADD COLUMN IF NOT EXISTS tracking_number VARCHAR(100),
    ADD COLUMN IF NOT EXISTS status_locked_by_admin BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE commerce_svc.order_status_history
    ADD COLUMN IF NOT EXISTS actor_role VARCHAR(20);

