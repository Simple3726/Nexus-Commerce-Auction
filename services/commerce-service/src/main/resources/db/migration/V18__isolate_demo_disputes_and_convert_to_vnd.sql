SET search_path TO commerce_svc;

ALTER TABLE dispute
    ADD COLUMN IF NOT EXISTS is_demo_seed BOOLEAN NOT NULL DEFAULT FALSE;

UPDATE dispute
SET is_demo_seed = TRUE,
    escrow_amount = CASE dispute_code
        WHEN 'DSP-8821' THEN 8490000.00
        WHEN 'DSP-8820' THEN 31250000.00
        WHEN 'DSP-8819' THEN 70000000.00
        ELSE escrow_amount
    END
WHERE dispute_code IN ('DSP-8821', 'DSP-8820', 'DSP-8819')
  AND order_id IS NULL;

