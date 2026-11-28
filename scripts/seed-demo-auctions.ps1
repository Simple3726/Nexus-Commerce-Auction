<#
.SYNOPSIS
    SCRUM-212: Seed & Reset 6 Demo Auction Scenarios (Idempotent, 1-command).
.DESCRIPTION
    Resets and seeds 6 multi-scenario demo auctions (ACTIVE bidding, ACTIVE Buy Now,
    ACTIVE Reserve Price, ACTIVE Anti-Sniping, SCHEDULED, SETTLED + AUCTION_WIN order),
    ensures demo accounts (buyer.vip@nexus.com, buyer.two@nexus.com), multi-angle
    product photos, sample inspection certificates, held Escrow deposits, and flushes
    auction Redis cache keys.
.USAGE
    .\scripts\seed-demo-auctions.ps1
    .\scripts\seed-demo-auctions.ps1 -AntiSnipingMinutes 3
#>
param(
    [int]$AntiSnipingMinutes = 3
)

$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $PSScriptRoot
$EnvFile = Join-Path $Root ".env"
if (-not (Test-Path $EnvFile)) {
    throw "Cannot find .env at $EnvFile"
}

$envMap = @{}
Get-Content $EnvFile | ForEach-Object {
    if ($_ -match '^([^#=]+)=(.*)$') {
        $envMap[$matches[1].Trim()] = $matches[2].Trim()
    }
}

$dbHost = $envMap['DB_HOST']
$dbPort = $envMap['DB_PORT']
$dbName = $envMap['DB_NAME']
$dbUser = $envMap['DB_USER']
$dbPass = $envMap['DB_PASSWORD']

Write-Host "[SCRUM-212] Preparing SQL seed for demo buyer accounts & 6 demo auctions..." -ForegroundColor Cyan

$sql = @"
-- ============================================================================
-- SCRUM-212: Idempotent Demo Auctions Seed & Reset (6 Multi-Scenario Lots)
-- ============================================================================
DO `$`$
DECLARE
    v_seller_id       UUID := '18f6fc85-5060-4e71-bfec-7754443e1922';
    v_store_id        UUID := '4ebec738-ee77-427c-b055-876561db8b05';
    v_seller_name     TEXT := 'Mai Văn Khánh Official Store';
    v_seller_avatar   TEXT := 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=200';
    v_buyer01_id      UUID := 'd0000000-0000-4000-8000-000000000001';
    v_buyer_vip_id    UUID;
    v_buyer_two_id    UUID;
    v_vip_wallet_id   UUID;
    v_two_wallet_id   UUID;
    v_b01_wallet_id   UUID;
    v_default_hash    TEXT := '`$2a`$10`$UlNSaCxF9v8q9NPaD7rrh.DSsGAYP7ov0rRIT4jwbDJA.G17KTTiu'; -- Password123!

    -- 6 Deterministic Demo Auction UUIDs
    v_auc1 UUID := 'a2120000-0000-4000-8000-000000000001';
    v_auc2 UUID := 'a2120000-0000-4000-8000-000000000002';
    v_auc3 UUID := 'a2120000-0000-4000-8000-000000000003';
    v_auc4 UUID := 'a2120000-0000-4000-8000-000000000004';
    v_auc5 UUID := 'a2120000-0000-4000-8000-000000000005';
    v_auc6 UUID := 'a2120000-0000-4000-8000-000000000006';

    -- Deterministic Deposit & Wallet Tx UUIDs
    v_dep1_b01 UUID := 'b2120000-0000-4000-8000-000000000011';
    v_dep1_two UUID := 'b2120000-0000-4000-8000-000000000012';
    v_dep2_two UUID := 'b2120000-0000-4000-8000-000000000022';
    v_dep3_b01 UUID := 'b2120000-0000-4000-8000-000000000031';
    v_dep3_two UUID := 'b2120000-0000-4000-8000-000000000032';
    v_dep4_two UUID := 'b2120000-0000-4000-8000-000000000042';
    v_dep4_vip UUID := 'b2120000-0000-4000-8000-000000000041';
    v_dep6_vip UUID := 'b2120000-0000-4000-8000-000000000061';

    v_tx1_b01  UUID := 'c2120000-0000-4000-8000-000000000011';
    v_tx1_two  UUID := 'c2120000-0000-4000-8000-000000000012';
    v_tx2_two  UUID := 'c2120000-0000-4000-8000-000000000022';
    v_tx3_b01  UUID := 'c2120000-0000-4000-8000-000000000031';
    v_tx3_two  UUID := 'c2120000-0000-4000-8000-000000000032';
    v_tx4_two  UUID := 'c2120000-0000-4000-8000-000000000042';
    v_tx4_vip  UUID := 'c2120000-0000-4000-8000-000000000041';
    v_tx6_vip  UUID := 'c2120000-0000-4000-8000-000000000061';

    v_order6_id UUID := 'f2120000-0000-4000-8000-000000000006';
