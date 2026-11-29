SET search_path TO commerce_svc;

DO $$
DECLARE
    rec RECORD;
BEGIN
    FOR rec IN
        SELECT * FROM (VALUES
            ('orders', 'cancel_reason'),
            ('order_status_history', 'note'),
            ('refund', 'reason'),
            ('invoice', 'document_url'),
            ('outbox_event', 'last_error'),
            ('payment_callback', 'process_error'),
            ('payment', 'failure_reason')
        ) AS t(tbl, col)
    LOOP
        IF EXISTS (
            SELECT 1
            FROM information_schema.columns
            WHERE table_schema = 'commerce_svc'
              AND table_name = rec.tbl
              AND column_name = rec.col
              AND data_type <> 'text'
        ) THEN
            EXECUTE format('ALTER TABLE commerce_svc.%I ALTER COLUMN %I TYPE TEXT', rec.tbl, rec.col);
        END IF;
    END LOOP;
END $$;
