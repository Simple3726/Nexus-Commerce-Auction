SET search_path TO commerce_svc;

-- Extend discount_type column length from VARCHAR(10) to VARCHAR(30) before inserting values like 'FIXED_AMOUNT' or 'FREE_SHIPPING'
ALTER TABLE coupon ALTER COLUMN discount_type TYPE VARCHAR(30);

-- Alter discount_type constraint to support extended frontend types
ALTER TABLE coupon DROP CONSTRAINT IF EXISTS ck_coupon_type;
ALTER TABLE coupon ADD CONSTRAINT ck_coupon_type CHECK (
    discount_type IN ('PERCENT', 'FIXED', 'PERCENTAGE', 'FIXED_AMOUNT', 'TIERED', 'SHIPPING', 'FREE_SHIPPING')
);

-- Alter discount_value constraint to validate both PERCENT and PERCENTAGE (<= 100) and allow >= 0 for shipping
ALTER TABLE coupon DROP CONSTRAINT IF EXISTS ck_coupon_value;
ALTER TABLE coupon ADD CONSTRAINT ck_coupon_value CHECK (
    discount_value >= 0
    AND (discount_type NOT IN ('PERCENT', 'PERCENTAGE') OR discount_value <= 100)
);

-- Add metadata columns matching FE Admin Promotion Management
ALTER TABLE coupon
    ADD COLUMN IF NOT EXISTS name VARCHAR(255) NOT NULL DEFAULT 'Promotion Campaign',
    ADD COLUMN IF NOT EXISTS discount_label VARCHAR(100),
    ADD COLUMN IF NOT EXISTS min_spend NUMERIC(19,2) DEFAULT 0,
    ADD COLUMN IF NOT EXISTS max_cap NUMERIC(19,2),
    ADD COLUMN IF NOT EXISTS date_range VARCHAR(150),
    ADD COLUMN IF NOT EXISTS scope VARCHAR(50) NOT NULL DEFAULT 'GLOBAL',
    ADD COLUMN IF NOT EXISTS target_audience VARCHAR(100) DEFAULT 'All Verified Customers',
    ADD COLUMN IF NOT EXISTS categories TEXT DEFAULT '["All Global Categories"]';

-- Seed initial promotions so Admin UI has live data from database
INSERT INTO coupon (
    code, name, discount_type, discount_value, discount_label,
    min_spend, max_cap, usage_limit, used_count, status, date_range,
    scope, target_audience, categories
) VALUES
(
    'SUMMER_SALE_2026', 'Summer Festival Extravaganza', 'PERCENTAGE', 20.00, '20% OFF',
    80.00, 50.00, 5000, 3420, 'ACTIVE', 'Jun 01, 2026 – Jun 30, 2026',
    'GLOBAL', 'All Verified Customers', '["All Global Categories"]'
),
(
    'WELCOME_BUYER_15', 'First Time Buyer Onboarding', 'FIXED_AMOUNT', 15.00, '$15.00 Flat OFF',
    50.00, 15.00, 10000, 8940, 'ACTIVE', 'May 15, 2026 – Dec 31, 2026',
    'GLOBAL', 'New Customers', '["All Global Categories"]'
),
(
    'NEXUS_VIP_100', 'High-Tier VIP Patron Credit', 'FIXED_AMOUNT', 100.00, '$100.00 Flat OFF',
    500.00, 100.00, 500, 412, 'ACTIVE', 'Jun 01, 2026 – Aug 15, 2026',
    'GLOBAL', 'VIP Tier 3+', '["Luxury", "Art & Collectibles"]'
),
(
    'FLASH_HOROLOGY_50', 'Luxury Watches & Horology Flash', 'PERCENTAGE', 15.00, '15% OFF',
    250.00, 75.00, 2000, 0, 'SCHEDULED', 'Jul 01, 2026 – Jul 10, 2026',
    'GLOBAL', 'Curated Collectors', '["Watches & Horology"]'
),
(
    'TECH_WEEK_2026', 'Tech Gear Blitz Promotion', 'PERCENTAGE', 25.00, '25% OFF',
    120.00, 50.00, 1200, 1200, 'EXPIRED', 'Jun 01, 2026 – Jun 10, 2026',
    'GLOBAL', 'All Verified Customers', '["Electronics", "Computing"]'
)
ON CONFLICT (code) DO NOTHING;
