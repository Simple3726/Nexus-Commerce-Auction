SET search_path TO user_svc, public;

-- =====================================================================
-- user_svc :: V17__add_address_verification_metadata (Provisional H1)
-- Phase G1: Additive schema for address verification metadata, unified
-- 2-level administrative codes, GHN mapping status, and telemetry log.
-- Reserving V16 for Wallet Ledger pending Supabase history confirmation.
-- =====================================================================

-- 1. USER_ADDRESSES: additive verification & administrative columns
ALTER TABLE user_addresses
    ADD COLUMN IF NOT EXISTS address_type                 VARCHAR(20)  NOT NULL DEFAULT 'SHIPPING',
    ADD COLUMN IF NOT EXISTS province_code                VARCHAR(32),
    ADD COLUMN IF NOT EXISTS ward_code                    VARCHAR(32),
    ADD COLUMN IF NOT EXISTS ghn_province_id              BIGINT,
    ADD COLUMN IF NOT EXISTS ghn_ward_id                  BIGINT,
    ADD COLUMN IF NOT EXISTS ghn_mapping_status           VARCHAR(30)  NOT NULL DEFAULT 'UNMAPPED',
    ADD COLUMN IF NOT EXISTS admin_catalog_version        VARCHAR(40),
    ADD COLUMN IF NOT EXISTS verified_street_address      VARCHAR(255),
    ADD COLUMN IF NOT EXISTS address_detail               VARCHAR(255),
    ADD COLUMN IF NOT EXISTS formatted_address            VARCHAR(500),
    ADD COLUMN IF NOT EXISTS verification_status          VARCHAR(30)  NOT NULL DEFAULT 'UNVERIFIED',
    ADD COLUMN IF NOT EXISTS verification_provider        VARCHAR(40),
    ADD COLUMN IF NOT EXISTS location_precision           VARCHAR(40)  NOT NULL DEFAULT 'UNKNOWN',
    ADD COLUMN IF NOT EXISTS spatial_verification_status  VARCHAR(40)  NOT NULL DEFAULT 'NOT_AVAILABLE',
    ADD COLUMN IF NOT EXISTS verified_at                  TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS verification_failure_reason  VARCHAR(64),
    ADD COLUMN IF NOT EXISTS verification_metadata        TEXT;

ALTER TABLE user_addresses DROP CONSTRAINT IF EXISTS chk_user_addresses_type;
ALTER TABLE user_addresses
    ADD CONSTRAINT chk_user_addresses_type
        CHECK (address_type IN ('SHIPPING', 'PICKUP'));

ALTER TABLE user_addresses DROP CONSTRAINT IF EXISTS chk_user_addresses_ghn_mapping;
ALTER TABLE user_addresses
    ADD CONSTRAINT chk_user_addresses_ghn_mapping
        CHECK (ghn_mapping_status IN ('MATCHED', 'UNMAPPED', 'MISMATCH'));

ALTER TABLE user_addresses DROP CONSTRAINT IF EXISTS chk_user_addresses_verification_status;
ALTER TABLE user_addresses
    ADD CONSTRAINT chk_user_addresses_verification_status
        CHECK (verification_status IN ('UNVERIFIED', 'VERIFIED', 'PIN_CONFIRMED', 'PENDING_REVIEW', 'REJECTED'));

ALTER TABLE user_addresses DROP CONSTRAINT IF EXISTS chk_user_addresses_location_precision;
ALTER TABLE user_addresses
    ADD CONSTRAINT chk_user_addresses_location_precision
        CHECK (location_precision IN (
            'ROOFTOP', 'RANGE_INTERPOLATED', 'STREET',
            'WARD_CENTROID', 'PROVINCE_CENTROID', 'APPROXIMATE', 'UNKNOWN'
        ));

ALTER TABLE user_addresses DROP CONSTRAINT IF EXISTS chk_user_addresses_spatial_status;
ALTER TABLE user_addresses
    ADD CONSTRAINT chk_user_addresses_spatial_status
        CHECK (spatial_verification_status IN ('VERIFIED_POLYGON', 'NOT_AVAILABLE', 'OUT_OF_BOUNDARY'));

