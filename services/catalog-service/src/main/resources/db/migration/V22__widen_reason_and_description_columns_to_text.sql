SET search_path TO catalog_svc, extensions, public;

DO $$
DECLARE
    rec RECORD;
BEGIN
    FOR rec IN
        SELECT * FROM (VALUES
            ('categories', 'description'),
            ('product_hide_states', 'hide_reason'),
            ('product_hide_states', 'unhide_reason'),
            ('product_hide_audit', 'reason'),
            ('category_mapping_requests', 'request_reason'),
            ('category_mapping_requests', 'review_reason'),
            ('store_category_global_mappings', 'request_reason'),
            ('store_category_global_mappings', 'review_reason')
        ) AS t(tbl, col)
    LOOP
        IF EXISTS (
            SELECT 1
            FROM information_schema.columns
            WHERE table_schema = 'catalog_svc'
              AND table_name = rec.tbl
              AND column_name = rec.col
              AND data_type <> 'text'
        ) THEN
            EXECUTE format('ALTER TABLE catalog_svc.%I ALTER COLUMN %I TYPE TEXT', rec.tbl, rec.col);
        END IF;
    END LOOP;
END $$;
