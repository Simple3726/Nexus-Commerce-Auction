-- =====================================================================
-- catalog-service :: V12__seed_category_attributes.sql
-- Seed category attributes for testing variant attribute validation
-- =====================================================================

-- Ensure referenced categories exist before inserting category attributes
INSERT INTO categories (id, name, level, status, scope)
VALUES
  ('22222222-2222-4222-8222-222222222222', 'Planar Magnetic Headphones', 1, 'ACTIVE', 'GLOBAL'),
  ('00000000-0000-0000-0000-000000000001', 'Haute Horology & Timepieces', 1, 'ACTIVE', 'GLOBAL')
ON CONFLICT (id) DO NOTHING;

INSERT INTO category_attributes (id, category_id, code, name, scope, data_type, is_required)
VALUES
  ('a3333333-4444-5555-6666-777777777777', '22222222-2222-4222-8222-222222222222', 'color', 'Màu sắc (Color)', 'VARIANT', 'TEXT', false),
  ('a4444444-4444-5555-6666-777777777777', '22222222-2222-4222-8222-222222222222', 'size', 'Kích cỡ (Size)', 'VARIANT', 'TEXT', false),
  ('a5555555-4444-5555-6666-777777777777', '22222222-2222-4222-8222-222222222222', 'capacity', 'Dung lượng / Phân loại', 'VARIANT', 'TEXT', false),
  ('b3333333-4444-5555-6666-777777777777', '00000000-0000-0000-0000-000000000001', 'color', 'Màu sắc (Color)', 'VARIANT', 'TEXT', false),
  ('b4444444-4444-5555-6666-777777777777', '00000000-0000-0000-0000-000000000001', 'size', 'Kích cỡ (Size)', 'VARIANT', 'TEXT', false),
  ('b5555555-4444-5555-6666-777777777777', '00000000-0000-0000-0000-000000000001', 'capacity', 'Dung lượng / Phân loại', 'VARIANT', 'TEXT', false)
ON CONFLICT (id) DO NOTHING;