ALTER TABLE user_addresses DROP CONSTRAINT IF EXISTS chk_user_addresses_verified_evidence;
ALTER TABLE user_addresses
    ADD CONSTRAINT chk_user_addresses_verified_evidence
        CHECK (
            (verification_status <> 'VERIFIED' AND verification_status <> 'PIN_CONFIRMED')
            OR (
                verification_status = 'VERIFIED'
                AND verified_at IS NOT NULL
                AND provider_place_id IS NOT NULL
                AND latitude IS NOT NULL
                AND longitude IS NOT NULL
            )
            OR (
                verification_status = 'PIN_CONFIRMED'
                AND verified_at IS NOT NULL
                AND latitude IS NOT NULL
                AND longitude IS NOT NULL
            )
        );

CREATE INDEX IF NOT EXISTS idx_user_addresses_verification_status
    ON user_addresses (verification_status, user_id);

CREATE INDEX IF NOT EXISTS idx_user_addresses_admin_codes
    ON user_addresses (province_code, ward_code);

-- 2. STORE_REGISTRATIONS: additive pickup verification metadata
ALTER TABLE store_registrations
    ADD COLUMN IF NOT EXISTS pickup_province_code              VARCHAR(32),
    ADD COLUMN IF NOT EXISTS pickup_ward_code                  VARCHAR(32),
    ADD COLUMN IF NOT EXISTS ghn_province_id                   BIGINT,
    ADD COLUMN IF NOT EXISTS ghn_ward_id                       BIGINT,
    ADD COLUMN IF NOT EXISTS ghn_mapping_status                VARCHAR(30)   NOT NULL DEFAULT 'UNMAPPED',
    ADD COLUMN IF NOT EXISTS admin_catalog_version             VARCHAR(40),
    ADD COLUMN IF NOT EXISTS verified_pickup_address           VARCHAR(255),
    ADD COLUMN IF NOT EXISTS pickup_address_detail             VARCHAR(255),
    ADD COLUMN IF NOT EXISTS pickup_formatted_address          VARCHAR(500),
    ADD COLUMN IF NOT EXISTS pickup_latitude                   NUMERIC(10, 7),
    ADD COLUMN IF NOT EXISTS pickup_longitude                  NUMERIC(10, 7),
    ADD COLUMN IF NOT EXISTS pickup_provider_place_id          VARCHAR(255),
    ADD COLUMN IF NOT EXISTS address_verification_status       VARCHAR(30)   NOT NULL DEFAULT 'UNVERIFIED',
    ADD COLUMN IF NOT EXISTS address_verification_provider     VARCHAR(40),
    ADD COLUMN IF NOT EXISTS pickup_location_precision         VARCHAR(40)   NOT NULL DEFAULT 'UNKNOWN',
    ADD COLUMN IF NOT EXISTS spatial_verification_status       VARCHAR(40)   NOT NULL DEFAULT 'NOT_AVAILABLE',
    ADD COLUMN IF NOT EXISTS address_verified_at               TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS address_verification_failure_reason VARCHAR(64);

ALTER TABLE store_registrations DROP CONSTRAINT IF EXISTS chk_store_reg_addr_verif_status;
ALTER TABLE store_registrations
    ADD CONSTRAINT chk_store_reg_addr_verif_status
        CHECK (address_verification_status IN ('UNVERIFIED', 'VERIFIED', 'PIN_CONFIRMED', 'PENDING_REVIEW', 'REJECTED'));

-- 3. SELLER_REGISTRATIONS: additive pickup verification metadata
ALTER TABLE seller_registrations
    ADD COLUMN IF NOT EXISTS pickup_province_code              VARCHAR(32),
    ADD COLUMN IF NOT EXISTS pickup_ward_code                  VARCHAR(32),
    ADD COLUMN IF NOT EXISTS ghn_province_id                   BIGINT,
    ADD COLUMN IF NOT EXISTS ghn_ward_id                       BIGINT,
    ADD COLUMN IF NOT EXISTS ghn_mapping_status                VARCHAR(30)   NOT NULL DEFAULT 'UNMAPPED',
    ADD COLUMN IF NOT EXISTS admin_catalog_version             VARCHAR(40),
    ADD COLUMN IF NOT EXISTS verified_pickup_address           VARCHAR(255),
    ADD COLUMN IF NOT EXISTS pickup_address_detail             VARCHAR(255),
    ADD COLUMN IF NOT EXISTS pickup_formatted_address          VARCHAR(500),
    ADD COLUMN IF NOT EXISTS pickup_latitude                   NUMERIC(10, 7),
    ADD COLUMN IF NOT EXISTS pickup_longitude                  NUMERIC(10, 7),
    ADD COLUMN IF NOT EXISTS pickup_provider_place_id          VARCHAR(255),
    ADD COLUMN IF NOT EXISTS address_verification_status       VARCHAR(30)   NOT NULL DEFAULT 'UNVERIFIED',
    ADD COLUMN IF NOT EXISTS address_verification_provider     VARCHAR(40),
    ADD COLUMN IF NOT EXISTS pickup_location_precision         VARCHAR(40)   NOT NULL DEFAULT 'UNKNOWN',
    ADD COLUMN IF NOT EXISTS spatial_verification_status       VARCHAR(40)   NOT NULL DEFAULT 'NOT_AVAILABLE',
    ADD COLUMN IF NOT EXISTS address_verified_at               TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS address_verification_failure_reason VARCHAR(64);

