-- =====================================================================
-- Flyway Migration V12: Align Real Estate UUIDs with Catalog & Seed Active Vouchers
-- Service: commerce-service
-- Schema: commerce_svc
-- =====================================================================
SET search_path TO commerce_svc, public;

-- 1. Align legacy 'prop-101' with Catalog active product UUID '11111111-1111-4111-8111-111111111111'
UPDATE re_property_offer
SET property_id = '11111111-1111-4111-8111-111111111111',
    seller_id = '33333333-3333-4333-8333-333333333333'
WHERE property_id = 'prop-101';

UPDATE re_property_deposit
SET property_id = '11111111-1111-4111-8111-111111111111'
WHERE property_id = 'prop-101';

UPDATE re_property_transaction
SET property_id = '11111111-1111-4111-8111-111111111111',
    seller_id = '33333333-3333-4333-8333-333333333333'
WHERE property_id = 'prop-101';

-- 2. Seed secondary sample Real Estate offer/deposit/transaction for Catalog UUID '11111111-1111-4111-8111-222222222222'
INSERT INTO re_property_offer (
    offer_id, property_id, property_title, listed_price,
    buyer_id, seller_id, seller_name,
    current_offered_price, last_counter_price, final_agreed_price,
    payment_plan, contingencies, valid_until, status,
    created_at, updated_at
) VALUES (
    'off-302', '11111111-1111-4111-8111-222222222222', 'Biệt Thự Đơn Lập Thảo Điền', 8500000000,
    '11111111-1111-4111-8111-111111111111', '33333333-3333-4333-8333-333333333333', 'Công ty BĐS Nam Phát',
    8200000000, 8350000000, 8350000000,
    'ALL_CASH', 'Giao dịch công chứng ngay trong tuần', '2026-12-31', 'ACCEPTED',
    '2026-11-05T08:00:00Z', '2026-11-06T10:00:00Z'
) ON CONFLICT (offer_id) DO NOTHING;

INSERT INTO re_offer_negotiation_log (
    log_id, offer_id, actor_role, proposed_price, message, created_at
) VALUES
    ('a0000003-0000-4000-8000-000000000003', 'off-302', 'BUYER', 8200000000, 'Đề xuất thanh toán 100% bằng tiền mặt', '2026-11-05T08:00:00Z'),
    ('a0000004-0000-4000-8000-000000000004', 'off-302', 'SELLER', 8350000000, 'Đồng ý chốt giá 8.35 tỷ', '2026-11-06T10:00:00Z')
ON CONFLICT (log_id) DO NOTHING;

INSERT INTO re_property_deposit (
    deposit_id, offer_id, property_id, property_title,
    buyer_id, agreed_price, deposit_amount, payment_method,
    transfer_code, agreed_terms, status, transaction_ref,
    receipt_qr_url, transaction_id, paid_at, created_at, updated_at
) VALUES (
    'dep-402', 'off-302', '11111111-1111-4111-8111-222222222222', 'Biệt Thự Đơn Lập Thảo Điền',
    '11111111-1111-4111-8111-111111111111', 8350000000, 200000000, 'VN_PAY',
    'NEXUS DEP402', TRUE, 'ESCROW_HELD', 'TXN-849202',
    'https://cdn.nexus.vn/qr/receipt-dep-402.png', 'trx-902',
    '2026-11-06T14:00:00Z', '2026-11-06T11:00:00Z', '2026-11-06T14:00:00Z'
) ON CONFLICT (deposit_id) DO NOTHING;

INSERT INTO re_property_transaction (
    transaction_id, deposit_id, offer_id, property_id, property_title,
    legal_status, total_value, deposit_paid, current_stage,
    buyer_id, buyer_name, seller_id, seller_name, created_at, updated_at
) VALUES (
    'trx-902', 'dep-402', 'off-302', '11111111-1111-4111-8111-222222222222', 'Biệt Thự Đơn Lập Thảo Điền',
    'Sổ hồng riêng', 8350000000, 200000000, 'LEGAL_REVIEW',
    '11111111-1111-4111-8111-111111111111', 'Nguyễn Văn A',
    '33333333-3333-4333-8333-333333333333', 'Công ty BĐS Nam Phát',
    '2026-11-06T14:00:00Z', '2026-11-07T09:00:00Z'
) ON CONFLICT (transaction_id) DO NOTHING;

INSERT INTO re_transaction_document (
    doc_id, transaction_id, title, doc_type, file_url,
    verification_status, is_signed_by_buyer, is_signed_by_seller,
    signature_hash, certificate_id, signed_at, uploaded_at
) VALUES (
    'doc-703', 'trx-902', 'Hợp đồng đặt cọc Thảo Điền', 'DEPOSIT_AGREEMENT',
    'https://cdn.nexus.vn/docs/hd-coc-902.pdf',
    'VERIFIED', TRUE, TRUE,
    'sha256-8a9d1e01884c7d659a2feaa0c55ad022', 'ESIGN-VN-2026-9981',
    '2026-11-06T14:15:00Z', '2026-11-06T14:10:00Z'
) ON CONFLICT (doc_id) DO NOTHING;

