SET search_path TO user_svc, public;

-- =====================================================================
-- user_svc :: V23__backfill_missing_stores_for_approved_sellers
-- Backfills missing rows in user_svc.stores for APPROVED store
-- registrations and promoted SELLER accounts, and links SELLER wallets.
-- =====================================================================

-- 1. Backfill from APPROVED store_registrations missing in stores
INSERT INTO stores (
    id,
    seller_id,
    name,
    slug,
    bio,
    logo_url,
    contact_email,
    contact_phone,
    pickup_address,
    pickup_ward,
    pickup_city,
    pickup_province_code,
    pickup_ward_code,
    ghn_province_id,
    ghn_ward_id,
    ghn_mapping_status,
    admin_catalog_version,
    verified_pickup_address,
    pickup_address_detail,
    pickup_formatted_address,
    pickup_latitude,
    pickup_longitude,
    pickup_provider_place_id,
    address_verification_status,
    address_verification_provider,
    pickup_location_precision,
    spatial_verification_status,
    address_verified_at,
    address_verification_failure_reason,
    status,
    rating,
    total_sales,
    created_at,
    updated_at
)
SELECT
    gen_random_uuid(),
    sub.user_id,
    LEFT(COALESCE(NULLIF(BTRIM(sub.store_name), ''), 'Nexus Store'), 120),
    LEFT(
        COALESCE(
            NULLIF(
                TRIM(BOTH '-' FROM REGEXP_REPLACE(
                    LOWER(TRANSLATE(
                        COALESCE(sub.store_name, 'store'),
                        'àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđÀÁẠẢÃÂẦẤẬẨẪĂẰẮẶẲẴÈÉẸẺẼÊỀẾỆỂỄÌÍỊỈĨÒÓỌỎÕÔỒỐỘỔỖƠỜỚỢỞỠÙÚỤỦŨƯỪỨỰỬỮỲÝỴỶỸĐ',
                        'aaaaaaaaaaaaaaaaaeeeeeeeeeeeiiiiiooooooooooooooooouuuuuuuuuuuyyyyydAAAAAAAAAAAAAAAAAEEEEEEEEEEEIIIIIOOOOOOOOOOOOOOOOOUUUUUUUUUUUYYYYYD'
                    )),
                    '[^a-z0-9]+', '-', 'g'
                )),
                ''
            ),
            'store'
        ),
        120
    ) || '-' || LEFT(REPLACE(sub.user_id::text, '-', ''), 8),
    sub.description,
    sub.avatar_url,
    sub.email,
    sub.phone,
    LEFT(COALESCE(NULLIF(BTRIM(sub.pickup_address), ''), 'TP. Hồ Chí Minh'), 255),
    NULLIF(BTRIM(sub.ward), ''),
    LEFT(COALESCE(NULLIF(BTRIM(sub.city), ''), 'Thành phố Hồ Chí Minh'), 100),
    sub.pickup_province_code,
    sub.pickup_ward_code,
    sub.ghn_province_id,
    sub.ghn_ward_id,
    CASE
        WHEN sub.ghn_mapping_status IN ('MATCHED', 'UNMAPPED', 'MISMATCH') THEN sub.ghn_mapping_status
        ELSE 'UNMAPPED'
    END,
    sub.admin_catalog_version,
    sub.verified_pickup_address,
    sub.pickup_address_detail,
    sub.pickup_formatted_address,
    sub.pickup_latitude,
    sub.pickup_longitude,
    sub.pickup_provider_place_id,
    CASE
        WHEN sub.address_verification_status IN ('UNVERIFIED', 'VERIFIED', 'PIN_CONFIRMED', 'PENDING_REVIEW', 'REJECTED')
            THEN sub.address_verification_status
        ELSE 'UNVERIFIED'
    END,
    sub.address_verification_provider,
    COALESCE(NULLIF(BTRIM(sub.pickup_location_precision), ''), 'UNKNOWN'),
    COALESCE(NULLIF(BTRIM(sub.spatial_verification_status), ''), 'NOT_AVAILABLE'),
    sub.address_verified_at,
    sub.address_verification_failure_reason,
    'ACTIVE',
    5.00,
    0,
    NOW(),
    NOW()
