SET search_path TO commerce_svc;

-- Add shipping snapshot and available quotes to checkout table
ALTER TABLE checkout ADD COLUMN IF NOT EXISTS shipping_quote_id VARCHAR(100);
ALTER TABLE checkout ADD COLUMN IF NOT EXISTS carrier_cost NUMERIC(19,2);
ALTER TABLE checkout ADD COLUMN IF NOT EXISTS available_shipping_quotes JSONB;

-- Add carrier and quote snapshot columns to orders table for reconciliation (TD-06, TD-11, TD-12)
ALTER TABLE orders ADD COLUMN IF NOT EXISTS shipping_quote_id VARCHAR(100);
ALTER TABLE orders ADD COLUMN IF NOT EXISTS carrier_code VARCHAR(50);
ALTER TABLE orders ADD COLUMN IF NOT EXISTS carrier_service_code VARCHAR(50);
ALTER TABLE orders ADD COLUMN IF NOT EXISTS carrier_cost NUMERIC(19,2);
ALTER TABLE orders ADD COLUMN IF NOT EXISTS estimated_delivery_at TIMESTAMPTZ;

