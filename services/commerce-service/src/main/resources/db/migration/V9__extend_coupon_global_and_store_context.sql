-- ============================================================================
-- Flyway Migration V9: Extend Coupon for Global (Admin) & Store (Seller) Scope
-- Schema: commerce_svc
-- ============================================================================
SET search_path TO commerce_svc, public;

-- 1. Add description and Global/Store context columns
ALTER TABLE coupon
    ADD COLUMN IF NOT EXISTS description TEXT,
    ADD COLUMN IF NOT EXISTS creator_role VARCHAR(20) NOT NULL DEFAULT 'ADMIN',
    ADD COLUMN IF NOT EXISTS seller_id UUID,
    ADD COLUMN IF NOT EXISTS store_id UUID,
    ADD COLUMN IF NOT EXISTS usage_limit_per_user INT DEFAULT 1,
    ADD COLUMN IF NOT EXISTS is_public BOOLEAN NOT NULL DEFAULT TRUE,
    ADD COLUMN IF NOT EXISTS target_products_json TEXT,
    ADD COLUMN IF NOT EXISTS category_ids_json TEXT,
    ADD COLUMN IF NOT EXISTS shipping_options_json TEXT;

-- 2. Check for duplicate codes (case-insensitive). If duplicates exist, fail immediately (GATE-3 Option 3A).
DO $$
DECLARE
    dup_count INT;
    dup_codes TEXT;
BEGIN
    SELECT count(*), string_agg(norm_code, ', ')
    INTO dup_count, dup_codes
    FROM (
        SELECT UPPER(btrim(code)) as norm_code
        FROM commerce_svc.coupon
        GROUP BY UPPER(btrim(code))
        HAVING count(*) > 1
    ) dups;

    IF dup_count > 0 THEN
        RAISE EXCEPTION 'Detected duplicate coupon codes (case-insensitive): %. Cannot proceed with unique index.', dup_codes;
    END IF;
END $$;

UPDATE coupon
SET code = UPPER(btrim(code))
WHERE code <> UPPER(btrim(code));

CREATE UNIQUE INDEX IF NOT EXISTS ux_coupon_code_upper
    ON coupon (UPPER(btrim(code)));

-- 3. Backfill legacy rows before adding constraints
UPDATE coupon
SET creator_role = CASE
        WHEN UPPER(btrim(COALESCE(scope, ''))) IN ('SHOP_ALL', 'SHOP_PRODUCT', 'STORE')
             AND seller_id IS NOT NULL THEN 'SELLER'
        ELSE 'ADMIN'
    END,
    scope = CASE
        WHEN UPPER(btrim(COALESCE(scope, ''))) IN ('SHOP_ALL', 'SHOP_PRODUCT')
             AND seller_id IS NULL THEN 'GLOBAL'
        WHEN UPPER(btrim(COALESCE(scope, ''))) = 'STORE'
             AND seller_id IS NOT NULL THEN 'SHOP_ALL'
        WHEN UPPER(btrim(COALESCE(scope, ''))) IN ('GLOBAL', 'CATEGORY', 'SHIPPING', 'SHOP_ALL', 'SHOP_PRODUCT')
             THEN UPPER(btrim(scope))
        ELSE 'GLOBAL'
    END,
    usage_limit = CASE
        WHEN usage_limit IS NOT NULL AND usage_limit < 1 THEN 1
        ELSE usage_limit
    END,
    usage_limit_per_user = CASE
        WHEN usage_limit_per_user IS NOT NULL AND usage_limit_per_user < 1 THEN 1
        ELSE COALESCE(usage_limit_per_user, 1)
    END,
    used_count = GREATEST(COALESCE(used_count, 0), 0),
    ends_at = CASE
        WHEN starts_at IS NOT NULL AND ends_at IS NOT NULL AND ends_at < starts_at THEN starts_at
        ELSE ends_at
    END;

-- 4. Check constraints
ALTER TABLE coupon
    DROP CONSTRAINT IF EXISTS ck_coupon_creator_scope_context;

ALTER TABLE coupon
    ADD CONSTRAINT ck_coupon_creator_scope_context
    CHECK (
        (creator_role = 'ADMIN' AND seller_id IS NULL AND scope IN ('GLOBAL', 'CATEGORY', 'SHIPPING'))
        OR
        (creator_role = 'SELLER' AND seller_id IS NOT NULL AND scope IN ('SHOP_ALL', 'SHOP_PRODUCT'))
    );

ALTER TABLE coupon
    DROP CONSTRAINT IF EXISTS ck_coupon_usage_limits;

ALTER TABLE coupon
    ADD CONSTRAINT ck_coupon_usage_limits
    CHECK (
        discount_value >= 0
        AND used_count >= 0
        AND (usage_limit IS NULL OR usage_limit >= 1)
        AND (usage_limit_per_user IS NULL OR usage_limit_per_user >= 1)
        AND (starts_at IS NULL OR ends_at IS NULL OR ends_at >= starts_at)
    );

-- 5. Add user_id to order_discount
ALTER TABLE order_discount
    ADD COLUMN IF NOT EXISTS user_id UUID;

-- 6. Indexes
CREATE INDEX IF NOT EXISTS ix_coupon_creator_seller_status
    ON coupon (creator_role, seller_id, status, created_at DESC);

CREATE INDEX IF NOT EXISTS ix_coupon_available_lookup
    ON coupon (status, is_public, starts_at, ends_at);

CREATE INDEX IF NOT EXISTS ix_order_discount_coupon_user
    ON order_discount (coupon_id, user_id);

CREATE INDEX IF NOT EXISTS ix_checkout_coupon_id
    ON checkout (coupon_id)
    WHERE coupon_id IS NOT NULL;
