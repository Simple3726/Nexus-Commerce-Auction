SET search_path TO fulfillment_svc;

-- =====================================================================
-- fulfillment_svc :: V6__remove_hanoi_warehouse_keep_hcm_only
-- Remove the duplicate Hanoi warehouse (DEFAULT-WH) and consolidate all
-- inventory & fulfillment references into the single HCM warehouse (WH_001).
-- =====================================================================

DO $$
DECLARE
    v_hcm_wh_id UUID;
BEGIN
    SELECT warehouse_id INTO v_hcm_wh_id
    FROM fulfillment_svc.warehouse
    WHERE warehouse_code = 'WH_001'
    LIMIT 1;

    IF v_hcm_wh_id IS NULL THEN
        SELECT warehouse_id INTO v_hcm_wh_id
        FROM fulfillment_svc.warehouse
        WHERE city ILIKE '%Hồ Chí Minh%'
        ORDER BY created_at ASC
        LIMIT 1;
    END IF;

    IF v_hcm_wh_id IS NOT NULL THEN
        -- Preserve any SKU that only existed in a non-HCM warehouse
        INSERT INTO fulfillment_svc.inventory (
            sku_id, warehouse_id, quantity_on_hand, quantity_reserved,
            quantity_unavailable, low_stock_threshold, seller_id
        )
        SELECT i.sku_id, v_hcm_wh_id, i.quantity_on_hand, i.quantity_reserved,
               i.quantity_unavailable, i.low_stock_threshold, i.seller_id
        FROM fulfillment_svc.inventory i
        WHERE i.warehouse_id <> v_hcm_wh_id
        ON CONFLICT (sku_id, warehouse_id) DO NOTHING;

        -- Re-point any operational references to the single HCM warehouse
        UPDATE fulfillment_svc.inventory_reservation
        SET warehouse_id = v_hcm_wh_id
        WHERE warehouse_id <> v_hcm_wh_id;

        UPDATE fulfillment_svc.stock_movement
        SET warehouse_id = v_hcm_wh_id
        WHERE warehouse_id <> v_hcm_wh_id;

        UPDATE fulfillment_svc.stock_allocation
        SET warehouse_id = v_hcm_wh_id
        WHERE warehouse_id <> v_hcm_wh_id;

        UPDATE fulfillment_svc.shipment
        SET warehouse_id = v_hcm_wh_id
        WHERE warehouse_id <> v_hcm_wh_id;

        -- Remove duplicate inventory rows and non-HCM warehouses (e.g. DEFAULT-WH Hà Nội)
        DELETE FROM fulfillment_svc.inventory
        WHERE warehouse_id <> v_hcm_wh_id;

        DELETE FROM fulfillment_svc.warehouse
        WHERE warehouse_id <> v_hcm_wh_id;
    END IF;
END $$;
