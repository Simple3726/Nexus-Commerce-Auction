-- =====================================================================
-- catalog-service :: V2__seed_dev_data.sql
-- Seed data for testing GET /api/v1/products contract
-- =====================================================================

-- 1. Active Category
INSERT INTO categories (id, parent_id, name, level, status)
VALUES ('22222222-2222-4222-8222-222222222222', NULL, 'Planar Magnetic Headphones', 1, 'ACTIVE')
ON CONFLICT (id) DO NOTHING;

-- 2. Product 1: ACTIVE with 2 active variants (8,500,000 and 9,200,000) + 1 inactive variant (6,000,000). No images.
-- Expected: display_price = 8500000, variant_count = 2, default_variant_id = null, thumbnail = null
INSERT INTO products (id, category_id, seller_id, name, description, condition, display_price, currency, is_auction_enabled, status, created_at)
VALUES (
  '11111111-1111-4111-8111-111111111111',
  '22222222-2222-4222-8222-222222222222',
  '33333333-3333-4333-8333-333333333333',
  'Studio Reference Planar Headphones',
  'Professional planar magnetic studio headphones.',
  'NEW',
  8500000.00,
  'VND',
  false,
  'ACTIVE',
  '2026-10-10 10:00:00+00'
) ON CONFLICT (id) DO NOTHING;

INSERT INTO product_variants (id, product_id, sku, variant_name, price, status)
VALUES
  ('aaaaaaaa-1111-4111-8111-111111111111', '11111111-1111-4111-8111-111111111111', 'PLANAR-STD-01', 'Standard Edition', 8500000.00, 'ACTIVE'),
  ('aaaaaaaa-2222-4111-8111-111111111111', '11111111-1111-4111-8111-111111111111', 'PLANAR-PRO-02', 'Pro Edition', 9200000.00, 'ACTIVE'),
  ('aaaaaaaa-3333-4111-8111-111111111111', '11111111-1111-4111-8111-111111111111', 'PLANAR-REF-03', 'Refurbished', 6000000.00, 'INACTIVE')
ON CONFLICT (id) DO NOTHING;

-- 3. Product 2: ACTIVE with exactly 1 active variant + 1 primary image.
-- Expected: display_price = 3200000, variant_count = 1, default_variant_id = bbbbbbbb-1111-..., thumbnail != null
INSERT INTO products (id, category_id, seller_id, name, description, condition, display_price, currency, is_auction_enabled, status, created_at)
VALUES (
  '11111111-1111-4111-8111-222222222222',
  '22222222-2222-4222-8222-222222222222',
  '33333333-3333-4333-8333-333333333333',
  'Wireless Noise Cancelling Earbuds',
  'Premium true wireless noise cancelling earbuds.',
  'NEW',
  3200000.00,
  'VND',
  false,
  'ACTIVE',
  '2026-10-10 11:00:00+00'
) ON CONFLICT (id) DO NOTHING;

INSERT INTO product_variants (id, product_id, sku, variant_name, price, status)
VALUES
  ('bbbbbbbb-1111-4111-8111-111111111111', '11111111-1111-4111-8111-222222222222', 'EARBUD-BLK-01', 'Midnight Black', 3200000.00, 'ACTIVE')
ON CONFLICT (id) DO NOTHING;

INSERT INTO product_images (id, product_id, image_url, is_primary, sort_order)
VALUES
  ('cccccccc-1111-4111-8111-111111111111', '11111111-1111-4111-8111-222222222222', 'https://cdn.nexus.com/products/earbuds-primary.jpg', true, 0)
ON CONFLICT (id) DO NOTHING;

-- 4. Negative test cases: DRAFT, INACTIVE, and soft-deleted products (must not appear in public GET)
INSERT INTO products (id, category_id, seller_id, name, description, condition, display_price, status, created_at)
VALUES (
  '11111111-1111-4111-8111-333333333333',
  '22222222-2222-4222-8222-222222222222',
  '33333333-3333-4333-8333-333333333333',
  'Draft Product (Must be filtered)',
  'Draft item.',
  'NEW',
  1000000.00,
  'DRAFT',
  '2026-10-10 12:00:00+00'
) ON CONFLICT (id) DO NOTHING;

INSERT INTO products (id, category_id, seller_id, name, description, condition, display_price, status, created_at)
VALUES (
  '11111111-1111-4111-8111-444444444444',
  '22222222-2222-4222-8222-222222222222',
  '33333333-3333-4333-8333-333333333333',
  'Inactive Product (Must be filtered)',
  'Inactive item.',
  'NEW',
  1000000.00,
  'INACTIVE',
  '2026-10-10 13:00:00+00'
) ON CONFLICT (id) DO NOTHING;

INSERT INTO products (id, category_id, seller_id, name, description, condition, display_price, status, created_at, deleted_at)
VALUES (
  '11111111-1111-4111-8111-555555555555',
  '22222222-2222-4222-8222-222222222222',
  '33333333-3333-4333-8333-333333333333',
  'Deleted Product (Must be filtered)',
  'Deleted item.',
  'NEW',
  1000000.00,
  'ACTIVE',
  '2026-10-10 14:00:00+00',
  '2026-10-10 15:00:00+00'
) ON CONFLICT (id) DO NOTHING;