BEGIN
    -- 1. Ensure buyer.vip & buyer.two exist and are ACTIVE (Password123!)
    SELECT id INTO v_buyer_vip_id FROM user_svc.users WHERE email = 'buyer.vip@nexus.com' LIMIT 1;
    IF v_buyer_vip_id IS NULL THEN
        v_buyer_vip_id := 'd2120000-0000-4000-8000-000000000001';
        INSERT INTO user_svc.users (id, full_name, email, phone, password_hash, role, reputation_score, auctions_won, total_tx, active, status, created_at, updated_at)
        VALUES (v_buyer_vip_id, 'Nguyễn Minh Khang (VIP)', 'buyer.vip@nexus.com', '0909111222', v_default_hash, 'BUYER', 98, 5, 12, true, 'ACTIVE', now(), now());
    ELSE
        UPDATE user_svc.users SET status = 'ACTIVE', active = true, role = 'BUYER', password_hash = v_default_hash, updated_at = now() WHERE id = v_buyer_vip_id;
    END IF;

    SELECT id INTO v_buyer_two_id FROM user_svc.users WHERE email = 'buyer.two@nexus.com' LIMIT 1;
    IF v_buyer_two_id IS NULL THEN
        v_buyer_two_id := 'd2120000-0000-4000-8000-000000000002';
        INSERT INTO user_svc.users (id, full_name, email, phone, password_hash, role, reputation_score, auctions_won, total_tx, active, status, created_at, updated_at)
        VALUES (v_buyer_two_id, 'Trần Hoàng Nam', 'buyer.two@nexus.com', '0909333444', v_default_hash, 'BUYER', 92, 2, 6, true, 'ACTIVE', now(), now());
    ELSE
        UPDATE user_svc.users SET status = 'ACTIVE', active = true, role = 'BUYER', password_hash = v_default_hash, updated_at = now() WHERE id = v_buyer_two_id;
    END IF;

    -- Ensure default shipping address for buyer.vip & buyer.two
    IF NOT EXISTS (SELECT 1 FROM user_svc.user_addresses WHERE user_id = v_buyer_vip_id AND is_default = true) THEN
        INSERT INTO user_svc.user_addresses (id, user_id, label, recipient_name, phone_number, province, ward, street_address, full_address, country, is_default, address_type, created_at, updated_at)
        VALUES ('e2120000-0000-4000-8000-000000000001', v_buyer_vip_id, 'Nhà riêng', 'Nguyễn Minh Khang', '0909111222', 'TP. Hồ Chí Minh', 'Phường Bến Nghé', '72 Lê Thánh Tôn, Quận 1', '72 Lê Thánh Tôn, Phường Bến Nghé, Quận 1, TP. Hồ Chí Minh', 'VN', true, 'SHIPPING', now(), now())
        ON CONFLICT (id) DO NOTHING;
    END IF;

    IF NOT EXISTS (SELECT 1 FROM user_svc.user_addresses WHERE user_id = v_buyer_two_id AND is_default = true) THEN
        INSERT INTO user_svc.user_addresses (id, user_id, label, recipient_name, phone_number, province, ward, street_address, full_address, country, is_default, address_type, created_at, updated_at)
        VALUES ('e2120000-0000-4000-8000-000000000002', v_buyer_two_id, 'Văn phòng', 'Trần Hoàng Nam', '0909333444', 'TP. Hồ Chí Minh', 'Phường Thảo Điền', '18 Xuân Thủy, TP. Thủ Đức', '18 Xuân Thủy, Phường Thảo Điền, TP. Thủ Đức, TP. Hồ Chí Minh', 'VN', true, 'SHIPPING', now(), now())
        ON CONFLICT (id) DO NOTHING;
    END IF;

    -- 2. Ensure BUYER wallets exist for buyer.vip, buyer.two, buyer01
    SELECT id INTO v_vip_wallet_id FROM user_svc.wallets WHERE user_id = v_buyer_vip_id AND type = 'BUYER' LIMIT 1;
    IF v_vip_wallet_id IS NULL THEN
        v_vip_wallet_id := 'e2120000-0000-4000-8000-000000000101';
        INSERT INTO user_svc.wallets (id, user_id, type, balance, hold_balance, currency, status, version, created_at, updated_at)
        VALUES (v_vip_wallet_id, v_buyer_vip_id, 'BUYER', 200000000.00, 0.00, 'VND', 'ACTIVE', 0, now(), now());
    END IF;

    SELECT id INTO v_two_wallet_id FROM user_svc.wallets WHERE user_id = v_buyer_two_id AND type = 'BUYER' LIMIT 1;
    IF v_two_wallet_id IS NULL THEN
        v_two_wallet_id := 'e2120000-0000-4000-8000-000000000102';
        INSERT INTO user_svc.wallets (id, user_id, type, balance, hold_balance, currency, status, version, created_at, updated_at)
        VALUES (v_two_wallet_id, v_buyer_two_id, 'BUYER', 150000000.00, 0.00, 'VND', 'ACTIVE', 0, now(), now());
    END IF;

    SELECT id INTO v_b01_wallet_id FROM user_svc.wallets WHERE user_id = v_buyer01_id AND type = 'BUYER' LIMIT 1;
    IF v_b01_wallet_id IS NULL THEN
        v_b01_wallet_id := 'e2120000-0000-4000-8000-000000000103';
        INSERT INTO user_svc.wallets (id, user_id, type, balance, hold_balance, currency, status, version, created_at, updated_at)
        VALUES (v_b01_wallet_id, v_buyer01_id, 'BUYER', 150000000.00, 0.00, 'VND', 'ACTIVE', 0, now(), now());
    END IF;

    -- 3. Reset any previous SCRUM-212 demo orders (respecting immutable order_status_history trigger), payments, wallet txs, bids, deposits, auctions
    DELETE FROM commerce_svc.payment_callback WHERE payment_id IN (
        SELECT payment_id FROM commerce_svc.payment WHERE order_id = v_order6_id
    );
    DELETE FROM commerce_svc.payment WHERE order_id = v_order6_id;
    DELETE FROM commerce_svc.invoice WHERE order_id = v_order6_id;

    -- Archive/detach any extra orders generated during a previous dry-run on demo auctions #1-#6
    UPDATE commerce_svc.orders
    SET auction_id = gen_random_uuid(),
        idempotency_key = 'DEMO-ARCHIVED-' || order_id::text,
        status = 'CANCELLED',
        cancel_reason = 'SCRUM-212 Demo dry-run reset',
        updated_at = now()
    WHERE auction_id IN (v_auc1, v_auc2, v_auc3, v_auc4, v_auc5, v_auc6)
      AND order_id <> v_order6_id;

    DELETE FROM user_svc.wallet_transactions
    WHERE reference_id LIKE 'a2120000-0000-4000-8000-0000000000%'
       OR hold_reference_id LIKE 'a2120000-0000-4000-8000-0000000000%'
       OR id IN (v_tx1_b01, v_tx1_two, v_tx2_two, v_tx3_b01, v_tx3_two, v_tx4_two, v_tx4_vip, v_tx6_vip);

    DELETE FROM auction_svc.auction_inquiries WHERE auction_id IN (v_auc1, v_auc2, v_auc3, v_auc4, v_auc5, v_auc6);
    DELETE FROM auction_svc.bids WHERE auction_id IN (v_auc1, v_auc2, v_auc3, v_auc4, v_auc5, v_auc6);
    DELETE FROM auction_svc.auction_deposits WHERE auction_id IN (v_auc1, v_auc2, v_auc3, v_auc4, v_auc5, v_auc6);
    DELETE FROM auction_svc.auctions WHERE id IN (v_auc1, v_auc2, v_auc3, v_auc4, v_auc5, v_auc6);

    -- Reset wallet balances & held deposits cleanly for the 3 demo buyers
    -- buyer.vip holds: Phien #4 (3,500,000) + Phien #6 (1,000,000) = 4,500,000
    UPDATE user_svc.wallets SET balance = 200000000.00, hold_balance = 4500000.00, updated_at = now() WHERE id = v_vip_wallet_id;
    -- buyer.two holds: Phien #1 (1,000,000) + Phien #2 (1,500,000) + Phien #3 (2,000,000) + Phien #4 (3,500,000) = 8,000,000
    UPDATE user_svc.wallets SET balance = 150000000.00, hold_balance = 8000000.00, updated_at = now() WHERE id = v_two_wallet_id;
    -- buyer01 holds: Phien #1 (1,000,000) + Phien #3 (2,000,000) = 3,000,000
    UPDATE user_svc.wallets SET balance = GREATEST(balance, 150000000.00), hold_balance = 3000000.00, updated_at = now() WHERE id = v_b01_wallet_id;

    -- 4. Ensure multi-angle gallery images (3 angles each) on the 6 luxury watch products
    -- Product 1: Tissot PRX
    IF (SELECT count(*) FROM catalog_svc.product_images WHERE product_id = '60000001-0000-4000-8000-000000000001') < 3 THEN
        INSERT INTO catalog_svc.product_images (id, product_id, image_url, is_primary, sort_order, created_at) VALUES
        ('f2120001-0000-4000-8000-000000000002', '60000001-0000-4000-8000-000000000001', 'https://images.unsplash.com/photo-1523170335258-f5ed11844a49?w=1000', false, 1, now()),
        ('f2120001-0000-4000-8000-000000000003', '60000001-0000-4000-8000-000000000001', 'https://images.unsplash.com/photo-1522312346375-d1a52e2b99b3?w=1000', false, 2, now())
        ON CONFLICT (id) DO NOTHING;
    END IF;
    -- Product 2: Orient Star Skeleton
    IF (SELECT count(*) FROM catalog_svc.product_images WHERE product_id = '60000001-0000-4000-8000-000000000007') < 3 THEN
        INSERT INTO catalog_svc.product_images (id, product_id, image_url, is_primary, sort_order, created_at) VALUES
        ('f2120002-0000-4000-8000-000000000002', '60000001-0000-4000-8000-000000000007', 'https://images.unsplash.com/photo-1547996160-81dfa63595aa?w=1000', false, 1, now()),
        ('f2120002-0000-4000-8000-000000000003', '60000001-0000-4000-8000-000000000007', 'https://images.unsplash.com/photo-1509048191080-d2984bad6ae5?w=1000', false, 2, now())
        ON CONFLICT (id) DO NOTHING;
    END IF;
    -- Product 3: Longines HydroConquest
    IF (SELECT count(*) FROM catalog_svc.product_images WHERE product_id = '60000001-0000-4000-8000-000000000004') < 3 THEN
        INSERT INTO catalog_svc.product_images (id, product_id, image_url, is_primary, sort_order, created_at) VALUES
        ('f2120003-0000-4000-8000-000000000002', '60000001-0000-4000-8000-000000000004', 'https://images.unsplash.com/photo-1548171915-e79a380a2a4b?w=1000', false, 1, now()),
        ('f2120003-0000-4000-8000-000000000003', '60000001-0000-4000-8000-000000000004', 'https://images.unsplash.com/photo-1524805444758-089113d48a6d?w=1000', false, 2, now())
        ON CONFLICT (id) DO NOTHING;
    END IF;
    -- Product 4: Omega Seamaster Diver 300M
    IF (SELECT count(*) FROM catalog_svc.product_images WHERE product_id = '60000001-0000-4000-8000-000000000005') < 3 THEN
        INSERT INTO catalog_svc.product_images (id, product_id, image_url, is_primary, sort_order, created_at) VALUES
        ('f2120004-0000-4000-8000-000000000002', '60000001-0000-4000-8000-000000000005', 'https://images.unsplash.com/photo-1587836374828-4dbafa94cf0e?w=1000', false, 1, now()),
        ('f2120004-0000-4000-8000-000000000003', '60000001-0000-4000-8000-000000000005', 'https://images.unsplash.com/photo-1614164185128-e4ec99c436d7?w=1000', false, 2, now())
        ON CONFLICT (id) DO NOTHING;
    END IF;
    -- Product 5: Christopher Ward C60 Trident
    IF (SELECT count(*) FROM catalog_svc.product_images WHERE product_id = '60000001-0000-4000-8000-000000000010') < 3 THEN
        INSERT INTO catalog_svc.product_images (id, product_id, image_url, is_primary, sort_order, created_at) VALUES
        ('f2120005-0000-4000-8000-000000000002', '60000001-0000-4000-8000-000000000010', 'https://images.unsplash.com/photo-1539874754764-5a96559165b0?w=1000', false, 1, now()),
        ('f2120005-0000-4000-8000-000000000003', '60000001-0000-4000-8000-000000000010', 'https://images.unsplash.com/photo-1526045431048-f857369baa09?w=1000', false, 2, now())
        ON CONFLICT (id) DO NOTHING;
    END IF;
    -- Product 6: Frederique Constant Classics Index
    IF (SELECT count(*) FROM catalog_svc.product_images WHERE product_id = '60000001-0000-4000-8000-000000000008') < 3 THEN
        INSERT INTO catalog_svc.product_images (id, product_id, image_url, is_primary, sort_order, created_at) VALUES
        ('f2120006-0000-4000-8000-000000000002', '60000001-0000-4000-8000-000000000008', 'https://images.unsplash.com/photo-1508685096489-7aacd43bd3b1?w=1000', false, 1, now()),
        ('f2120006-0000-4000-8000-000000000003', '60000001-0000-4000-8000-000000000008', 'https://images.unsplash.com/photo-1524592094714-0f0654e20314?w=1000', false, 2, now())
        ON CONFLICT (id) DO NOTHING;
    END IF;

    -- 5. Insert 6 Multi-Scenario Demo Auctions
    INSERT INTO auction_svc.auctions (
        id, product_id, sku_id, seller_id,
        product_name_snapshot, image_url_snapshot, image_urls_snapshot,
        product_description_snapshot, product_condition_snapshot, product_category_snapshot,
        sku_code_snapshot, variant_name_snapshot,
        seller_name_snapshot, seller_avatar_url_snapshot, seller_store_id_snapshot,
        starting_price, bid_increment, visibility,
        current_price, highest_bidder_id, bid_count,
        start_time, end_time, original_end_time,
        extension_count, max_extensions, status,
        buy_now_price, reserve_price, deposit_required, deposit_amount, ended_by_buy_now,
        winner_id, final_price, settled_at, payment_deadline_at, payment_status,
        reservation_id,
        certificate_code, certificate_inspector, certificate_inspection_date,
        certificate_status_badge, certificate_summary, certificate_findings,
        version, created_at, updated_at
    ) VALUES
    -- Phiên #1: ACTIVE — Demo đua giá & Ký quỹ 10%
    (
        v_auc1, '60000001-0000-4000-8000-000000000001', '87d71a01-ae78-497e-a635-c622f0dc4a52', v_seller_id,
        'Đồng hồ Tissot PRX Powermatic 80 Xanh Navy 40mm [Demo #1 - Đua giá & Ký quỹ 10%]',
        'https://nexuscommerce.online/nexus-product-images/products/18f6fc85-5060-4e71-bfec-7754443e1922/2026/11/80949649-364b-436e-ab98-0e3cb2bfcf84.jpg',
        jsonb_build_array(
            'https://nexuscommerce.online/nexus-product-images/products/18f6fc85-5060-4e71-bfec-7754443e1922/2026/11/80949649-364b-436e-ab98-0e3cb2bfcf84.jpg',
            'https://images.unsplash.com/photo-1523170335258-f5ed11844a49?w=1000',
            'https://images.unsplash.com/photo-1522312346375-d1a52e2b99b3?w=1000'
        ),
        'Tissot PRX Powermatic 80 chính hãng Thụy Sĩ, mặt số xanh Navy vân Waffle, trữ cót 80 giờ, fullbox thẻ bảo hành quốc tế và chứng chỉ kiểm định NEXUS.',
        'NEW', 'Đồng hồ cao cấp', 'SKU-60000001-c06b48-V1', 'Phiên bản Tiêu chuẩn (Standard)',
        v_seller_name, v_seller_avatar, v_store_id,
        10000000.00, 500000.00, 'PUBLIC',
        11000000.00, v_buyer01_id, 3,
        now() - interval '1 hour', now() + interval '2 hours', now() + interval '2 hours',
        0, 3, 'ACTIVE',
        NULL, NULL, true, 1000000.00, false,
        NULL, NULL, NULL, NULL, NULL,
        'RES-DEMO-212-01',
        'NEX-CERT-2026-001', 'Trung tâm Kiểm định Đồng hồ Thụy Sĩ NEXUS Lab', CURRENT_DATE - 3,
        'Đã kiểm định chính hãng 100%', 'Bộ máy Powermatic 80.111 nguyên bản, sai số +2s/ngày, vỏ thép 316L chưa đánh bóng, đầy đủ hộp sổ thẻ.',
        '[{"label":"Bộ máy","value":"Powermatic 80 nguyên zin, sai số +2s/ngày"},{"label":"Mặt kính","value":"Sapphire chống trầy nguyên vẹn 100%"},{"label":"Phụ kiện","value":"Đầy đủ hộp sổ, số seri trùng thẻ bảo hành quốc tế"}]'::jsonb,
        3, now() - interval '2 hours', now() - interval '10 minutes'
    ),
    -- Phiên #2: ACTIVE — Demo Buy Now
    (
        v_auc2, '60000001-0000-4000-8000-000000000007', '4bae4e46-7909-4437-a21f-2b27f09770dc', v_seller_id,
        'Đồng hồ cơ lộ máy Orient Star Classic Skeleton Men [Demo #2 - Mua Ngay Buy Now]',
        'https://nexuscommerce.online/nexus-product-images/products/18f6fc85-5060-4e71-bfec-7754443e1922/2026/11/4c4ec880-eefd-478b-a702-2d4c16a67986.jpg',
        jsonb_build_array(
            'https://nexuscommerce.online/nexus-product-images/products/18f6fc85-5060-4e71-bfec-7754443e1922/2026/11/4c4ec880-eefd-478b-a702-2d4c16a67986.jpg',
            'https://images.unsplash.com/photo-1547996160-81dfa63595aa?w=1000',
            'https://images.unsplash.com/photo-1509048191080-d2984bad6ae5?w=1000'
        ),
        'Orient Star Classic Skeleton chế tác thủ công tại Nhật Bản, mặt lộ cơ tinh xảo kèm kim báo trữ cót 50 giờ. Hỗ trợ Mua Ngay (Buy Now) chốt phiên tức thì.',
        'NEW', 'Đồng hồ cao cấp', 'SKU-60000001-72028a-V1', 'Phiên bản Tiêu chuẩn (Standard)',
        v_seller_name, v_seller_avatar, v_store_id,
        15000000.00, 500000.00, 'PUBLIC',
        15500000.00, v_buyer_two_id, 1,
        now() - interval '45 minutes', now() + interval '3 hours', now() + interval '3 hours',
        0, 3, 'ACTIVE',
        25000000.00, NULL, true, 1500000.00, false,
        NULL, NULL, NULL, NULL, NULL,
        'RES-DEMO-212-02',
        'NEX-CERT-2026-002', 'Trung tâm Kiểm định Đồng hồ NEXUS Lab', CURRENT_DATE - 2,
        'Đã kiểm định chính hãng 100%', 'Bộ máy In-house F6F44 Nhật Bản hoạt động hoàn hảo, dây da cá sấu nguyên bản chưa lên tay.',
        '[{"label":"Bộ máy","value":"Cơ In-house F6F44 Nhật Bản nguyên bản"},{"label":"Trữ cót","value":"Kim báo năng lượng 50h hoạt động chính xác"},{"label":"Phụ kiện","value":"Hộp gỗ sơn mài & chứng thư kiểm định"}]'::jsonb,
        1, now() - interval '2 hours', now() - interval '15 minutes'
    ),
    -- Phiên #3: ACTIVE — Demo Reserve Price (chưa đạt giá sàn)
    (
        v_auc3, '60000001-0000-4000-8000-000000000004', 'a11b3dd0-851b-4eef-894e-1cd36d09ccd4', v_seller_id,
        'Đồng hồ lặn Thụy Sĩ Longines HydroConquest 41mm Ceramic [Demo #3 - Giá sàn bí mật]',
        'https://nexuscommerce.online/nexus-product-images/products/18f6fc85-5060-4e71-bfec-7754443e1922/2026/11/029847f9-697d-4ef3-9d90-fa277b47c5ad.jpg',
        jsonb_build_array(
            'https://nexuscommerce.online/nexus-product-images/products/18f6fc85-5060-4e71-bfec-7754443e1922/2026/11/029847f9-697d-4ef3-9d90-fa277b47c5ad.jpg',
            'https://images.unsplash.com/photo-1548171915-e79a380a2a4b?w=1000',
            'https://images.unsplash.com/photo-1524805444758-089113d48a6d?w=1000'
        ),
        'Longines HydroConquest 41mm niềng Ceramic chống trầy, chống nước 300m, máy Calibre L888.5 dây tóc Silicon. Phiên có thiết lập Giá sàn bảo đảm (Reserve Price).',
        'NEW', 'Đồng hồ cao cấp', 'SKU-60000001-654a01-V1', 'Phiên bản Tiêu chuẩn (Standard)',
        v_seller_name, v_seller_avatar, v_store_id,
        20000000.00, 1000000.00, 'PUBLIC',
        21000000.00, v_buyer_two_id, 2,
        now() - interval '1 hour', now() + interval '4 hours', now() + interval '4 hours',
        0, 3, 'ACTIVE',
        NULL, 32000000.00, true, 2000000.00, false,
        NULL, NULL, NULL, NULL, NULL,
        'RES-DEMO-212-03',
        'NEX-CERT-2026-003', 'Hội đồng Thẩm định NEXUS Luxury', CURRENT_DATE - 2,
        'Đã kiểm định chính hãng 100%', 'Đạt tiêu chuẩn áp suất nước 30 ATM, niềng Ceramic không tì vết, máy L888.5 chính hãng Longines.',
        '[{"label":"Chống nước","value":"Đạt chuẩn áp suất 30 ATM (300m)"},{"label":"Niềng Ceramic","value":"Xoay 120 nấc mượt mà, không vết xước"},{"label":"Bảo hành","value":"Fullbox kèm thẻ bảo hành toàn cầu 5 năm"}]'::jsonb,
        2, now() - interval '2 hours', now() - interval '20 minutes'
    ),
    -- Phiên #4: ACTIVE — Demo Anti-Sniping (còn ~3 phút)
    (
        v_auc4, '60000001-0000-4000-8000-000000000005', 'ac3ffb3a-3603-46c1-a3b2-2d207cf57238', v_seller_id,
        'Đồng hồ lặn Omega Seamaster Diver 300M Co-Axial 42mm [Demo #4 - Anti-Sniping]',
        'https://images.unsplash.com/photo-1587836374828-4dbafa94cf0e?w=1000',
        jsonb_build_array(
            'https://images.unsplash.com/photo-1587836374828-4dbafa94cf0e?w=1000',
            'https://images.unsplash.com/photo-1614164185128-e4ec99c436d7?w=1000',
            'https://images.unsplash.com/photo-1523170335258-f5ed11844a49?w=1000'
        ),
        'Omega Seamaster Diver 300M Co-Axial Master Chronometer 42mm đạt chuẩn METAS, mặt gốm khắc sóng laser, van thoát khí Heli. Kịch bản demo Anti-Sniping tự động gia hạn.',
        'NEW', 'Đồng hồ cao cấp', 'SKU-60000001-4b0168-V1', 'Phiên bản Tiêu chuẩn (Standard)',
        v_seller_name, v_seller_avatar, v_store_id,
        35000000.00, 1000000.00, 'PUBLIC',
        36000000.00, v_buyer_two_id, 1,
        now() - interval '30 minutes', now() + make_interval(mins => $AntiSnipingMinutes), now() + make_interval(mins => $AntiSnipingMinutes),
        0, 3, 'ACTIVE',
        NULL, NULL, true, 3500000.00, false,
        NULL, NULL, NULL, NULL, NULL,
        'RES-DEMO-212-04',
        'NEX-CERT-2026-004', 'NEXUS Master Chronometer Lab', CURRENT_DATE - 1,
        'Đã kiểm định METAS & Chính hãng', 'Bộ máy Calibre 8800 đạt chứng nhận Master Chronometer kháng từ 15.000 Gauss, đầy đủ 3 thẻ Omega.',
        '[{"label":"Chứng nhận","value":"Master Chronometer METAS hợp lệ (15.000 Gauss)"},{"label":"Thẻ hãng","value":"Đầy đủ 3 thẻ Pictograms, METAS & Warranty"},{"label":"Tình trạng","value":"Vỏ thép và mặt gốm Ceramic hoàn hảo 99.9%"}]'::jsonb,
        1, now() - interval '1 hour', now() - interval '2 minutes'
    ),
    -- Phiên #5: SCHEDULED — Sắp diễn ra (khóa đặt cọc & đặt giá)
    (
        v_auc5, '60000001-0000-4000-8000-000000000010', '6e611c4d-f446-4a33-aad1-9ced6dcb345e', v_seller_id,
        'Đồng hồ Christopher Ward C60 Trident Pro 300 Anh Quốc [Demo #5 - Sắp mở SCHEDULED]',
        'https://nexuscommerce.online/nexus-product-images/products/18f6fc85-5060-4e71-bfec-7754443e1922/2026/11/de8a400c-7e61-440f-99f9-637cb6e7e18f.jpg',
        jsonb_build_array(
            'https://nexuscommerce.online/nexus-product-images/products/18f6fc85-5060-4e71-bfec-7754443e1922/2026/11/de8a400c-7e61-440f-99f9-637cb6e7e18f.jpg',
            'https://images.unsplash.com/photo-1539874754764-5a96559165b0?w=1000',
            'https://images.unsplash.com/photo-1526045431048-f857369baa09?w=1000'
        ),
        'Christopher Ward C60 Trident Pro 300 thiết kế tại Anh, lắp ráp tại Thụy Sĩ, vỏ Light-catcher siêu mỏng 11.5mm. Phiên lên lịch sắp mở để minh họa quy tắc khóa đặt cọc trước giờ G.',
        'NEW', 'Đồng hồ cao cấp', 'SKU-60000001-b7f911-V1', 'Phiên bản Tiêu chuẩn (Standard)',
        v_seller_name, v_seller_avatar, v_store_id,
        18000000.00, 500000.00, 'PUBLIC',
        18000000.00, NULL, 0,
        now() + interval '6 hours', now() + interval '30 hours', now() + interval '30 hours',
        0, 3, 'SCHEDULED',
        NULL, NULL, true, 1800000.00, false,
        NULL, NULL, NULL, NULL, NULL,
        'RES-DEMO-212-05',
        'NEX-CERT-2026-005', 'Trung tâm Kiểm định NEXUS Horology', CURRENT_DATE - 1,
        'Đã kiểm định chính hãng 100%', 'Hàng mới 100% nguyên seal hộp tre Christopher Ward, bộ máy Sellita SW200-1 vận hành ổn định.',
        '[{"label":"Tình trạng","value":"Mới 100% nguyên seal hộp tre Anh Quốc"},{"label":"Bộ máy","value":"Sellita SW200-1 sai số chuẩn Thụy Sĩ"},{"label":"Bảo hành","value":"Bảo hành bộ máy 60 tháng từ hãng"}]'::jsonb,
        0, now() - interval '1 hour', now() - interval '1 hour'
    ),
    -- Phiên #6: SETTLED — Đã thắng cho buyer.vip (12.000.000 đ, cọc 1.000.000 đ, sẵn đơn PENDING_PAYMENT)
    (
        v_auc6, '60000001-0000-4000-8000-000000000008', 'ef4993d0-42fe-45ba-8eae-45ee7d734c03', v_seller_id,
        'Đồng hồ Frederique Constant Classics Index Automatic [Demo #6 - Chờ thanh toán cấn trừ cọc]',
        'https://nexuscommerce.online/nexus-product-images/products/18f6fc85-5060-4e71-bfec-7754443e1922/2026/11/5547b3e1-733f-47d0-b291-d7693a9aee2d.jpg',
        jsonb_build_array(
            'https://nexuscommerce.online/nexus-product-images/products/18f6fc85-5060-4e71-bfec-7754443e1922/2026/11/5547b3e1-733f-47d0-b291-d7693a9aee2d.jpg',
            'https://images.unsplash.com/photo-1508685096489-7aacd43bd3b1?w=1000',
            'https://images.unsplash.com/photo-1524592094714-0f0654e20314?w=1000'
        ),
        'Frederique Constant Classics Index Automatic Geneva phong cách Dress Watch cổ điển, mặt trắng cọc số tinh tế. Đã chốt thắng cho buyer.vip để demo màn hình cấn trừ cọc 10%.',
        'NEW', 'Đồng hồ cao cấp', 'SKU-60000001-362eca-V1', 'Phiên bản Tiêu chuẩn (Standard)',
        v_seller_name, v_seller_avatar, v_store_id,
        10000000.00, 500000.00, 'PUBLIC',
        12000000.00, v_buyer_vip_id, 4,
        now() - interval '5 hours', now() - interval '30 minutes', now() - interval '30 minutes',
        0, 3, 'SETTLED',
        NULL, NULL, true, 1000000.00, false,
        v_buyer_vip_id, 12000000.00, now() - interval '29 minutes', now() + interval '24 hours', 'PENDING',
        'RES-DEMO-212-06',
        'NEX-CERT-2026-006', 'Trung tâm Kiểm định Đồng hồ Thụy Sĩ NEXUS Lab', CURRENT_DATE - 4,
        'Đã kiểm định chính hãng 100%', 'Máy FC-303 Geneva chính hãng, kính sapphire cong nguyên bản, kèm đầy đủ hộp và chứng nhận xuất xứ.',
        '[{"label":"Bộ máy","value":"Cơ tự động FC-303 Thụy Sĩ nguyên bản"},{"label":"Mặt kính","value":"Sapphire chống lóa không vết xước"},{"label":"Phụ kiện","value":"Đầy đủ hộp da và chứng thư Geneva"}]'::jsonb,
        4, now() - interval '6 hours', now() - interval '29 minutes'
    );

    -- 6. Insert Historical Bids
    INSERT INTO auction_svc.bids (id, auction_id, bidder_id, bid_amount, bid_time, status, idempotency_key, masked_bidder_name) VALUES
    -- Phiên #1 (3 bids)
    ('d2120001-0000-4000-8000-000000000001', v_auc1, v_buyer01_id,   10000000.00, now() - interval '45 minutes', 'ACCEPTED', 'demo-212-a1-b1', 'nguy***an'),
    ('d2120001-0000-4000-8000-000000000002', v_auc1, v_buyer_two_id, 10500000.00, now() - interval '28 minutes', 'ACCEPTED', 'demo-212-a1-b2', 'tran***nam'),
    ('d2120001-0000-4000-8000-000000000003', v_auc1, v_buyer01_id,   11000000.00, now() - interval '10 minutes', 'ACCEPTED', 'demo-212-a1-b3', 'nguy***an'),
    -- Phiên #2 (1 bid by buyer.two)
    ('d2120002-0000-4000-8000-000000000001', v_auc2, v_buyer_two_id, 15500000.00, now() - interval '15 minutes', 'ACCEPTED', 'demo-212-a2-b1', 'tran***nam'),
    -- Phiên #3 (2 bids, below reserve 32M)
    ('d2120003-0000-4000-8000-000000000001', v_auc3, v_buyer01_id,   20000000.00, now() - interval '40 minutes', 'ACCEPTED', 'demo-212-a3-b1', 'nguy***an'),
    ('d2120003-0000-4000-8000-000000000002', v_auc3, v_buyer_two_id, 21000000.00, now() - interval '20 minutes', 'ACCEPTED', 'demo-212-a3-b2', 'tran***nam'),
    -- Phiên #4 (1 bid by buyer.two)
    ('d2120004-0000-4000-8000-000000000001', v_auc4, v_buyer_two_id, 36000000.00, now() - interval '5 minutes',  'ACCEPTED', 'demo-212-a4-b1', 'tran***nam'),
    -- Phiên #6 (4 bids, won by buyer.vip at 12M)
    ('d2120006-0000-4000-8000-000000000001', v_auc6, v_buyer01_id,   10000000.00, now() - interval '4 hours',    'ACCEPTED', 'demo-212-a6-b1', 'nguy***an'),
    ('d2120006-0000-4000-8000-000000000002', v_auc6, v_buyer_vip_id, 11000000.00, now() - interval '3 hours',    'ACCEPTED', 'demo-212-a6-b2', 'khang***vip'),
    ('d2120006-0000-4000-8000-000000000003', v_auc6, v_buyer_two_id, 11500000.00, now() - interval '2 hours',    'ACCEPTED', 'demo-212-a6-b3', 'tran***nam'),
    ('d2120006-0000-4000-8000-000000000004', v_auc6, v_buyer_vip_id, 12000000.00, now() - interval '1 hour',     'ACCEPTED', 'demo-212-a6-b4', 'khang***vip');

    -- 7. Insert Held Escrow Deposits + Matching Wallet Ledger Entries
    INSERT INTO user_svc.wallet_transactions (
        id, wallet_id, amount, balance_before, balance_after,
        hold_balance_before, hold_balance_after, available_balance_after,
        direction, reference_type, reference_id, hold_reference_id,
        status, description, created_at
    ) VALUES
    (v_tx1_b01, v_b01_wallet_id, 1000000.00, 150000000.00, 150000000.00, 0.00,       1000000.00, 149000000.00, 'DEBIT', 'AUCTION_DEPOSIT_HOLD', v_auc1 || ':' || v_dep1_b01, v_auc1 || ':' || v_dep1_b01, 'COMPLETED', 'Đặt cọc đấu giá Demo #1', now() - interval '50 minutes'),
    (v_tx3_b01, v_b01_wallet_id, 2000000.00, 150000000.00, 150000000.00, 1000000.00, 3000000.00, 147000000.00, 'DEBIT', 'AUCTION_DEPOSIT_HOLD', v_auc3 || ':' || v_dep3_b01, v_auc3 || ':' || v_dep3_b01, 'COMPLETED', 'Đặt cọc đấu giá Demo #3', now() - interval '45 minutes'),
    (v_tx1_two, v_two_wallet_id, 1000000.00, 150000000.00, 150000000.00, 0.00,       1000000.00, 149000000.00, 'DEBIT', 'AUCTION_DEPOSIT_HOLD', v_auc1 || ':' || v_dep1_two, v_auc1 || ':' || v_dep1_two, 'COMPLETED', 'Đặt cọc đấu giá Demo #1', now() - interval '35 minutes'),
    (v_tx2_two, v_two_wallet_id, 1500000.00, 150000000.00, 150000000.00, 1000000.00, 2500000.00, 147500000.00, 'DEBIT', 'AUCTION_DEPOSIT_HOLD', v_auc2 || ':' || v_dep2_two, v_auc2 || ':' || v_dep2_two, 'COMPLETED', 'Đặt cọc đấu giá Demo #2', now() - interval '25 minutes'),
    (v_tx3_two, v_two_wallet_id, 2000000.00, 150000000.00, 150000000.00, 2500000.00, 4500000.00, 145500000.00, 'DEBIT', 'AUCTION_DEPOSIT_HOLD', v_auc3 || ':' || v_dep3_two, v_auc3 || ':' || v_dep3_two, 'COMPLETED', 'Đặt cọc đấu giá Demo #3', now() - interval '22 minutes'),
    (v_tx4_two, v_two_wallet_id, 3500000.00, 150000000.00, 150000000.00, 4500000.00, 8000000.00, 142000000.00, 'DEBIT', 'AUCTION_DEPOSIT_HOLD', v_auc4 || ':' || v_dep4_two, v_auc4 || ':' || v_dep4_two, 'COMPLETED', 'Đặt cọc đấu giá Demo #4', now() - interval '10 minutes'),
    (v_tx6_vip, v_vip_wallet_id, 1000000.00, 200000000.00, 200000000.00, 0.00,       1000000.00, 199000000.00, 'DEBIT', 'AUCTION_DEPOSIT_HOLD', v_auc6 || ':' || v_dep6_vip, v_auc6 || ':' || v_dep6_vip, 'COMPLETED', 'Đặt cọc đấu giá Demo #6 (Chờ cấn trừ 10%)', now() - interval '3 hours'),
    (v_tx4_vip, v_vip_wallet_id, 3500000.00, 200000000.00, 200000000.00, 1000000.00, 4500000.00, 195500000.00, 'DEBIT', 'AUCTION_DEPOSIT_HOLD', v_auc4 || ':' || v_dep4_vip, v_auc4 || ':' || v_dep4_vip, 'COMPLETED', 'Đặt cọc đấu giá Demo #4 (Anti-Sniping)', now() - interval '4 minutes');

    INSERT INTO auction_svc.auction_deposits (id, auction_id, bidder_id, amount, status, wallet_tx_id, created_at, updated_at) VALUES
    (v_dep1_b01, v_auc1, v_buyer01_id,   1000000.00, 'HELD', v_tx1_b01, now() - interval '50 minutes', now()),
    (v_dep1_two, v_auc1, v_buyer_two_id, 1000000.00, 'HELD', v_tx1_two, now() - interval '35 minutes', now()),
    (v_dep2_two, v_auc2, v_buyer_two_id, 1500000.00, 'HELD', v_tx2_two, now() - interval '25 minutes', now()),
    (v_dep3_b01, v_auc3, v_buyer01_id,   2000000.00, 'HELD', v_tx3_b01, now() - interval '45 minutes', now()),
    (v_dep3_two, v_auc3, v_buyer_two_id, 2000000.00, 'HELD', v_tx3_two, now() - interval '22 minutes', now()),
    (v_dep4_two, v_auc4, v_buyer_two_id, 3500000.00, 'HELD', v_tx4_two, now() - interval '10 minutes', now()),
    (v_dep4_vip, v_auc4, v_buyer_vip_id, 3500000.00, 'HELD', v_tx4_vip, now() - interval '4 minutes',  now()),
    (v_dep6_vip, v_auc6, v_buyer_vip_id, 1000000.00, 'HELD', v_tx6_vip, now() - interval '3 hours',    now());

    -- 8. Insert Ready-to-Pay AUCTION_WIN (PENDING_PAYMENT) Order for Phiên #6 (buyer.vip)
    INSERT INTO commerce_svc.orders (
        order_id, order_number, idempotency_key, source,
        checkout_id, user_id, auction_id, status, currency,
        subtotal, tax_amount, discount_amount, shipping_fee, total_amount,
        shipping_address, payment_deadline_at,
        version, is_demo_seed, created_at, updated_at
    ) VALUES (
        v_order6_id, 'ORD-AUC-DEMO-006', 'AUCTION-' || v_auc6, 'AUCTION',
        NULL, v_buyer_vip_id, v_auc6, 'PENDING_PAYMENT', 'VND',
        12000000.00, 0.00, 0.00, 0.00, 12000000.00,
        jsonb_build_object(
            'recipientName', 'Nguyễn Minh Khang',
            'phone', '0909111222',
            'addressLine', '72 Lê Thánh Tôn, Phường Bến Nghé, Quận 1, TP. Hồ Chí Minh',
            'province', 'TP. Hồ Chí Minh',
            'ward', 'Phường Bến Nghé',
            'snapshotSource', 'AUCTION_SETTLEMENT_REQUEST'
        ),
        now() + interval '24 hours',
        0, true, now() - interval '29 minutes', now() - interval '29 minutes'
    )
    ON CONFLICT (order_id) DO UPDATE SET
        order_number = EXCLUDED.order_number,
        idempotency_key = EXCLUDED.idempotency_key,
        source = 'AUCTION',
        user_id = EXCLUDED.user_id,
        auction_id = EXCLUDED.auction_id,
        status = 'PENDING_PAYMENT',
        subtotal = 12000000.00,
        tax_amount = 0.00,
        discount_amount = 0.00,
        shipping_fee = 0.00,
        total_amount = 12000000.00,
        shipping_address = EXCLUDED.shipping_address,
        paid_at = NULL,
        cancelled_at = NULL,
        cancel_reason = NULL,
        payment_deadline_at = now() + interval '24 hours',
        updated_at = now();

    INSERT INTO commerce_svc.order_item (
        order_item_id, order_id, product_id, sku_id, seller_id,
        product_name, sku_code, variant_name, product_image_url,
        quantity, unit_price, discount_amount, subtotal,
        category_name, created_at, updated_at
    ) VALUES (
        'f2120000-0000-4000-8000-000000000066',
        v_order6_id,
        '60000001-0000-4000-8000-000000000008',
        'ef4993d0-42fe-45ba-8eae-45ee7d734c03',
        v_seller_id,
        'Đồng hồ Frederique Constant Classics Index Automatic [Demo #6 - Chờ thanh toán cấn trừ cọc]',
        'SKU-60000001-362eca-V1',
        'Phiên bản Tiêu chuẩn (Standard)',
        'https://nexuscommerce.online/nexus-product-images/products/18f6fc85-5060-4e71-bfec-7754443e1922/2026/11/5547b3e1-733f-47d0-b291-d7693a9aee2d.jpg',
        1, 12000000.00, 0.00, 12000000.00,
        'Đồng hồ cao cấp',
        now() - interval '29 minutes', now() - interval '29 minutes'
    )
    ON CONFLICT (order_item_id) DO NOTHING;

    RAISE NOTICE 'Seeded 6 SCRUM-212 demo auctions successfully!';
END `$`$;
"@

Write-Host "[SCRUM-212] Seeding/resetting 6 demo auctions in PostgreSQL..." -ForegroundColor Cyan
$sql | docker exec -i -e "PGPASSWORD=$dbPass" nexus-postgres psql -h $dbHost -p $dbPort -U $dbUser -d $dbName -v ON_ERROR_STOP=1
if ($LASTEXITCODE -ne 0) {
    throw "PostgreSQL seed failed with exit code $LASTEXITCODE"
}

Write-Host "[SCRUM-212] Flushing auction Redis cache..." -ForegroundColor Cyan
docker exec nexus-redis redis-cli FLUSHDB | Out-Null

Write-Host "[SCRUM-212] DONE! 6 demo auctions are ready at http://localhost:5173/auctions" -ForegroundColor Green
