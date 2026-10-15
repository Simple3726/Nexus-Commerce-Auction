-- =====================================================================
-- catalog-service :: V1__init.sql
-- Catalog database initial schema
-- =====================================================================

-- Schema catalog_svc và extension pg_trgm được khởi tạo bởi superuser (00_local_override.sql)
SET search_path TO catalog_svc, extensions, public;

-- 1. Categories
CREATE TABLE IF NOT EXISTS categories (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  parent_id  UUID REFERENCES categories(id),
  name       VARCHAR(150) NOT NULL,
  level      INT          NOT NULL,
  status     VARCHAR(20)  NOT NULL DEFAULT 'ACTIVE',
  created_at TIMESTAMPTZ  NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ  NOT NULL DEFAULT CURRENT_TIMESTAMP,
  deleted_at TIMESTAMPTZ,
  created_by UUID,
  updated_by UUID,
  CONSTRAINT ck_categories_level CHECK (level >= 1 AND level <= 3),
  CONSTRAINT ck_categories_status CHECK (status IN ('ACTIVE','INACTIVE')),
  CONSTRAINT ck_categories_not_self_parent CHECK (parent_id IS NULL OR parent_id <> id)
);
CREATE INDEX IF NOT EXISTS ix_categories_parent ON categories (parent_id);

-- Default root category for development
INSERT INTO categories (id, parent_id, name, level, status)
VALUES ('00000000-0000-0000-0000-000000000001', NULL, 'General Category', 1, 'ACTIVE')
ON CONFLICT (id) DO NOTHING;

-- 2. Category Attributes
CREATE TABLE IF NOT EXISTS category_attributes (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  category_id    UUID NOT NULL REFERENCES categories(id),
  code           VARCHAR(50)  NOT NULL,
  name           VARCHAR(100) NOT NULL,
  scope          VARCHAR(20)  NOT NULL,
  data_type      VARCHAR(20)  NOT NULL,
  allowed_values JSONB,
  unit           VARCHAR(20),
  is_required    BOOLEAN      NOT NULL DEFAULT FALSE,
  created_at     TIMESTAMPTZ  NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at     TIMESTAMPTZ  NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT ck_cat_attr_scope     CHECK (scope IN ('PRODUCT','VARIANT')),
  CONSTRAINT ck_cat_attr_data_type CHECK (data_type IN ('TEXT','NUMBER','SELECT')),
  CONSTRAINT uq_cat_attr_code UNIQUE (category_id, code)
);

-- 3. Products
CREATE TABLE IF NOT EXISTS products (
  id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  category_id        UUID NOT NULL REFERENCES categories(id),
  seller_id          UUID NOT NULL,
  name               VARCHAR(255)   NOT NULL,
  description        TEXT,
  condition          VARCHAR(20)    NOT NULL,
  display_price      NUMERIC(19,2)  NOT NULL,
  currency           VARCHAR(3)     NOT NULL DEFAULT 'VND',
  is_auction_enabled BOOLEAN        NOT NULL DEFAULT FALSE,
  status             VARCHAR(20)    NOT NULL DEFAULT 'DRAFT',
  version            BIGINT         NOT NULL DEFAULT 0,
  created_at         TIMESTAMPTZ    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at         TIMESTAMPTZ    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  deleted_at         TIMESTAMPTZ,
  created_by         UUID,
  updated_by         UUID,
  CONSTRAINT ck_products_condition CHECK (condition IN ('NEW','LIKE_NEW','USED')),
  CONSTRAINT ck_products_status    CHECK (status IN ('DRAFT','ACTIVE','INACTIVE')),
  CONSTRAINT ck_products_price     CHECK (display_price >= 0)
);
CREATE INDEX IF NOT EXISTS ix_products_category ON products (category_id) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS ix_products_seller   ON products (seller_id)   WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS ix_products_status   ON products (status)      WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS ix_products_name_trgm ON products USING gin (name gin_trgm_ops);

