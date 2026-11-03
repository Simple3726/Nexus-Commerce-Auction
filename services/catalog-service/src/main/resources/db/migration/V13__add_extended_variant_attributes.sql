-- =====================================================================
-- catalog-service :: V13__add_extended_variant_attributes.sql
-- Seed extended variant attributes for RAM, Material, Edition, and Custom
-- =====================================================================

-- Ensure referenced categories exist before inserting category attributes
INSERT INTO categories (id, name, level, status, scope)
VALUES
  ('22222222-2222-4222-8222-222222222222', 'Planar Magnetic Headphones', 1, 'ACTIVE', 'GLOBAL'),
  ('00000000-0000-0000-0000-000000000001', 'Haute Horology & Timepieces', 1, 'ACTIVE', 'GLOBAL')
ON CONFLICT (id) DO NOTHING;

INSERT INTO category_attributes (id, category_id, code, name, scope, data_type, is_required)
VALUES
  ('a6666666-4444-5555-6666-777777777777', '22222222-2222-4222-8222-222222222222', 'ram', 'RAM', 'VARIANT', 'TEXT', false),
  ('a7777777-4444-5555-6666-777777777777', '22222222-2222-4222-8222-222222222222', 'material', 'Material', 'VARIANT', 'TEXT', false),
  ('a8888888-4444-5555-6666-777777777777', '22222222-2222-4222-8222-222222222222', 'edition', 'Edition', 'VARIANT', 'TEXT', false),
  ('a9999999-4444-5555-6666-777777777777', '22222222-2222-4222-8222-222222222222', 'custom', 'Custom Attribute', 'VARIANT', 'TEXT', false),
  ('b6666666-4444-5555-6666-777777777777', '00000000-0000-0000-0000-000000000001', 'ram', 'RAM', 'VARIANT', 'TEXT', false),
  ('b7777777-4444-5555-6666-777777777777', '00000000-0000-0000-0000-000000000001', 'material', 'Material', 'VARIANT', 'TEXT', false),
  ('b8888888-4444-5555-6666-777777777777', '00000000-0000-0000-0000-000000000001', 'edition', 'Edition', 'VARIANT', 'TEXT', false),
  ('b9999999-4444-5555-6666-777777777777', '00000000-0000-0000-0000-000000000001', 'custom', 'Custom Attribute', 'VARIANT', 'TEXT', false)
ON CONFLICT (id) DO NOTHING;
