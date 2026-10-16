-- =====================================================================
-- catalog-service :: V3__search_trgm_unaccent_indexing.sql
-- Enhanced Search Indexing: pg_trgm + unaccent + immutable function
-- =====================================================================

SET search_path TO catalog_svc, extensions, public;

-- 1. Ensure unaccent extension exists in extensions schema
CREATE EXTENSION IF NOT EXISTS unaccent WITH SCHEMA extensions;

-- 2. Create immutable wrapper function for unaccent
-- PostgreSQL requires an IMMUTABLE function to build an expression-based index.
-- extensions.unaccent(text) is STABLE by default because it depends on the dictionary configuration.
-- Explicitly binding the dictionary enables deterministic IMMUTABLE index evaluation.
CREATE OR REPLACE FUNCTION catalog_svc.f_unaccent(text)
  RETURNS text AS
$func$
SELECT extensions.unaccent('extensions.unaccent', $1)
$func$ LANGUAGE sql IMMUTABLE PARALLEL SAFE;

-- 3. GIN Trigram index on unaccented product name for typo-tolerance and accent-insensitive search
CREATE INDEX IF NOT EXISTS ix_products_name_unaccent_trgm
  ON catalog_svc.products USING gin (catalog_svc.f_unaccent(name) extensions.gin_trgm_ops);

-- 4. GIN Trigram index on unaccented product description for keyword search
CREATE INDEX IF NOT EXISTS ix_products_desc_unaccent_trgm
  ON catalog_svc.products USING gin (catalog_svc.f_unaccent(description) extensions.gin_trgm_ops)
  WHERE description IS NOT NULL;
