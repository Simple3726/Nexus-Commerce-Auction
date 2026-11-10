SET search_path TO user_svc;

-- =====================================================================
-- user_svc :: V9__create_user_addresses_table
-- Address Management + Interactive Map (GPS Coordinates & Geocoding)
-- =====================================================================

CREATE TABLE IF NOT EXISTS user_addresses (
    id                 UUID           PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id            UUID           NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    label              VARCHAR(80)    NOT NULL DEFAULT 'Home',
    recipient_name     VARCHAR(100)   NOT NULL,
    phone_number       VARCHAR(20)    NOT NULL,
    province           VARCHAR(100)   NOT NULL,
    ward               VARCHAR(100),
    street_address     VARCHAR(255)   NOT NULL,
    full_address       VARCHAR(500)   NOT NULL,
    country            VARCHAR(80)    NOT NULL DEFAULT 'Vietnam',
    delivery_notes     VARCHAR(255),
    latitude           NUMERIC(10, 7),
    longitude          NUMERIC(10, 7),
    provider_place_id  VARCHAR(255),
    map_provider       VARCHAR(30)    DEFAULT 'GOONG',
    is_default         BOOLEAN        NOT NULL DEFAULT FALSE,
    created_at         TIMESTAMPTZ    NOT NULL DEFAULT NOW(),
    updated_at         TIMESTAMPTZ    NOT NULL DEFAULT NOW(),

    CONSTRAINT chk_user_addresses_lat CHECK (latitude IS NULL OR (latitude BETWEEN -90.0 AND 90.0)),
    CONSTRAINT chk_user_addresses_lng CHECK (longitude IS NULL OR (longitude BETWEEN -180.0 AND 180.0))
);

CREATE INDEX IF NOT EXISTS idx_user_addresses_user_id
    ON user_addresses (user_id, is_default DESC, created_at DESC);

-- Đảm bảo mỗi user chỉ có tối đa 1 địa chỉ mặc định (is_default = TRUE)
CREATE UNIQUE INDEX IF NOT EXISTS uq_user_addresses_one_default_per_user
    ON user_addresses (user_id)
    WHERE is_default = TRUE;

COMMENT ON TABLE  user_addresses IS 'Danh sách địa chỉ giao hàng / kho hàng của người dùng kèm tọa độ GPS';
COMMENT ON COLUMN user_addresses.latitude IS 'Vĩ độ GPS (-90..90), độ chính xác 7 chữ số thập phân (~1.1cm)';
COMMENT ON COLUMN user_addresses.longitude IS 'Kinh độ GPS (-180..180), độ chính xác 7 chữ số thập phân (~1.1cm)';
COMMENT ON COLUMN user_addresses.provider_place_id IS 'Place ID từ nhà cung cấp bản đồ (Goong / Nominatim), chỉ dùng tham khảo';

