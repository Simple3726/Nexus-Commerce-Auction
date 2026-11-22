CREATE INDEX IF NOT EXISTS ix_order_item_product
    ON order_item (product_id);
