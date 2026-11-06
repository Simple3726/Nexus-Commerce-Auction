SET search_path TO commerce_svc;

-- =====================================================================
-- commerce_svc :: V6__create_re_favorite_property_tables
-- Feature 1: Buyer Favorite Properties (Catalog Service as Property Master)
-- =====================================================================

CREATE TABLE IF NOT EXISTS re_favorite_property (
    favorite_id VARCHAR(50) PRIMARY KEY,
    buyer_id    UUID        NOT NULL,
    property_id VARCHAR(50) NOT NULL,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_re_favorite_buyer_property UNIQUE (buyer_id, property_id)
);

CREATE INDEX IF NOT EXISTS ix_re_favorite_buyer ON re_favorite_property (buyer_id, created_at DESC);
CREATE INDEX IF NOT EXISTS ix_re_favorite_property ON re_favorite_property (property_id);
