-- =====================================================================
-- catalog-service :: V8__seed_seller_store_categories.sql
-- Seed approved STORE categories for active seller (18f6fc85-5060-4e71-bfec-7754443e1922)
-- =====================================================================

SET search_path TO catalog_svc, public;

-- 0. Ensure target GLOBAL categories exist (required for fresh environments / CI)
INSERT INTO categories (id, parent_id, name, level, scope, seller_id, status)
VALUES 
    ('00000000-0000-0000-0000-000000000002', NULL, 'Precision Audio & Studio Gear', 1, 'GLOBAL', NULL, 'ACTIVE'),
    ('00000000-0000-0000-0000-000000000003', NULL, 'Keyboards & Peripherals', 1, 'GLOBAL', NULL, 'ACTIVE')
ON CONFLICT (id) DO NOTHING;

-- 1. Store Category 1: Audio & Studio Gear
INSERT INTO categories (id, parent_id, name, level, scope, seller_id, status)
VALUES (
    '38f6fc85-5060-4e71-bfec-7754443e1001',
    NULL,
    'Audio & Acoustics Studio',
    1,
    'STORE',
    '18f6fc85-5060-4e71-bfec-7754443e1922',
    'ACTIVE'
) ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name;

INSERT INTO store_category_global_mappings (
    store_category_id,
    global_category_id,
    status,
    requested_by,
    requested_at,
    reviewed_by,
    reviewed_at,
    review_reason,
    version
)
VALUES (
    '38f6fc85-5060-4e71-bfec-7754443e1001',
    '00000000-0000-0000-0000-000000000002',
    'APPROVED',
    '18f6fc85-5060-4e71-bfec-7754443e1922',
    CURRENT_TIMESTAMP,
    '18f6fc85-5060-4e71-bfec-7754443e1922',
    CURRENT_TIMESTAMP,
    'Pre-approved seed store category for active seller testing',
    0
) ON CONFLICT (store_category_id) DO NOTHING;

-- 2. Store Category 2: Keyboards & Peripherals
INSERT INTO categories (id, parent_id, name, level, scope, seller_id, status)
VALUES (
    '38f6fc85-5060-4e71-bfec-7754443e1002',
    NULL,
    'Keyboards & Accessories Store',
    1,
    'STORE',
    '18f6fc85-5060-4e71-bfec-7754443e1922',
    'ACTIVE'
) ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name;

INSERT INTO store_category_global_mappings (
    store_category_id,
    global_category_id,
    status,
    requested_by,
    requested_at,
    reviewed_by,
    reviewed_at,
    review_reason,
    version
)
VALUES (
    '38f6fc85-5060-4e71-bfec-7754443e1002',
    '00000000-0000-0000-0000-000000000003',
    'APPROVED',
    '18f6fc85-5060-4e71-bfec-7754443e1922',
    CURRENT_TIMESTAMP,
    '18f6fc85-5060-4e71-bfec-7754443e1922',
    CURRENT_TIMESTAMP,
    'Pre-approved seed store category for active seller testing',
    0
) ON CONFLICT (store_category_id) DO NOTHING;
