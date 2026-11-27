-- =====================================================================
-- catalog-service :: V20__align_seed_products_to_subcategories.sql
-- 1. Add missing Level-2 / Level-3 GLOBAL subcategories for Electronics, Keyboards, Audio, Home & Living
-- 2. Map seed STORE categories & reassign all 67 public products to matching Level-3 GLOBAL subcategories
-- 3. Remap "Áo sơ mi nam" product from duplicate root category to "Thời trang Nam > Áo sơ mi & Áo polo"
-- =====================================================================

SET search_path TO catalog_svc, extensions, public;

-- 1. Ensure missing GLOBAL Level-2 & Level-3 subcategories exist with Vietnamese names & unique slugs

-- 1a. Bàn phím cơ & Phụ kiện (00000000-0000-0000-0000-000000000003)
INSERT INTO catalog_svc.categories (id, parent_id, name, slug, level, status, scope, seller_id, domain_type)
SELECT '30000000-0000-0000-0000-000000000005', '00000000-0000-0000-0000-000000000003',
       'Chuột & Phụ kiện Gaming', 'chuot-phu-kien-gaming', 2, 'ACTIVE', 'GLOBAL', NULL, 'STANDARD'
WHERE EXISTS (
    SELECT 1 FROM catalog_svc.categories
    WHERE id = '00000000-0000-0000-0000-000000000003' AND scope = 'GLOBAL' AND deleted_at IS NULL
)
ON CONFLICT (id) DO NOTHING;

INSERT INTO catalog_svc.categories (id, parent_id, name, slug, level, status, scope, seller_id, domain_type)
SELECT '30000000-0000-0000-0000-000000000006', '30000000-0000-0000-0000-000000000005',
       'Chuột & Lót chuột Gaming', 'chuot-lot-chuot-gaming', 3, 'ACTIVE', 'GLOBAL', NULL, 'STANDARD'
WHERE EXISTS (
    SELECT 1 FROM catalog_svc.categories
    WHERE id = '30000000-0000-0000-0000-000000000005' AND scope = 'GLOBAL' AND deleted_at IS NULL
)
ON CONFLICT (id) DO NOTHING;

-- 1b. Điện tử & Công nghệ (151dd1f5-ed4c-4043-9aac-95ca45084276)
INSERT INTO catalog_svc.categories (id, parent_id, name, slug, level, status, scope, seller_id, domain_type)
SELECT '40000000-0000-0000-0000-000000000010', '151dd1f5-ed4c-4043-9aac-95ca45084276',
       'Laptop, Tablet & Thiết bị số', 'laptop-tablet-thiet-bi-so', 2, 'ACTIVE', 'GLOBAL', NULL, 'STANDARD'
WHERE EXISTS (
    SELECT 1 FROM catalog_svc.categories
    WHERE id = '151dd1f5-ed4c-4043-9aac-95ca45084276' AND scope = 'GLOBAL' AND deleted_at IS NULL
)
ON CONFLICT (id) DO NOTHING;

INSERT INTO catalog_svc.categories (id, parent_id, name, slug, level, status, scope, seller_id, domain_type)
SELECT '40000000-0000-0000-0000-000000000011', '40000000-0000-0000-0000-000000000010',
       'Laptop & Màn hình đồ họa', 'laptop-man-hinh-do-hoa', 3, 'ACTIVE', 'GLOBAL', NULL, 'STANDARD'
WHERE EXISTS (
    SELECT 1 FROM catalog_svc.categories
    WHERE id = '40000000-0000-0000-0000-000000000010' AND scope = 'GLOBAL' AND deleted_at IS NULL
)
ON CONFLICT (id) DO NOTHING;

INSERT INTO catalog_svc.categories (id, parent_id, name, slug, level, status, scope, seller_id, domain_type)
SELECT '40000000-0000-0000-0000-000000000012', '40000000-0000-0000-0000-000000000010',
       'Tablet & Đồng hồ thông minh', 'tablet-dong-ho-thong-minh', 3, 'ACTIVE', 'GLOBAL', NULL, 'STANDARD'
