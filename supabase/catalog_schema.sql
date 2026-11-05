-- =====================================================================
-- NEXUS E-COMMERCE & AUCTION PLATFORM
-- Catalog Microservice - Complete Database Schema for Supabase
-- Target Schema: public (Compatible with Supabase SQL Editor & Table Editor)
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. EXTENSIONS
-- ---------------------------------------------------------------------
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE EXTENSION IF NOT EXISTS unaccent;

-- Immutable unaccent wrapper for expression indexing
CREATE OR REPLACE FUNCTION public.f_unaccent(text)
  RETURNS text AS
$func$
SELECT unaccent($1)
$func$ LANGUAGE sql IMMUTABLE PARALLEL SAFE;

-- ---------------------------------------------------------------------
-- 2. TABLE: categories (Multi-level Hierarchy: Global & Store Scope)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.categories (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  parent_id  UUID REFERENCES public.categories(id),
  name       VARCHAR(150) NOT NULL,
  level      INT          NOT NULL,
  status     VARCHAR(20)  NOT NULL DEFAULT 'ACTIVE',
  created_at TIMESTAMPTZ  NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ  NOT NULL DEFAULT CURRENT_TIMESTAMP,
  deleted_at TIMESTAMPTZ,
  created_by UUID,
  updated_by UUID,
  scope      VARCHAR(10),
  seller_id  UUID,
  CONSTRAINT ck_categories_level CHECK (level >= 1 AND level <= 3),
  CONSTRAINT ck_categories_status CHECK (status IN ('ACTIVE','INACTIVE')),
  CONSTRAINT ck_categories_not_self_parent CHECK (parent_id IS NULL OR parent_id <> id),
  CONSTRAINT ck_categories_scope_context CHECK (
      (scope IS NULL AND seller_id IS NULL)
      OR (scope = 'GLOBAL' AND seller_id IS NULL)
      OR (scope = 'STORE' AND seller_id IS NOT NULL)
  )
);

CREATE INDEX IF NOT EXISTS ix_categories_parent ON public.categories (parent_id);
CREATE INDEX IF NOT EXISTS ix_categories_public_context_parent_name
    ON public.categories (scope, seller_id, parent_id, name, id)
    WHERE deleted_at IS NULL AND status = 'ACTIVE' AND scope IS NOT NULL;

