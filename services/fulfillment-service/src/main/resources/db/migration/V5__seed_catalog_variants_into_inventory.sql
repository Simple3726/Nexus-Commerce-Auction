SET search_path TO fulfillment_svc;

-- =====================================================================
-- fulfillment_svc :: V5__seed_catalog_variants_into_inventory
-- Backfill initial inventory for existing catalog product variants
-- =====================================================================

DO $$
DECLARE
    v_warehouse_id UUID;
BEGIN
    SELECT warehouse_id INTO v_warehouse_id 
    FROM fulfillment_svc.warehouse 
    WHERE status = 'ACTIVE' 
    ORDER BY created_at ASC 
    LIMIT 1;

    IF v_warehouse_id IS NOT NULL AND EXISTS (
        SELECT 1 FROM information_schema.tables 
        WHERE table_schema = 'catalog_svc' AND table_name = 'product_variants'
    ) THEN
        INSERT INTO fulfillment_svc.inventory (sku_id, warehouse_id, quantity_on_hand, quantity_reserved, quantity_unavailable, seller_id)
        SELECT v.id, v_warehouse_id, GREATEST(COALESCE(v.stock_quantity, 10), 1), 0, 0, p.seller_id
        FROM catalog_svc.product_variants v
        JOIN catalog_svc.products p ON v.product_id = p.id
        ON CONFLICT (sku_id, warehouse_id) DO NOTHING;
    END IF;
END $$;