WHERE EXISTS (
    SELECT 1 FROM catalog_svc.categories
    WHERE id = '40000000-0000-0000-0000-000000000010' AND scope = 'GLOBAL' AND deleted_at IS NULL
)
ON CONFLICT (id) DO NOTHING;

INSERT INTO catalog_svc.categories (id, parent_id, name, slug, level, status, scope, seller_id, domain_type)
SELECT '40000000-0000-0000-0000-000000000013', '40000000-0000-0000-0000-000000000010',
       'Gaming & Flycam', 'gaming-flycam', 3, 'ACTIVE', 'GLOBAL', NULL, 'STANDARD'
WHERE EXISTS (
    SELECT 1 FROM catalog_svc.categories
    WHERE id = '40000000-0000-0000-0000-000000000010' AND scope = 'GLOBAL' AND deleted_at IS NULL
)
ON CONFLICT (id) DO NOTHING;

-- 1c. Thiết bị Âm thanh & Phòng thu -> Thiết bị âm thanh (20000000-0000-0000-0000-000000000001)
INSERT INTO catalog_svc.categories (id, parent_id, name, slug, level, status, scope, seller_id, domain_type)
SELECT '20000000-0000-0000-0000-000000000005', '20000000-0000-0000-0000-000000000001',
       'Micro & Thiết bị thu âm', 'micro-thiet-bi-thu-am', 3, 'ACTIVE', 'GLOBAL', NULL, 'STANDARD'
WHERE EXISTS (
    SELECT 1 FROM catalog_svc.categories
    WHERE id = '20000000-0000-0000-0000-000000000001' AND scope = 'GLOBAL' AND deleted_at IS NULL
)
ON CONFLICT (id) DO NOTHING;

-- 1d. Nhà cửa & Đời sống (60000000-0000-0000-0000-000000000001)
INSERT INTO catalog_svc.categories (id, parent_id, name, slug, level, status, scope, seller_id, domain_type)
SELECT '60000000-0000-0000-0000-000000000010', '60000000-0000-0000-0000-000000000001',
       'Gia dụng thông minh', 'gia-dung-thong-minh', 2, 'ACTIVE', 'GLOBAL', NULL, 'STANDARD'
WHERE EXISTS (
    SELECT 1 FROM catalog_svc.categories
    WHERE id = '60000000-0000-0000-0000-000000000001' AND scope = 'GLOBAL' AND deleted_at IS NULL
)
ON CONFLICT (id) DO NOTHING;

INSERT INTO catalog_svc.categories (id, parent_id, name, slug, level, status, scope, seller_id, domain_type)
SELECT '60000000-0000-0000-0000-000000000011', '60000000-0000-0000-0000-000000000010',
       'Máy hút bụi & Lọc không khí', 'may-hut-bui-loc-khong-khi', 3, 'ACTIVE', 'GLOBAL', NULL, 'STANDARD'
WHERE EXISTS (
    SELECT 1 FROM catalog_svc.categories
    WHERE id = '60000000-0000-0000-0000-000000000010' AND scope = 'GLOBAL' AND deleted_at IS NULL
)
ON CONFLICT (id) DO NOTHING;

INSERT INTO catalog_svc.categories (id, parent_id, name, slug, level, status, scope, seller_id, domain_type)
SELECT '60000000-0000-0000-0000-000000000012', '60000000-0000-0000-0000-000000000010',
       'Chăm sóc cá nhân & Làm đẹp', 'cham-soc-ca-nhan-lam-dep', 3, 'ACTIVE', 'GLOBAL', NULL, 'STANDARD'
WHERE EXISTS (
    SELECT 1 FROM catalog_svc.categories
    WHERE id = '60000000-0000-0000-0000-000000000010' AND scope = 'GLOBAL' AND deleted_at IS NULL
)
ON CONFLICT (id) DO NOTHING;

INSERT INTO catalog_svc.categories (id, parent_id, name, slug, level, status, scope, seller_id, domain_type)
SELECT '60000000-0000-0000-0000-000000000007', '60000000-0000-0000-0000-000000000005',
       'Thiết bị pha chế & Nhà bếp', 'thiet-bi-pha-che-nha-bep', 3, 'ACTIVE', 'GLOBAL', NULL, 'STANDARD'
