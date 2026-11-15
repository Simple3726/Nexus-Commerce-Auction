SET search_path TO commerce_svc;

ALTER TABLE order_item
    ADD COLUMN IF NOT EXISTS category_id uuid,
    ADD COLUMN IF NOT EXISTS category_name varchar(255);

CREATE INDEX IF NOT EXISTS ix_orders_created_at_status
    ON orders (created_at, status);

CREATE INDEX IF NOT EXISTS ix_order_item_category
    ON order_item (category_id);
