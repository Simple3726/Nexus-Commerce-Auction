-- =====================================================================
-- auction_svc :: V7__add_auction_product_and_seller_snapshots
-- Persist full product and seller snapshot metadata on auctions so
-- auction details remain self-contained even if catalog/user lookup is
-- temporarily unavailable or historical data is rendered directly.
-- =====================================================================

SET search_path TO auction_svc;

ALTER TABLE auctions
  ADD COLUMN IF NOT EXISTS product_description_snapshot TEXT,
  ADD COLUMN IF NOT EXISTS product_condition_snapshot   VARCHAR(50),
  ADD COLUMN IF NOT EXISTS product_category_snapshot    VARCHAR(255),
  ADD COLUMN IF NOT EXISTS sku_code_snapshot            VARCHAR(100),
  ADD COLUMN IF NOT EXISTS variant_name_snapshot        VARCHAR(255),
  ADD COLUMN IF NOT EXISTS image_urls_snapshot          JSONB,
  ADD COLUMN IF NOT EXISTS seller_name_snapshot         VARCHAR(255),
  ADD COLUMN IF NOT EXISTS seller_avatar_url_snapshot   TEXT,
  ADD COLUMN IF NOT EXISTS seller_store_id_snapshot     UUID;

ALTER TABLE auctions
  DROP CONSTRAINT IF EXISTS ck_auctions_image_urls_snapshot_array;

ALTER TABLE auctions
  ADD CONSTRAINT ck_auctions_image_urls_snapshot_array
  CHECK (image_urls_snapshot IS NULL OR jsonb_typeof(image_urls_snapshot) = 'array');

UPDATE auctions
SET image_urls_snapshot = jsonb_build_array(image_url_snapshot)
WHERE image_urls_snapshot IS NULL
  AND image_url_snapshot IS NOT NULL
  AND btrim(image_url_snapshot) <> '';
