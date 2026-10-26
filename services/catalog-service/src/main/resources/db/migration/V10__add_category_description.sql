-- =====================================================================
-- catalog-service :: V10__add_category_description.sql
-- Add description column to categories table for STORE and GLOBAL categories
-- =====================================================================

SET search_path TO catalog_svc, public;

ALTER TABLE categories
    ADD COLUMN description TEXT;
