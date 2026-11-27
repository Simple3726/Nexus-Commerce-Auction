-- =====================================================================
-- catalog-service :: V19__add_category_slug_and_vietnamese_names.sql
-- 1. Ensure all remaining English GLOBAL category names are localized to Vietnamese
-- 2. Add SEO slug column to catalog_svc.categories, backfill unique slugs, and add unique indexes
-- =====================================================================

SET search_path TO catalog_svc, extensions, public;

-- 1. Add slug column and partial unique indexes BEFORE any DML on categories
--    (avoids PostgreSQL 55006 pending deferred trigger events error from V6 triggers)
ALTER TABLE catalog_svc.categories
    ADD COLUMN IF NOT EXISTS slug VARCHAR(180);

CREATE UNIQUE INDEX IF NOT EXISTS uq_categories_global_slug
    ON catalog_svc.categories (slug)
    WHERE scope = 'GLOBAL' AND deleted_at IS NULL AND slug IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_categories_store_slug
    ON catalog_svc.categories (seller_id, slug)
    WHERE scope = 'STORE' AND deleted_at IS NULL AND slug IS NOT NULL;

-- 2. Localize remaining English Level 3 GLOBAL categories to Vietnamese
UPDATE catalog_svc.categories
SET name = 'Sony (Alpha / Mirrorless / Ống kính)', updated_at = CURRENT_TIMESTAMP
WHERE (id = '40000000-0000-0000-0000-000000000002' OR (scope = 'GLOBAL' AND name = 'Sony (Alpha / Mirrorless / Lenses)'))
  AND deleted_at IS NULL;

UPDATE catalog_svc.categories
SET name = 'Áo sơ mi & Áo polo', updated_at = CURRENT_TIMESTAMP
WHERE (id = '50000000-0000-0000-0000-000000000003' OR (scope = 'GLOBAL' AND name = 'Shirts & Polos'))
  AND deleted_at IS NULL;

UPDATE catalog_svc.categories
SET name = 'Áo khoác & Áo bomber', updated_at = CURRENT_TIMESTAMP
WHERE (id = '50000000-0000-0000-0000-000000000004' OR (scope = 'GLOBAL' AND name = 'Jackets & Outerwear'))
  AND deleted_at IS NULL;

UPDATE catalog_svc.categories
SET name = 'Quần âu & Quần jean', updated_at = CURRENT_TIMESTAMP
WHERE (id = '50000000-0000-0000-0000-000000000005' OR (scope = 'GLOBAL' AND name = 'Pants & Denim'))
  AND deleted_at IS NULL;

UPDATE catalog_svc.categories
SET name = 'Đầm & Váy dạ hội', updated_at = CURRENT_TIMESTAMP
WHERE (id = '50000000-0000-0000-0000-000000000007' OR (scope = 'GLOBAL' AND name = 'Dresses & Gowns'))
  AND deleted_at IS NULL;

UPDATE catalog_svc.categories
SET name = 'Túi xách & Phụ kiện cao cấp', updated_at = CURRENT_TIMESTAMP
WHERE (id = '50000000-0000-0000-0000-000000000008' OR (scope = 'GLOBAL' AND name = 'Bags & Accessories'))
  AND deleted_at IS NULL;

UPDATE catalog_svc.categories
SET name = 'Sneaker phiên bản giới hạn', updated_at = CURRENT_TIMESTAMP
WHERE (id = '50000000-0000-0000-0000-000000000010' OR (scope = 'GLOBAL' AND name = 'Limited Sneakers'))
  AND deleted_at IS NULL;

UPDATE catalog_svc.categories
SET name = 'Nến thơm & Tinh dầu', updated_at = CURRENT_TIMESTAMP
WHERE (id = '60000000-0000-0000-0000-000000000003' OR (scope = 'GLOBAL' AND name = 'Scented Candles & Essential Oils'))
  AND deleted_at IS NULL;

UPDATE catalog_svc.categories
SET name = 'Đèn trang trí không gian', updated_at = CURRENT_TIMESTAMP
WHERE (id = '60000000-0000-0000-0000-000000000004' OR (scope = 'GLOBAL' AND name = 'Ambient & Decorative Lighting'))
  AND deleted_at IS NULL;

UPDATE catalog_svc.categories
SET name = 'Bộ chén dĩa & Cốc gốm sứ', updated_at = CURRENT_TIMESTAMP
WHERE (id = '60000000-0000-0000-0000-000000000006' OR (scope = 'GLOBAL' AND name = 'Ceramic Tableware & Cups'))
  AND deleted_at IS NULL;

-- 3. Backfill unique SEO slugs for all active categories (and deterministic slugs for remaining rows)
WITH normalized AS (
    SELECT
        id,
        scope,
        seller_id,
        deleted_at,
        created_at,
        COALESCE(
            NULLIF(
                trim(both '-' FROM regexp_replace(
                    lower(catalog_svc.f_unaccent(replace(replace(name, 'đ', 'd'), 'Đ', 'd'))),
                    '[^a-z0-9]+',
                    '-',
                    'g'
                )),
                ''
            ),
            id::text
        ) AS base_slug
    FROM catalog_svc.categories
),
ranked AS (
    SELECT
        id,
        deleted_at,
        left(base_slug, 165) AS truncated_slug,
        ROW_NUMBER() OVER (
            PARTITION BY
                COALESCE(scope, 'GLOBAL'),
                COALESCE(seller_id, '00000000-0000-0000-0000-000000000000'::uuid),
                left(base_slug, 165)
            ORDER BY
                CASE WHEN deleted_at IS NULL THEN 0 ELSE 1 END,
                created_at ASC,
                id ASC
        ) AS rn
    FROM normalized
)
UPDATE catalog_svc.categories c
SET slug = CASE
        WHEN r.deleted_at IS NOT NULL THEN NULL
        WHEN r.rn = 1 THEN r.truncated_slug
        ELSE r.truncated_slug || '-' || r.rn
    END
FROM ranked r
WHERE c.id = r.id;