-- 4. Product Images
CREATE TABLE IF NOT EXISTS product_images (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id UUID NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  image_url  TEXT NOT NULL,
  is_primary BOOLEAN NOT NULL DEFAULT FALSE,
  sort_order INT     NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT ck_product_images_sort CHECK (sort_order BETWEEN 0 AND 4),
  CONSTRAINT uq_product_images_sort UNIQUE (product_id, sort_order)
);
CREATE UNIQUE INDEX IF NOT EXISTS ux_product_images_primary ON product_images (product_id) WHERE is_primary;

-- 5. Product Variants
CREATE TABLE IF NOT EXISTS product_variants (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id   UUID NOT NULL REFERENCES products(id),
  sku          VARCHAR(100)  NOT NULL,
  variant_name VARCHAR(255)  NOT NULL,
  price        NUMERIC(19,2) NOT NULL,
  status       VARCHAR(20)   NOT NULL DEFAULT 'ACTIVE',
  created_at   TIMESTAMPTZ   NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at   TIMESTAMPTZ   NOT NULL DEFAULT CURRENT_TIMESTAMP,
  deleted_at   TIMESTAMPTZ,
  CONSTRAINT uq_variants_sku UNIQUE (sku),
  CONSTRAINT ck_variants_status CHECK (status IN ('ACTIVE','INACTIVE')),
  CONSTRAINT ck_variants_price  CHECK (price >= 0)
);
CREATE INDEX IF NOT EXISTS ix_variants_product ON product_variants (product_id) WHERE deleted_at IS NULL;

-- 6. Product Attribute Values
CREATE TABLE IF NOT EXISTS product_attribute_values (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id   UUID NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  attribute_id UUID NOT NULL REFERENCES category_attributes(id),
  value        TEXT NOT NULL,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT uq_product_attr UNIQUE (product_id, attribute_id)
);
CREATE INDEX IF NOT EXISTS ix_product_attr_attribute ON product_attribute_values (attribute_id);

-- 7. Variant Attribute Values
CREATE TABLE IF NOT EXISTS variant_attribute_values (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  variant_id   UUID NOT NULL REFERENCES product_variants(id) ON DELETE CASCADE,
  attribute_id UUID NOT NULL REFERENCES category_attributes(id),
  value        VARCHAR(255) NOT NULL,
  created_at   TIMESTAMPTZ  NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT uq_variant_attr UNIQUE (variant_id, attribute_id)
);
CREATE INDEX IF NOT EXISTS ix_variant_attr_attribute ON variant_attribute_values (attribute_id);

-- 8. Outbox Event (Reliable Event-Driven Publishing)
CREATE TABLE IF NOT EXISTS outbox_event (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_type     VARCHAR(100) NOT NULL,
  aggregate_type VARCHAR(100) NOT NULL,
  aggregate_id   UUID         NOT NULL,
  payload        JSONB        NOT NULL,
  trace_id       VARCHAR(64),
  retry_count    INT          NOT NULL DEFAULT 0,
  last_error     TEXT,
  created_at     TIMESTAMPTZ  NOT NULL DEFAULT CURRENT_TIMESTAMP,
  published_at   TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS ix_outbox_pending ON outbox_event (created_at) WHERE published_at IS NULL;

-- 9. Inbox Event (Idempotent Event Consumption)
CREATE TABLE IF NOT EXISTS inbox_event (
  event_id       UUID PRIMARY KEY,
  event_type     VARCHAR(100) NOT NULL,
  source_service VARCHAR(50)  NOT NULL,
  payload        JSONB        NOT NULL,
  trace_id       VARCHAR(64),
  status         VARCHAR(20)  NOT NULL DEFAULT 'RECEIVED',
  retry_count    INT          NOT NULL DEFAULT 0,
  last_error     TEXT,
  received_at    TIMESTAMPTZ  NOT NULL DEFAULT CURRENT_TIMESTAMP,
  processed_at   TIMESTAMPTZ,
  CONSTRAINT ck_inbox_status CHECK (status IN ('RECEIVED','PROCESSED','FAILED'))
);
CREATE INDEX IF NOT EXISTS ix_inbox_unprocessed ON inbox_event (received_at) WHERE status <> 'PROCESSED';