FROM (
    SELECT DISTINCT ON (sr.user_id)
        sr.*,
        u.avatar_url
    FROM store_registrations sr
    JOIN users u ON u.id = sr.user_id AND u.deleted_at IS NULL
    WHERE sr.status = 'APPROVED'
      AND NOT EXISTS (
          SELECT 1 FROM stores s WHERE s.seller_id = sr.user_id
      )
    ORDER BY sr.user_id, sr.reviewed_at DESC NULLS LAST, sr.created_at DESC
) sub
ON CONFLICT (seller_id) DO NOTHING;

-- 2. Backfill for any remaining non-deleted SELLER accounts without a store row
INSERT INTO stores (
    id,
    seller_id,
    name,
    slug,
    bio,
    logo_url,
    contact_email,
    contact_phone,
    pickup_address,
    pickup_ward,
    pickup_city,
    status,
    rating,
    total_sales,
    created_at,
    updated_at
)
SELECT
    gen_random_uuid(),
    u.id,
    LEFT(COALESCE(NULLIF(BTRIM(u.alias), ''), NULLIF(BTRIM(u.full_name), ''), 'Nexus Seller Store'), 120),
    LEFT(
        COALESCE(
            NULLIF(
                TRIM(BOTH '-' FROM REGEXP_REPLACE(
                    LOWER(TRANSLATE(
                        COALESCE(NULLIF(BTRIM(u.alias), ''), NULLIF(BTRIM(u.full_name), ''), 'store'),
                        'àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđÀÁẠẢÃÂẦẤẬẨẪĂẰẮẶẲẴÈÉẸẺẼÊỀẾỆỂỄÌÍỊỈĨÒÓỌỎÕÔỒỐỘỔỖƠỜỚỢỞỠÙÚỤỦŨƯỪỨỰỬỮỲÝỴỶỸĐ',
                        'aaaaaaaaaaaaaaaaaeeeeeeeeeeeiiiiiooooooooooooooooouuuuuuuuuuuyyyyydAAAAAAAAAAAAAAAAAEEEEEEEEEEEIIIIIOOOOOOOOOOOOOOOOOUUUUUUUUUUUYYYYYD'
                    )),
                    '[^a-z0-9]+', '-', 'g'
                )),
                ''
            ),
            'store'
        ),
        120
    ) || '-' || LEFT(REPLACE(u.id::text, '-', ''), 8),
    u.bio,
    u.avatar_url,
    u.email,
    u.phone,
    LEFT(COALESCE(NULLIF(BTRIM(addr.street_address), ''), 'TP. Hồ Chí Minh'), 255),
    NULLIF(BTRIM(addr.ward), ''),
    LEFT(COALESCE(NULLIF(BTRIM(addr.province), ''), 'Thành phố Hồ Chí Minh'), 100),
    'ACTIVE',
    5.00,
    0,
    NOW(),
    NOW()
FROM users u
LEFT JOIN LATERAL (
    SELECT ua.street_address, ua.ward, ua.province
    FROM user_addresses ua
    WHERE ua.user_id = u.id
    ORDER BY
        CASE WHEN ua.address_type = 'PICKUP' THEN 0 ELSE 1 END,
        ua.is_default DESC,
        ua.created_at DESC
    LIMIT 1
) addr ON TRUE
WHERE u.deleted_at IS NULL
  AND UPPER(u.role) = 'SELLER'
  AND NOT EXISTS (
      SELECT 1 FROM stores s WHERE s.seller_id = u.id
  )
ON CONFLICT (seller_id) DO NOTHING;

-- 3. Link SELLER wallets whose store_id is currently NULL
UPDATE wallets w
SET store_id = s.id,
    updated_at = NOW()
FROM stores s
WHERE w.user_id = s.seller_id
  AND w.type = 'SELLER'
  AND w.store_id IS NULL;