ALTER TABLE seller_registrations DROP CONSTRAINT IF EXISTS chk_seller_reg_addr_verif_status;
ALTER TABLE seller_registrations
    ADD CONSTRAINT chk_seller_reg_addr_verif_status
        CHECK (address_verification_status IN ('UNVERIFIED', 'VERIFIED', 'PIN_CONFIRMED', 'PENDING_REVIEW', 'REJECTED'));

-- 4. STORES: additive pickup verification metadata
ALTER TABLE stores
    ADD COLUMN IF NOT EXISTS pickup_province_code              VARCHAR(32),
    ADD COLUMN IF NOT EXISTS pickup_ward_code                  VARCHAR(32),
    ADD COLUMN IF NOT EXISTS ghn_province_id                   BIGINT,
    ADD COLUMN IF NOT EXISTS ghn_ward_id                       BIGINT,
    ADD COLUMN IF NOT EXISTS ghn_mapping_status                VARCHAR(30)   NOT NULL DEFAULT 'UNMAPPED',
    ADD COLUMN IF NOT EXISTS admin_catalog_version             VARCHAR(40),
    ADD COLUMN IF NOT EXISTS verified_pickup_address           VARCHAR(255),
    ADD COLUMN IF NOT EXISTS pickup_address_detail             VARCHAR(255),
    ADD COLUMN IF NOT EXISTS pickup_formatted_address          VARCHAR(500),
    ADD COLUMN IF NOT EXISTS pickup_latitude                   NUMERIC(10, 7),
    ADD COLUMN IF NOT EXISTS pickup_longitude                  NUMERIC(10, 7),
    ADD COLUMN IF NOT EXISTS pickup_provider_place_id          VARCHAR(255),
    ADD COLUMN IF NOT EXISTS address_verification_status       VARCHAR(30)   NOT NULL DEFAULT 'UNVERIFIED',
    ADD COLUMN IF NOT EXISTS address_verification_provider     VARCHAR(40),
    ADD COLUMN IF NOT EXISTS pickup_location_precision         VARCHAR(40)   NOT NULL DEFAULT 'UNKNOWN',
    ADD COLUMN IF NOT EXISTS spatial_verification_status       VARCHAR(40)   NOT NULL DEFAULT 'NOT_AVAILABLE',
    ADD COLUMN IF NOT EXISTS address_verified_at               TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS address_verification_failure_reason VARCHAR(64);

ALTER TABLE stores DROP CONSTRAINT IF EXISTS chk_stores_addr_verif_status;
ALTER TABLE stores
    ADD CONSTRAINT chk_stores_addr_verif_status
        CHECK (address_verification_status IN ('UNVERIFIED', 'VERIFIED', 'PIN_CONFIRMED', 'PENDING_REVIEW', 'REJECTED'));

-- 5. Append-only telemetry table for SHADOW / ENFORCE verification audits
CREATE TABLE IF NOT EXISTS address_verification_audit_log (
    id                          UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
    target_type                 VARCHAR(40)  NOT NULL,
    target_id                   UUID,
    user_id                     UUID,
    rollout_mode                VARCHAR(20)  NOT NULL,
    action_type                 VARCHAR(30)  NOT NULL,
    verification_status         VARCHAR(30)  NOT NULL,
    failure_reason              VARCHAR(64),
    provider                    VARCHAR(40),
    location_precision          VARCHAR(40),
    spatial_verification_status VARCHAR(40),
    province_code               VARCHAR(32),
    ward_code                   VARCHAR(32),
    blocked                     BOOLEAN      NOT NULL DEFAULT FALSE,
    created_at                  TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_addr_verif_audit_user_created
    ON address_verification_audit_log (user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_addr_verif_audit_target
    ON address_verification_audit_log (target_type, target_id, created_at DESC);