-- ---------------------------------------------------------------------
-- 3. TABLE: category_attributes (EAV Specification for Category)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.category_attributes (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  category_id    UUID NOT NULL REFERENCES public.categories(id) ON DELETE CASCADE,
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

-- ---------------------------------------------------------------------
-- 4. TABLE: products (Core Product Listing)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.products (
  id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  category_id        UUID NOT NULL REFERENCES public.categories(id),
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

CREATE INDEX IF NOT EXISTS ix_products_category ON public.products (category_id) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS ix_products_seller   ON public.products (seller_id)   WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS ix_products_status   ON public.products (status)      WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS ix_products_name_trgm ON public.products USING gin (name gin_trgm_ops);
CREATE INDEX IF NOT EXISTS ix_products_name_unaccent_trgm
  ON public.products USING gin (public.f_unaccent(name) gin_trgm_ops);
CREATE INDEX IF NOT EXISTS ix_products_desc_unaccent_trgm
  ON public.products USING gin (public.f_unaccent(description) gin_trgm_ops)
  WHERE description IS NOT NULL;

-- ---------------------------------------------------------------------
-- 5. TABLE: product_images (Multi-image Gallery with Primary Selection)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.product_images (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  image_url  TEXT NOT NULL,
  is_primary BOOLEAN NOT NULL DEFAULT FALSE,
  sort_order INT     NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT ck_product_images_sort CHECK (sort_order BETWEEN 0 AND 4),
  CONSTRAINT uq_product_images_sort UNIQUE (product_id, sort_order)
);

CREATE UNIQUE INDEX IF NOT EXISTS ux_product_images_primary ON public.product_images (product_id) WHERE is_primary;

-- ---------------------------------------------------------------------
-- 6. TABLE: product_variants (SKUs, Pricing & Status)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.product_variants (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id   UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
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

CREATE INDEX IF NOT EXISTS ix_variants_product ON public.product_variants (product_id) WHERE deleted_at IS NULL;

-- ---------------------------------------------------------------------
-- 7. TABLE: product_attribute_values (Product Level Attributes)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.product_attribute_values (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id   UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  attribute_id UUID NOT NULL REFERENCES public.category_attributes(id) ON DELETE CASCADE,
  value        TEXT NOT NULL,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT uq_product_attr UNIQUE (product_id, attribute_id)
);

CREATE INDEX IF NOT EXISTS ix_product_attr_attribute ON public.product_attribute_values (attribute_id);

-- ---------------------------------------------------------------------
-- 8. TABLE: variant_attribute_values (Variant Level Attributes)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.variant_attribute_values (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  variant_id   UUID NOT NULL REFERENCES public.product_variants(id) ON DELETE CASCADE,
  attribute_id UUID NOT NULL REFERENCES public.category_attributes(id) ON DELETE CASCADE,
  value        VARCHAR(255) NOT NULL,
  created_at   TIMESTAMPTZ  NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT uq_variant_attr UNIQUE (variant_id, attribute_id)
);

CREATE INDEX IF NOT EXISTS ix_variant_attr_attribute ON public.variant_attribute_values (attribute_id);

-- ---------------------------------------------------------------------
-- 9. TABLE: product_category_memberships (M:N Multi-category Mapping)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.product_category_memberships (
  product_id  UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  category_id UUID NOT NULL REFERENCES public.categories(id) ON DELETE CASCADE,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  created_by  UUID,
  CONSTRAINT pk_product_category_memberships PRIMARY KEY (product_id, category_id)
);

CREATE INDEX IF NOT EXISTS ix_product_category_memberships_category_product
  ON public.product_category_memberships (category_id, product_id);

-- ---------------------------------------------------------------------
-- 10. TABLES: Migration Backlogs
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.category_legacy_scope_backlog (
    category_id UUID PRIMARY KEY REFERENCES public.categories(id) ON DELETE CASCADE,
    detected_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS public.store_category_mapping_legacy_backlog (
    store_category_id UUID PRIMARY KEY REFERENCES public.categories(id) ON DELETE CASCADE,
    detected_at       TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- ---------------------------------------------------------------------
-- 11. TABLE: store_category_global_mappings (Store-to-Global Taxonomy)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.store_category_global_mappings (
    store_category_id  UUID PRIMARY KEY REFERENCES public.categories(id) ON DELETE CASCADE,
    global_category_id UUID NOT NULL REFERENCES public.categories(id) ON DELETE CASCADE,
    status             VARCHAR(10) NOT NULL DEFAULT 'PENDING',
    requested_by       UUID NOT NULL,
    requested_at       TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    request_reason     TEXT,
    reviewed_by        UUID,
    reviewed_at        TIMESTAMPTZ,
    review_reason      TEXT,
    version            BIGINT NOT NULL DEFAULT 0,
    created_at         TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at         TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT ck_store_category_global_mappings_status
        CHECK (status IN ('PENDING', 'APPROVED', 'REJECTED')),
    CONSTRAINT ck_store_category_global_mappings_review_metadata
        CHECK (
            (status = 'PENDING'
                AND reviewed_by IS NULL
                AND reviewed_at IS NULL
                AND review_reason IS NULL)
            OR
            (status IN ('APPROVED', 'REJECTED')
                AND reviewed_by IS NOT NULL
                AND reviewed_at IS NOT NULL)
        ),
    CONSTRAINT ck_store_category_global_mappings_review_after_request
        CHECK (reviewed_at IS NULL OR reviewed_at >= requested_at),
    CONSTRAINT ck_store_category_global_mappings_version
        CHECK (version >= 0)
);

CREATE INDEX IF NOT EXISTS ix_store_category_global_mappings_global_status_store
    ON public.store_category_global_mappings (global_category_id, status, store_category_id);

-- ---------------------------------------------------------------------
-- 12. TABLE: store_category_global_mapping_audit (Mapping Audit Log)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.store_category_global_mapping_audit (
    audit_id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    store_category_id  UUID NOT NULL,
    global_category_id UUID NOT NULL,
    status             VARCHAR(10) NOT NULL,
    event_type         VARCHAR(10) NOT NULL,
    requested_by       UUID NOT NULL,
    requested_at       TIMESTAMPTZ NOT NULL,
    request_reason     TEXT,
    reviewed_by        UUID,
    reviewed_at        TIMESTAMPTZ,
    review_reason      TEXT,
    version            BIGINT NOT NULL,
    changed_at         TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT ck_store_category_global_mapping_audit_event_type
        CHECK (event_type IN ('INSERT', 'UPDATE', 'DELETE')),
    CONSTRAINT ck_store_category_global_mapping_audit_status
        CHECK (status IN ('PENDING', 'APPROVED', 'REJECTED'))
);

CREATE INDEX IF NOT EXISTS ix_store_category_global_mapping_audit_store_changed
    ON public.store_category_global_mapping_audit (store_category_id, changed_at, audit_id);
CREATE INDEX IF NOT EXISTS ix_store_category_global_mapping_audit_global_changed
    ON public.store_category_global_mapping_audit (global_category_id, changed_at, audit_id);

-- ---------------------------------------------------------------------
-- 13. TABLE: product_hide_states (Admin Moderation Visibility)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.product_hide_states (
    product_id      UUID PRIMARY KEY REFERENCES public.products(id) ON DELETE CASCADE,
    is_hidden       BOOLEAN NOT NULL DEFAULT FALSE,
    hidden_by       UUID,
    hidden_at       TIMESTAMPTZ,
    hide_reason     TEXT,
    unhidden_by     UUID,
    unhidden_at     TIMESTAMPTZ,
    unhide_reason   TEXT,
    version         BIGINT NOT NULL DEFAULT 0,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT ck_product_hide_states_version CHECK (version >= 0)
);

CREATE INDEX IF NOT EXISTS ix_product_hide_states_hidden_product
    ON public.product_hide_states (product_id)
    WHERE is_hidden;

-- ---------------------------------------------------------------------
-- 14. TABLE: product_hide_audit (Moderation Audit Log)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.product_hide_audit (
    audit_id        UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    product_id      UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
    event_type      VARCHAR(10) NOT NULL,
    actor_id        UUID NOT NULL,
    reason          TEXT NOT NULL,
    occurred_at     TIMESTAMPTZ NOT NULL,
    state_version   BIGINT NOT NULL,
    CONSTRAINT ck_product_hide_audit_event_type CHECK (event_type IN ('HIDE', 'UNHIDE')),
    CONSTRAINT ck_product_hide_audit_version CHECK (state_version >= 0)
);

CREATE INDEX IF NOT EXISTS ix_product_hide_audit_product_occurred
    ON public.product_hide_audit (product_id, occurred_at, audit_id);

-- ---------------------------------------------------------------------
-- 15. TABLE: outbox_event (Transactional Outbox Pattern)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.outbox_event (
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

CREATE INDEX IF NOT EXISTS ix_outbox_pending ON public.outbox_event (created_at) WHERE published_at IS NULL;

-- ---------------------------------------------------------------------
-- 16. TABLE: inbox_event (Idempotent Event Consumer Pattern)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.inbox_event (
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

CREATE INDEX IF NOT EXISTS ix_inbox_unprocessed ON public.inbox_event (received_at) WHERE status <> 'PROCESSED';

-- ---------------------------------------------------------------------
-- 17. ROW LEVEL SECURITY (RLS) POLICIES FOR SUPABASE
-- ---------------------------------------------------------------------
ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Public categories are viewable by everyone" ON public.categories;
CREATE POLICY "Public categories are viewable by everyone" ON public.categories FOR ALL USING (true) WITH CHECK (true);

ALTER TABLE public.category_attributes ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Public category_attributes are viewable by everyone" ON public.category_attributes;
CREATE POLICY "Public category_attributes are viewable by everyone" ON public.category_attributes FOR ALL USING (true) WITH CHECK (true);

ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Public products are viewable by everyone" ON public.products;
CREATE POLICY "Public products are viewable by everyone" ON public.products FOR ALL USING (true) WITH CHECK (true);

ALTER TABLE public.product_images ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Public product_images are viewable by everyone" ON public.product_images;
CREATE POLICY "Public product_images are viewable by everyone" ON public.product_images FOR ALL USING (true) WITH CHECK (true);

ALTER TABLE public.product_variants ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Public product_variants are viewable by everyone" ON public.product_variants;
CREATE POLICY "Public product_variants are viewable by everyone" ON public.product_variants FOR ALL USING (true) WITH CHECK (true);

ALTER TABLE public.product_attribute_values ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Public product_attribute_values are viewable by everyone" ON public.product_attribute_values;
CREATE POLICY "Public product_attribute_values are viewable by everyone" ON public.product_attribute_values FOR ALL USING (true) WITH CHECK (true);

ALTER TABLE public.variant_attribute_values ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Public variant_attribute_values are viewable by everyone" ON public.variant_attribute_values;
CREATE POLICY "Public variant_attribute_values are viewable by everyone" ON public.variant_attribute_values FOR ALL USING (true) WITH CHECK (true);

ALTER TABLE public.product_category_memberships ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Public memberships are viewable by everyone" ON public.product_category_memberships;
CREATE POLICY "Public memberships are viewable by everyone" ON public.product_category_memberships FOR ALL USING (true) WITH CHECK (true);

ALTER TABLE public.store_category_global_mappings ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Public mappings are viewable by everyone" ON public.store_category_global_mappings;
CREATE POLICY "Public mappings are viewable by everyone" ON public.store_category_global_mappings FOR ALL USING (true) WITH CHECK (true);

ALTER TABLE public.product_hide_states ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Public hide states are viewable by everyone" ON public.product_hide_states;
CREATE POLICY "Public hide states are viewable by everyone" ON public.product_hide_states FOR ALL USING (true) WITH CHECK (true);
