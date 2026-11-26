ALTER TABLE commerce_svc.orders
    ADD COLUMN IF NOT EXISTS is_demo_seed BOOLEAN NOT NULL DEFAULT FALSE;

CREATE INDEX IF NOT EXISTS ix_orders_demo_seed_status
    ON commerce_svc.orders (is_demo_seed, status, created_at DESC);

UPDATE commerce_svc.orders
SET is_demo_seed = TRUE
WHERE order_number LIKE 'ORD-POS-%'
   OR order_number LIKE 'ORD-Q1PRO-%'
   OR idempotency_key LIKE 'idem-ord-pos-%'
   OR idempotency_key LIKE 'idem-ord-q1pro-%';