-- 3. Seed active viewing time slots for both Catalog Real Estate product UUIDs
INSERT INTO re_property_viewing_slot (property_id, time_slot, start_time, end_time, is_active)
VALUES
    ('11111111-1111-4111-8111-111111111111', '09:00 - 10:00', '09:00:00', '10:00:00', TRUE),
    ('11111111-1111-4111-8111-111111111111', '10:30 - 11:30', '10:30:00', '11:30:00', TRUE),
    ('11111111-1111-4111-8111-111111111111', '14:00 - 15:00', '14:00:00', '15:00:00', TRUE),
    ('11111111-1111-4111-8111-111111111111', '15:30 - 16:30', '15:30:00', '16:30:00', TRUE),
    ('11111111-1111-4111-8111-222222222222', '09:00 - 10:00', '09:00:00', '10:00:00', TRUE),
    ('11111111-1111-4111-8111-222222222222', '10:30 - 11:30', '10:30:00', '11:30:00', TRUE),
    ('11111111-1111-4111-8111-222222222222', '14:00 - 15:00', '14:00:00', '15:00:00', TRUE),
    ('11111111-1111-4111-8111-222222222222', '15:30 - 16:30', '15:30:00', '16:30:00', TRUE)
ON CONFLICT (property_id, time_slot) DO NOTHING;

-- 4. Seed sample appointments for BuyerPropertyAppointmentController
INSERT INTO re_property_appointment (
    appointment_id, buyer_id, property_id, property_title,
    agent_id, agent_name, agent_phone,
    scheduled_date, time_slot, visit_type, note, status,
    created_at, updated_at
) VALUES
(
    'apt-101', '11111111-1111-4111-8111-111111111111', '11111111-1111-4111-8111-111111111111', 'Căn hộ 2PN Vinhomes',
    '33333333-3333-4333-8333-333333333333', 'Trần Thị Môi Giới', '0901234567',
    CURRENT_DATE + INTERVAL '5 days', '09:00 - 10:00', 'IN_PERSON', 'Hẹn gặp tại sảnh toà nhà Landmark', 'CONFIRMED',
    NOW(), NOW()
),
(
    'apt-102', '11111111-1111-4111-8111-111111111111', '11111111-1111-4111-8111-222222222222', 'Biệt Thự Đơn Lập Thảo Điền',
    '33333333-3333-4333-8333-333333333333', 'Lê Văn Chuyên Viên', '0907654321',
    CURRENT_DATE + INTERVAL '6 days', '14:00 - 15:00', 'ONLINE_CALL', 'Tư vấn pháp lý sổ hồng qua video call', 'PENDING',
    NOW(), NOW()
)
ON CONFLICT (appointment_id) DO NOTHING;

-- 5. Seed active VND vouchers for Checkout
INSERT INTO coupon (
    code, name, discount_type, discount_value, discount_label,
    min_spend, max_cap, usage_limit, used_count, status,
    scope, creator_role, target_audience, is_public,
    starts_at, ends_at, created_at, updated_at
) VALUES
(
    'NOV2026NEW06', 'Ưu đãi thành viên mới 30K', 'FIXED', 30000.00, 'Giảm 30.000đ',
    699000.00, 30000.00, 10000, 42, 'ACTIVE',
    'GLOBAL', 'ADMIN', 'New Customers', TRUE,
    NOW() - INTERVAL '30 days', NOW() + INTERVAL '365 days', NOW(), NOW()
),
(
    'SAIGIO25K', 'Voucher khung giờ vàng 25K', 'FIXED', 25000.00, 'Giảm 25.000đ',
    800000.00, 25000.00, 5000, 110, 'ACTIVE',
    'GLOBAL', 'ADMIN', 'All Verified Customers', TRUE,
    NOW() - INTERVAL '30 days', NOW() + INTERVAL '365 days', NOW(), NOW()
),
(
    'FREESHIP30K', 'Miễn phí vận chuyển toàn quốc 30K', 'FREE_SHIPPING', 30000.00, 'Freeship 30K',
    300000.00, 30000.00, 20000, 150, 'ACTIVE',
    'SHIPPING', 'ADMIN', 'All Verified Customers', TRUE,
    NOW() - INTERVAL '30 days', NOW() + INTERVAL '365 days', NOW(), NOW()
),
(
    'NEXUSVIP100K', 'Tri ân khách hàng thân thiết 100K', 'FIXED', 100000.00, 'Giảm 100.000đ',
    2000000.00, 100000.00, 1000, 25, 'ACTIVE',
    'GLOBAL', 'ADMIN', 'VIP Tier Customers', TRUE,
    NOW() - INTERVAL '30 days', NOW() + INTERVAL '365 days', NOW(), NOW()
)
ON CONFLICT (code) DO UPDATE
SET status = 'ACTIVE',
    discount_value = EXCLUDED.discount_value,
    min_spend = EXCLUDED.min_spend,
    max_cap = EXCLUDED.max_cap,
    starts_at = EXCLUDED.starts_at,
    ends_at = EXCLUDED.ends_at,
    updated_at = NOW();
