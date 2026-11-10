-- V15: Add stock_quantity column to product_variants table
ALTER TABLE catalog_svc.product_variants
ADD COLUMN IF NOT EXISTS stock_quantity INT NOT NULL DEFAULT 0 CHECK (stock_quantity >= 0);
