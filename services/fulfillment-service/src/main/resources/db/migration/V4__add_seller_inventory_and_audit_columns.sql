SET search_path TO fulfillment_svc;

-- 1. Add low_stock_threshold and seller_id to inventory table
ALTER TABLE inventory
ADD COLUMN IF NOT EXISTS low_stock_threshold INT NOT NULL DEFAULT 5,
ADD COLUMN IF NOT EXISTS seller_id UUID;

CREATE INDEX IF NOT EXISTS ix_inventory_seller ON inventory (seller_id);

-- 2. Add seller_id, reason, and actor_name to stock_movement table
ALTER TABLE stock_movement
ADD COLUMN IF NOT EXISTS seller_id UUID,
ADD COLUMN IF NOT EXISTS reason VARCHAR(255),
ADD COLUMN IF NOT EXISTS actor_name VARCHAR(150);

CREATE INDEX IF NOT EXISTS ix_stock_movement_seller ON stock_movement (seller_id, created_at DESC);
CREATE INDEX IF NOT EXISTS ix_stock_movement_type ON stock_movement (movement_type);

-- 3. Backfill seller_id from catalog_svc if catalog_svc.products exists
DO $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM information_schema.tables 
        WHERE table_schema = 'catalog_svc' AND table_name = 'products'
    ) THEN
        UPDATE fulfillment_svc.inventory inv
        SET seller_id = p.seller_id
        FROM catalog_svc.product_variants pv
        JOIN catalog_svc.products p ON pv.product_id = p.id
        WHERE inv.sku_id = pv.id AND inv.seller_id IS NULL;

        UPDATE fulfillment_svc.stock_movement sm
        SET seller_id = p.seller_id
        FROM catalog_svc.product_variants pv
        JOIN catalog_svc.products p ON pv.product_id = p.id
        WHERE sm.sku_id = pv.id AND sm.seller_id IS NULL;
    END IF;
END $$;
