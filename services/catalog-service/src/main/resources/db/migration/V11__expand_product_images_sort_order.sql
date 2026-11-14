-- =====================================================================
-- catalog-service :: V11__expand_product_images_sort_order.sql
-- Allow up to 15 product images per product (expanding from original 5)
-- =====================================================================

SET search_path TO catalog_svc, public;

ALTER TABLE product_images
    DROP CONSTRAINT IF EXISTS ck_product_images_sort;

ALTER TABLE product_images
    ADD CONSTRAINT ck_product_images_sort CHECK (sort_order BETWEEN 0 AND 15);