WHERE EXISTS (
    SELECT 1 FROM catalog_svc.categories
    WHERE id = '60000000-0000-0000-0000-000000000005' AND scope = 'GLOBAL' AND deleted_at IS NULL
)
ON CONFLICT (id) DO NOTHING;

INSERT INTO catalog_svc.categories (id, parent_id, name, slug, level, status, scope, seller_id, domain_type)
SELECT '60000000-0000-0000-0000-000000000008', '60000000-0000-0000-0000-000000000002',
       'Nội thất & Decor phòng khách', 'noi-that-decor-phong-khach', 3, 'ACTIVE', 'GLOBAL', NULL, 'STANDARD'
WHERE EXISTS (
    SELECT 1 FROM catalog_svc.categories
    WHERE id = '60000000-0000-0000-0000-000000000002' AND scope = 'GLOBAL' AND deleted_at IS NULL
)
ON CONFLICT (id) DO NOTHING;

-- 2 & 3. Create approved STORE categories mapped to Level-3 GLOBAL subcategories & reassign products
DO $$
DECLARE
    v_seed_seller_id CONSTANT UUID := '18f6fc85-5060-4e71-bfec-7754443e1922';

    -- Helper mapping spec: (store_cat_id, store_cat_name, store_cat_slug, target_global_id)
    v_store_specs TEXT[][] := ARRAY[
        -- Keyboards
        ['38f6fc85-5060-4e71-bfec-7754443e2001', 'Bàn phím cơ Custom Store',          'ban-phim-co-custom-store',          '30000000-0000-0000-0000-000000000002'],
        ['38f6fc85-5060-4e71-bfec-7754443e2002', 'Keycap & Switch Store',             'keycap-switch-store',               '30000000-0000-0000-0000-000000000003'],
        ['38f6fc85-5060-4e71-bfec-7754443e2003', 'Chuột & Lót chuột Gaming Store',    'chuot-lot-chuot-gaming-store',      '30000000-0000-0000-0000-000000000006'],
        -- Electronics
        ['38f6fc85-5060-4e71-bfec-7754443e2004', 'Apple iOS Store',                   'apple-ios-store',                   'b4ab4f30-4089-413d-ba99-0a2aee4ec89f'],
        ['38f6fc85-5060-4e71-bfec-7754443e2005', 'Samsung Galaxy Store',              'samsung-galaxy-store',              '5e7709d8-2624-4fcc-9fe9-88b29fa510d1'],
        ['38f6fc85-5060-4e71-bfec-7754443e2006', 'Máy ảnh Sony Alpha Store',          'may-anh-sony-alpha-store',          '40000000-0000-0000-0000-000000000002'],
        ['38f6fc85-5060-4e71-bfec-7754443e2007', 'Máy ảnh Fujifilm & Nikon Store',    'may-anh-fujifilm-nikon-store',      '40000000-0000-0000-0000-000000000004'],
        ['38f6fc85-5060-4e71-bfec-7754443e2008', 'Laptop & Màn hình đồ họa Store',    'laptop-man-hinh-do-hoa-store',      '40000000-0000-0000-0000-000000000011'],
        ['38f6fc85-5060-4e71-bfec-7754443e2009', 'Tablet & Smartwatch Store',         'tablet-smartwatch-store',           '40000000-0000-0000-0000-000000000012'],
        ['38f6fc85-5060-4e71-bfec-7754443e2010', 'Gaming & Flycam Store',             'gaming-flycam-store',               '40000000-0000-0000-0000-000000000013'],
        -- Audio
        ['38f6fc85-5060-4e71-bfec-7754443e2011', 'Tai nghe Hi-Fi Studio Store',       'tai-nghe-hi-fi-studio-store',       '20000000-0000-0000-0000-000000000002'],
        ['38f6fc85-5060-4e71-bfec-7754443e2012', 'Loa kiểm âm phòng thu Store',       'loa-kiem-am-phong-thu-store',       '20000000-0000-0000-0000-000000000003'],
        ['38f6fc85-5060-4e71-bfec-7754443e2013', 'DAC & Audio Interface Store',       'dac-audio-interface-store',         '20000000-0000-0000-0000-000000000004'],
        ['38f6fc85-5060-4e71-bfec-7754443e2014', 'Micro & Thu âm Studio Store',       'micro-thu-am-studio-store',         '20000000-0000-0000-0000-000000000005'],
        -- Watches
        ['38f6fc85-5060-4e71-bfec-7754443e2015', 'Đồng hồ Chronograph Store',         'dong-ho-chronograph-store',         '10000000-0000-0000-0000-000000000002'],
        ['38f6fc85-5060-4e71-bfec-7754443e2016', 'Đồng hồ Automatic Store',           'dong-ho-automatic-store',           '10000000-0000-0000-0000-000000000003'],
        ['38f6fc85-5060-4e71-bfec-7754443e2017', 'Đồng hồ lặn Diver 300m+ Store',     'dong-ho-lan-diver-300m-store',      '10000000-0000-0000-0000-000000000004'],
        -- Real Estate
        ['38f6fc85-5060-4e71-bfec-7754443e2018', 'Penthouse & Duplex Store',          'penthouse-duplex-store',            '70000000-0000-0000-0000-000000000003'],
        ['38f6fc85-5060-4e71-bfec-7754443e2019', 'Biệt thự ven sông Store',           'biet-thu-ven-song-store',           '70000000-0000-0000-0000-000000000006'],
        ['38f6fc85-5060-4e71-bfec-7754443e2020', 'Căn hộ chung cư cao cấp Store',     'can-ho-chung-cu-cao-cap-store',     '70000000-0000-0000-0000-000000000004'],
        ['38f6fc85-5060-4e71-bfec-7754443e2021', 'Shophouse & Văn phòng Store',       'shophouse-van-phong-store',         '70000000-0000-0000-0000-000000000012'],
        ['38f6fc85-5060-4e71-bfec-7754443e2022', 'Đất nền dự án Store',               'dat-nen-du-an-store',               '70000000-0000-0000-0000-000000000009'],
        -- Home & Living
        ['38f6fc85-5060-4e71-bfec-7754443e2023', 'Nến thơm & Tinh dầu Store',         'nen-thom-tinh-dau-store',           '60000000-0000-0000-0000-000000000003'],
        ['38f6fc85-5060-4e71-bfec-7754443e2024', 'Đèn trang trí không gian Store',    'den-trang-tri-khong-gian-store',    '60000000-0000-0000-0000-000000000004'],
        ['38f6fc85-5060-4e71-bfec-7754443e2025', 'Gốm sứ & Bộ ấm chén Store',         'gom-su-bo-am-chen-store',           '60000000-0000-0000-0000-000000000006'],
        ['38f6fc85-5060-4e71-bfec-7754443e2026', 'Thiết bị pha chế & Nhà bếp Store',  'thiet-bi-pha-che-nha-bep-store',    '60000000-0000-0000-0000-000000000007'],
        ['38f6fc85-5060-4e71-bfec-7754443e2027', 'Nội thất & Decor phòng khách Store','noi-that-decor-phong-khach-store',  '60000000-0000-0000-0000-000000000008'],
        ['38f6fc85-5060-4e71-bfec-7754443e2028', 'Máy hút bụi & Lọc không khí Store', 'may-hut-bui-loc-khong-khi-store',   '60000000-0000-0000-0000-000000000011'],
        ['38f6fc85-5060-4e71-bfec-7754443e2029', 'Chăm sóc cá nhân & Làm đẹp Store',  'cham-soc-ca-nhan-lam-dep-store',    '60000000-0000-0000-0000-000000000012']
    ];

    v_product_assignments TEXT[][] := ARRAY[
        -- Keyboards (10)
        ['30000001-0000-4000-8000-000000000001', '38f6fc85-5060-4e71-bfec-7754443e2001'],
        ['30000001-0000-4000-8000-000000000002', '38f6fc85-5060-4e71-bfec-7754443e2001'],
        ['30000001-0000-4000-8000-000000000005', '38f6fc85-5060-4e71-bfec-7754443e2001'],
        ['30000001-0000-4000-8000-000000000006', '38f6fc85-5060-4e71-bfec-7754443e2001'],
        ['30000001-0000-4000-8000-000000000009', '38f6fc85-5060-4e71-bfec-7754443e2001'],
        ['30000001-0000-4000-8000-000000000004', '38f6fc85-5060-4e71-bfec-7754443e2002'],
        ['30000001-0000-4000-8000-000000000008', '38f6fc85-5060-4e71-bfec-7754443e2002'],
        ['30000001-0000-4000-8000-000000000003', '38f6fc85-5060-4e71-bfec-7754443e2003'],
        ['30000001-0000-4000-8000-000000000007', '38f6fc85-5060-4e71-bfec-7754443e2003'],
        ['30000001-0000-4000-8000-000000000010', '38f6fc85-5060-4e71-bfec-7754443e2003'],
        -- Electronics (10)
        ['40000001-0000-4000-8000-000000000001', '38f6fc85-5060-4e71-bfec-7754443e2004'],
        ['40000001-0000-4000-8000-000000000002', '38f6fc85-5060-4e71-bfec-7754443e2005'],
        ['40000001-0000-4000-8000-000000000004', '38f6fc85-5060-4e71-bfec-7754443e2006'],
        ['40000001-0000-4000-8000-000000000007', '38f6fc85-5060-4e71-bfec-7754443e2007'],
        ['40000001-0000-4000-8000-000000000003', '38f6fc85-5060-4e71-bfec-7754443e2008'],
        ['40000001-0000-4000-8000-000000000010', '38f6fc85-5060-4e71-bfec-7754443e2008'],
        ['40000001-0000-4000-8000-000000000005', '38f6fc85-5060-4e71-bfec-7754443e2009'],
        ['40000001-0000-4000-8000-000000000009', '38f6fc85-5060-4e71-bfec-7754443e2009'],
        ['40000001-0000-4000-8000-000000000006', '38f6fc85-5060-4e71-bfec-7754443e2010'],
        ['40000001-0000-4000-8000-000000000008', '38f6fc85-5060-4e71-bfec-7754443e2010'],
        -- Audio (10)
        ['50000001-0000-4000-8000-000000000001', '38f6fc85-5060-4e71-bfec-7754443e2011'],
        ['50000001-0000-4000-8000-000000000005', '38f6fc85-5060-4e71-bfec-7754443e2011'],
        ['50000001-0000-4000-8000-000000000008', '38f6fc85-5060-4e71-bfec-7754443e2011'],
        ['50000001-0000-4000-8000-000000000004', '38f6fc85-5060-4e71-bfec-7754443e2012'],
        ['50000001-0000-4000-8000-000000000009', '38f6fc85-5060-4e71-bfec-7754443e2012'],
        ['50000001-0000-4000-8000-000000000003', '38f6fc85-5060-4e71-bfec-7754443e2013'],
        ['50000001-0000-4000-8000-000000000006', '38f6fc85-5060-4e71-bfec-7754443e2013'],
        ['50000001-0000-4000-8000-000000000002', '38f6fc85-5060-4e71-bfec-7754443e2014'],
        ['50000001-0000-4000-8000-000000000007', '38f6fc85-5060-4e71-bfec-7754443e2014'],
        ['50000001-0000-4000-8000-000000000010', '38f6fc85-5060-4e71-bfec-7754443e2014'],
        -- Watches (10)
        ['60000001-0000-4000-8000-000000000002', '38f6fc85-5060-4e71-bfec-7754443e2015'],
        ['60000001-0000-4000-8000-000000000001', '38f6fc85-5060-4e71-bfec-7754443e2016'],
        ['60000001-0000-4000-8000-000000000003', '38f6fc85-5060-4e71-bfec-7754443e2016'],
        ['60000001-0000-4000-8000-000000000006', '38f6fc85-5060-4e71-bfec-7754443e2016'],
        ['60000001-0000-4000-8000-000000000007', '38f6fc85-5060-4e71-bfec-7754443e2016'],
        ['60000001-0000-4000-8000-000000000008', '38f6fc85-5060-4e71-bfec-7754443e2016'],
        ['60000001-0000-4000-8000-000000000004', '38f6fc85-5060-4e71-bfec-7754443e2017'],
        ['60000001-0000-4000-8000-000000000005', '38f6fc85-5060-4e71-bfec-7754443e2017'],
        ['60000001-0000-4000-8000-000000000009', '38f6fc85-5060-4e71-bfec-7754443e2017'],
        ['60000001-0000-4000-8000-000000000010', '38f6fc85-5060-4e71-bfec-7754443e2017'],
        -- Real Estate (6)
        ['70000001-0000-4000-8000-000000000001', '38f6fc85-5060-4e71-bfec-7754443e2018'],
        ['70000001-0000-4000-8000-000000000002', '38f6fc85-5060-4e71-bfec-7754443e2019'],
        ['70000001-0000-4000-8000-000000000003', '38f6fc85-5060-4e71-bfec-7754443e2020'],
        ['70000001-0000-4000-8000-000000000005', '38f6fc85-5060-4e71-bfec-7754443e2020'],
        ['70000001-0000-4000-8000-000000000004', '38f6fc85-5060-4e71-bfec-7754443e2021'],
        ['70000001-0000-4000-8000-000000000006', '38f6fc85-5060-4e71-bfec-7754443e2022'],
        -- Home & Living (10)
        ['80000001-0000-4000-8000-000000000003', '38f6fc85-5060-4e71-bfec-7754443e2023'],
        ['80000001-0000-4000-8000-000000000007', '38f6fc85-5060-4e71-bfec-7754443e2024'],
        ['80000001-0000-4000-8000-000000000008', '38f6fc85-5060-4e71-bfec-7754443e2025'],
        ['80000001-0000-4000-8000-000000000005', '38f6fc85-5060-4e71-bfec-7754443e2026'],
        ['80000001-0000-4000-8000-000000000006', '38f6fc85-5060-4e71-bfec-7754443e2026'],
        ['80000001-0000-4000-8000-000000000001', '38f6fc85-5060-4e71-bfec-7754443e2027'],
        ['80000001-0000-4000-8000-000000000010', '38f6fc85-5060-4e71-bfec-7754443e2027'],
        ['80000001-0000-4000-8000-000000000002', '38f6fc85-5060-4e71-bfec-7754443e2028'],
        ['80000001-0000-4000-8000-000000000004', '38f6fc85-5060-4e71-bfec-7754443e2028'],
        ['80000001-0000-4000-8000-000000000009', '38f6fc85-5060-4e71-bfec-7754443e2029']
    ];

    v_idx INT;
    v_store_id UUID;
    v_store_name TEXT;
    v_store_slug TEXT;
    v_global_id UUID;
    v_prod_id UUID;
    v_prod_seller_id UUID;
    v_fashion_store_id CONSTANT UUID := 'a9679418-c665-42d8-a8bc-92e7103a30b4';
    v_fashion_global_id CONSTANT UUID := '50000000-0000-0000-0000-000000000003';
    v_fashion_parent_id UUID;
    v_fashion_has_children BOOLEAN;
    v_fashion_seller_id UUID;
