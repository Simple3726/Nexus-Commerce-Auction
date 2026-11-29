SET search_path TO notification_svc;

DO $$
DECLARE
    rec RECORD;
BEGIN
    FOR rec IN
        SELECT * FROM (VALUES
            ('inbox_event', 'last_error'),
            ('notification_channel', 'error_message'),
            ('notification_delivery_attempt', 'error_message')
        ) AS t(tbl, col)
    LOOP
        IF EXISTS (
            SELECT 1
            FROM information_schema.columns
            WHERE table_schema = 'notification_svc'
              AND table_name = rec.tbl
              AND column_name = rec.col
              AND data_type <> 'text'
        ) THEN
            EXECUTE format('ALTER TABLE notification_svc.%I ALTER COLUMN %I TYPE TEXT', rec.tbl, rec.col);
        END IF;
    END LOOP;
END $$;
