-- Product-to-Category current-state memberships.
-- products.category_id remains the legacy compatibility anchor during the M:N transition.
SET search_path TO catalog_svc, public;

CREATE TABLE product_category_memberships (
  product_id  UUID NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
  category_id UUID NOT NULL REFERENCES categories(id) ON DELETE RESTRICT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  created_by  UUID,
  CONSTRAINT pk_product_category_memberships PRIMARY KEY (product_id, category_id)
);

CREATE INDEX ix_product_category_memberships_category_product
  ON product_category_memberships (category_id, product_id);

-- Preserve every existing legacy relationship. A Category that is now inactive or
-- soft-deleted is still a historical/current legacy link; eligibility validation is
-- applied only when a new membership is requested by the application.
INSERT INTO product_category_memberships (product_id, category_id, created_at, created_by)
SELECT id, category_id, created_at, created_by
FROM products
ON CONFLICT (product_id, category_id) DO NOTHING;