BEGIN
    -- Create STORE categories + APPROVED mappings for each target GLOBAL Level-3 category
    FOR v_idx IN 1..array_length(v_store_specs, 1) LOOP
        v_store_id   := v_store_specs[v_idx][1]::uuid;
        v_store_name := v_store_specs[v_idx][2];
        v_store_slug := v_store_specs[v_idx][3];
        v_global_id  := v_store_specs[v_idx][4]::uuid;

        IF EXISTS (
            SELECT 1 FROM catalog_svc.categories
            WHERE id = v_global_id AND scope = 'GLOBAL' AND status = 'ACTIVE' AND deleted_at IS NULL
        ) THEN
            INSERT INTO catalog_svc.categories (
                id, parent_id, name, slug, level, status, scope, seller_id, domain_type
            ) VALUES (
                v_store_id, NULL, v_store_name, v_store_slug, 1, 'ACTIVE', 'STORE', v_seed_seller_id, 'STANDARD'
            )
            ON CONFLICT (id) DO UPDATE
            SET name = EXCLUDED.name,
                slug = EXCLUDED.slug,
                status = 'ACTIVE',
                deleted_at = NULL;

            INSERT INTO catalog_svc.store_category_global_mappings (
                store_category_id, global_category_id, status,
                requested_by, requested_at, request_reason,
                reviewed_by, reviewed_at, review_reason, version
            ) VALUES (
                v_store_id, v_global_id, 'APPROVED',
                v_seed_seller_id, CURRENT_TIMESTAMP, 'Align seed products to GLOBAL Level-3 subcategory',
                v_seed_seller_id, CURRENT_TIMESTAMP, 'Auto-approved subcategory alignment (V20)', 0
            )
            ON CONFLICT (store_category_id) DO UPDATE
            SET global_category_id = EXCLUDED.global_category_id,
                status = 'APPROVED',
                reviewed_by = v_seed_seller_id,
                reviewed_at = CURRENT_TIMESTAMP,
                review_reason = 'Auto-approved subcategory alignment (V20)',
                updated_at = CURRENT_TIMESTAMP;
        END IF;
    END LOOP;

    -- Reassign the 56 products under seed seller to their matching STORE categories
    FOR v_idx IN 1..array_length(v_product_assignments, 1) LOOP
        v_prod_id  := v_product_assignments[v_idx][1]::uuid;
        v_store_id := v_product_assignments[v_idx][2]::uuid;

        SELECT seller_id INTO v_prod_seller_id
        FROM catalog_svc.products
        WHERE id = v_prod_id AND deleted_at IS NULL;

        IF FOUND
           AND v_prod_seller_id = v_seed_seller_id
           AND EXISTS (SELECT 1 FROM catalog_svc.categories WHERE id = v_store_id AND scope = 'STORE') THEN
            UPDATE catalog_svc.products
            SET category_id = v_store_id,
                updated_at = CURRENT_TIMESTAMP
            WHERE id = v_prod_id;

            DELETE FROM catalog_svc.product_category_memberships
            WHERE product_id = v_prod_id;

            INSERT INTO catalog_svc.product_category_memberships (product_id, category_id, created_at, created_by)
            VALUES (v_prod_id, v_store_id, CURRENT_TIMESTAMP, v_seed_seller_id)
            ON CONFLICT (product_id, category_id) DO NOTHING;
        END IF;
    END LOOP;

    -- Remap "Áo sơ mi nam" (42d8e2ce-...) from duplicate root "Buôn bán thời trang nam nữ"
    -- to "Thời trang & Đồ hiệu xa xỉ > Thời trang Nam > Áo sơ mi & Áo polo"
    IF EXISTS (
        SELECT 1 FROM catalog_svc.categories
        WHERE id = v_fashion_global_id AND scope = 'GLOBAL' AND status = 'ACTIVE' AND deleted_at IS NULL
    ) AND EXISTS (
        SELECT 1 FROM catalog_svc.categories
        WHERE id = v_fashion_store_id AND scope = 'STORE' AND deleted_at IS NULL
    ) THEN
        SELECT parent_id, seller_id
        INTO v_fashion_parent_id, v_fashion_seller_id
        FROM catalog_svc.categories
        WHERE id = v_fashion_store_id;

        SELECT EXISTS (
            SELECT 1 FROM catalog_svc.categories WHERE parent_id = v_fashion_store_id AND deleted_at IS NULL
        ) INTO v_fashion_has_children;

        IF v_fashion_parent_id IS NULL AND NOT v_fashion_has_children THEN
            UPDATE catalog_svc.store_category_global_mappings
            SET global_category_id = v_fashion_global_id,
                status = 'APPROVED',
                reviewed_by = COALESCE(reviewed_by, v_fashion_seller_id),
                reviewed_at = COALESCE(reviewed_at, CURRENT_TIMESTAMP),
                review_reason = 'Remapped to Thời trang Nam > Áo sơ mi & Áo polo (V20)',
                updated_at = CURRENT_TIMESTAMP
            WHERE store_category_id = v_fashion_store_id;

            UPDATE catalog_svc.category_mapping_requests r
            SET global_category_id = v_fashion_global_id,
                status = 'APPROVED',
                updated_at = CURRENT_TIMESTAMP
            FROM catalog_svc.store_category_global_mappings m
            WHERE m.store_category_id = v_fashion_store_id
              AND r.id = m.current_request_id;
        END IF;
    END IF;
END $$;
