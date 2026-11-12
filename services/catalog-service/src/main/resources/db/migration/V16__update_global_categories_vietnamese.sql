-- V16: Update standard GLOBAL category taxonomy tree to Vietnamese names
-- Synchronized with Level 1, 2, 3 categories seeded in V14

-- 1. Level 1: Master Global Categories
UPDATE categories SET name = 'Đồng hồ cao cấp' WHERE id = '00000000-0000-0000-0000-000000000001';
UPDATE categories SET name = 'Thiết bị Âm thanh & Phòng thu' WHERE id = '00000000-0000-0000-0000-000000000002';
UPDATE categories SET name = 'Bàn phím cơ & Phụ kiện' WHERE id = '00000000-0000-0000-0000-000000000003';
UPDATE categories SET name = 'Điện tử & Công nghệ' WHERE id = '151dd1f5-ed4c-4043-9aac-95ca45084276';
UPDATE categories SET name = 'Thời trang & Đồ hiệu xa xỉ' WHERE id = '50000000-0000-0000-0000-000000000001';
UPDATE categories SET name = 'Nhà cửa & Đời sống' WHERE id = '60000000-0000-0000-0000-000000000001';
UPDATE categories SET name = 'Tai nghe từ phẳng cao cấp' WHERE id = '22222222-2222-4222-8222-222222222222';

-- 2. Level 2: Sub-Categories
-- Đồng hồ
UPDATE categories SET name = 'Đồng hồ xa xỉ' WHERE id = '10000000-0000-0000-0000-000000000001';
-- Thiết bị âm thanh
UPDATE categories SET name = 'Thiết bị âm thanh' WHERE id = '20000000-0000-0000-0000-000000000001';
-- Bàn phím cơ
UPDATE categories SET name = 'Bàn phím Custom' WHERE id = '30000000-0000-0000-0000-000000000001';
-- Điện tử
UPDATE categories SET name = 'Điện thoại thông minh' WHERE id = '07c88e52-02b6-4bcc-8fd4-97d097a699fe';
UPDATE categories SET name = 'Máy ảnh & Quang học' WHERE id = '40000000-0000-0000-0000-000000000001';
-- Thời trang
UPDATE categories SET name = 'Thời trang Nam' WHERE id = '50000000-0000-0000-0000-000000000002';
UPDATE categories SET name = 'Thời trang Nữ' WHERE id = '50000000-0000-0000-0000-000000000006';
UPDATE categories SET name = 'Giày & Sneakers' WHERE id = '50000000-0000-0000-0000-000000000009';
-- Nhà cửa
UPDATE categories SET name = 'Trang trí nội thất' WHERE id = '60000000-0000-0000-0000-000000000002';
UPDATE categories SET name = 'Dụng cụ nhà bếp & Bàn ăn' WHERE id = '60000000-0000-0000-0000-000000000005';

-- 3. Level 3: Specialized Classifications
-- Luxury Watches
UPDATE categories SET name = 'Đồng hồ bấm giờ cơ học' WHERE id = '10000000-0000-0000-0000-000000000002';
UPDATE categories SET name = 'Đồng hồ tự động (Automatic)' WHERE id = '10000000-0000-0000-0000-000000000003';
UPDATE categories SET name = 'Đồng hồ lặn chuyên nghiệp 300m+' WHERE id = '10000000-0000-0000-0000-000000000004';
-- Audio Equipment
UPDATE categories SET name = 'Tai nghe Over-ear & In-ear' WHERE id = '20000000-0000-0000-0000-000000000002';
UPDATE categories SET name = 'Loa kiểm âm phòng thu' WHERE id = '20000000-0000-0000-0000-000000000003';
UPDATE categories SET name = 'Bộ giải mã DAC & Âm ly' WHERE id = '20000000-0000-0000-0000-000000000004';
-- Custom Keyboards
UPDATE categories SET name = 'Bàn phím cơ Custom cao cấp' WHERE id = '30000000-0000-0000-0000-000000000002';
UPDATE categories SET name = 'Keycap & Switch cơ học' WHERE id = '30000000-0000-0000-0000-000000000003';
UPDATE categories SET name = 'Kit bàn phím tự ráp Hot-swap' WHERE id = '30000000-0000-0000-0000-000000000004';
-- Phone
UPDATE categories SET name = 'Android' WHERE id = '5f82b5cc-6d78-49a3-91ab-16bd63f85e0a';
UPDATE categories SET name = 'Apple iOS' WHERE id = 'b4ab4f30-4089-413d-ba99-0a2aee4ec89f';
UPDATE categories SET name = 'Samsung Galaxy' WHERE id = '5e7709d8-2624-4fcc-9fe9-88b29fa510d1';
-- Cameras & Optics
UPDATE categories SET name = 'Sony (Alpha / Mirrorless / Ống kính)' WHERE id = '40000000-0000-0000-0000-000000000002';
UPDATE categories SET name = 'Canon (EOS R / Cinema EOS)' WHERE id = '40000000-0000-0000-0000-000000000003';
UPDATE categories SET name = 'Fujifilm & Nikon' WHERE id = '40000000-0000-0000-0000-000000000004';
-- Men's Fashion
UPDATE categories SET name = 'Áo sơ mi & Áo polo' WHERE id = '50000000-0000-0000-0000-000000000003';
UPDATE categories SET name = 'Áo khoác & Áo bomber' WHERE id = '50000000-0000-0000-0000-000000000004';
UPDATE categories SET name = 'Quần âu & Quần jean' WHERE id = '50000000-0000-0000-0000-000000000005';
-- Women's Fashion
UPDATE categories SET name = 'Đầm & Váy dạ hội' WHERE id = '50000000-0000-0000-0000-000000000007';
UPDATE categories SET name = 'Túi xách & Phụ kiện cao cấp' WHERE id = '50000000-0000-0000-0000-000000000008';
-- Footwear & Sneakers
UPDATE categories SET name = 'Sneaker phiên bản giới hạn' WHERE id = '50000000-0000-0000-0000-000000000010';
-- Interior Decor
UPDATE categories SET name = 'Nến thơm & Tinh dầu' WHERE id = '60000000-0000-0000-0000-000000000003';
-- Ambient Lighting
UPDATE categories SET name = 'Đèn trang trí không gian' WHERE id = '60000000-0000-0000-0000-000000000004';
-- Kitchenware & Dining
UPDATE categories SET name = 'Bộ chén dĩa & Cốc gốm sứ' WHERE id = '60000000-0000-0000-0000-000000000006';

-- 4. Clean up duplicate empty categories
-- Remove duplicate "Thiết bị Điện tử & Công nghệ" (which has no products) in favor of "Điện tử & Công nghệ"
DELETE FROM categories WHERE parent_id = '7e5e93a1-b528-4d28-8cc8-0ae925acdf4f';
DELETE FROM categories WHERE id = '7e5e93a1-b528-4d28-8cc8-0ae925acdf4f';
DELETE FROM categories WHERE parent_id IN (SELECT id FROM categories WHERE name = 'Thiết bị Điện tử & Công nghệ' AND scope = 'GLOBAL');
DELETE FROM categories WHERE name = 'Thiết bị Điện tử & Công nghệ' AND scope = 'GLOBAL';
