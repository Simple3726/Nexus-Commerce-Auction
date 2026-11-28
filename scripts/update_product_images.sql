-- =====================================================================
-- Nexus E-Commerce Auction
-- Script cập nhật ảnh thực tế chất lượng cao cho toàn bộ 70 sản phẩm
-- Bảng áp dụng: catalog_svc.product_images
-- =====================================================================

SET search_path TO catalog_svc;

-- Nhóm 1: Bàn phím cơ & Phụ kiện Store (30000001-...)
UPDATE product_images 
SET image_url = 'https://images.unsplash.com/photo-1595225476474-87563907a212?auto=format&fit=crop&w=1000&q=80'
WHERE product_id = '30000001-0000-4000-8000-000000000001'; -- Keychron Q1 Pro

UPDATE product_images 
SET image_url = 'https://images.unsplash.com/photo-1618384887929-16ec33fab9ef?auto=format&fit=crop&w=1000&q=80'
WHERE product_id = '30000001-0000-4000-8000-000000000002'; -- Mode Sonnet 75%

UPDATE product_images 
SET image_url = 'https://images.unsplash.com/photo-1615663245857-ac93bb7c39e7?auto=format&fit=crop&w=1000&q=80'
WHERE product_id = '30000001-0000-4000-8000-000000000003'; -- Chuột Logitech Superlight 2

UPDATE product_images 
SET image_url = 'https://images.unsplash.com/photo-1587829741301-dc798b83add3?auto=format&fit=crop&w=1000&q=80'
WHERE product_id = '30000001-0000-4000-8000-000000000004'; -- Keycap GMK Laser

UPDATE product_images 
SET image_url = 'https://images.unsplash.com/photo-1589578228447-e1a4e481c6c8?auto=format&fit=crop&w=1000&q=80'
WHERE product_id = '30000001-0000-4000-8000-000000000005'; -- NuPhy Air75 V2

UPDATE product_images 
SET image_url = 'https://images.unsplash.com/photo-1595044426077-d36d9236d54a?auto=format&fit=crop&w=1000&q=80'
WHERE product_id = '30000001-0000-4000-8000-000000000006'; -- MonsGeek M1 V2

UPDATE product_images 
SET image_url = 'https://images.unsplash.com/photo-1527864550417-7fd91fc51a46?auto=format&fit=crop&w=1000&q=80'
WHERE product_id = '30000001-0000-4000-8000-000000000007'; -- Chuột Razer DeathAdder V3

UPDATE product_images 
SET image_url = 'https://images.unsplash.com/photo-1626958390898-162d3577f293?auto=format&fit=crop&w=1000&q=80'
WHERE product_id = '30000001-0000-4000-8000-000000000008'; -- Switch Gateron Oil King

UPDATE product_images 
SET image_url = 'https://images.unsplash.com/photo-1511467687858-23d96c32e4ae?auto=format&fit=crop&w=1000&q=80'
WHERE product_id = '30000001-0000-4000-8000-000000000009'; -- Frog TKL Geonworks

UPDATE product_images 
SET image_url = 'https://images.unsplash.com/photo-1616588589596-3b6033d5964f?auto=format&fit=crop&w=1000&q=80'
WHERE product_id = '30000001-0000-4000-8000-000000000010'; -- Lót chuột Artisan Hayate Otsu


-- Nhóm 2: Thiết bị Điện tử & Công nghệ (40000001-...)
UPDATE product_images 
SET image_url = 'https://images.unsplash.com/photo-1695048133142-1a20484d2569?auto=format&fit=crop&w=1000&q=80'
WHERE product_id = '40000001-0000-4000-8000-000000000001'; -- iPhone 16 Pro Max

UPDATE product_images 
SET image_url = 'https://images.unsplash.com/photo-1610945265064-0e34e5519bbf?auto=format&fit=crop&w=1000&q=80'
WHERE product_id = '40000001-0000-4000-8000-000000000002'; -- Samsung Galaxy S24 Ultra

UPDATE product_images 
SET image_url = 'https://images.unsplash.com/photo-1517336714731-489689fd1ca8?auto=format&fit=crop&w=1000&q=80'
WHERE product_id = '40000001-0000-4000-8000-000000000003'; -- MacBook Pro 14 M3

UPDATE product_images 
SET image_url = 'https://images.unsplash.com/photo-1516035069371-29a1b244cc32?auto=format&fit=crop&w=1000&q=80'
WHERE product_id = '40000001-0000-4000-8000-000000000004'; -- Máy ảnh Sony Alpha A7 IV

UPDATE product_images 
SET image_url = 'https://images.unsplash.com/photo-1544244015-0df4b3ffc6b0?auto=format&fit=crop&w=1000&q=80'
WHERE product_id = '40000001-0000-4000-8000-000000000005'; -- iPad Pro 11 M4

UPDATE product_images 
SET image_url = 'https://images.unsplash.com/photo-1606144042614-b2417e99c4e3?auto=format&fit=crop&w=1000&q=80'
WHERE product_id = '40000001-0000-4000-8000-000000000006'; -- Sony PlayStation Portal

UPDATE product_images 
SET image_url = 'https://images.unsplash.com/photo-1502920917128-1aa500764cbd?auto=format&fit=crop&w=1000&q=80'
WHERE product_id = '40000001-0000-4000-8000-000000000007'; -- Máy ảnh Fujifilm X100VI

UPDATE product_images 
SET image_url = 'https://images.unsplash.com/photo-1508614589041-895b88991e3e?auto=format&fit=crop&w=1000&q=80'
WHERE product_id = '40000001-0000-4000-8000-000000000008'; -- Flycam DJI Mini 4 Pro

UPDATE product_images 
SET image_url = 'https://images.unsplash.com/photo-1508685096489-7aacd43bd3b1?auto=format&fit=crop&w=1000&q=80'
WHERE product_id = '40000001-0000-4000-8000-000000000009'; -- Apple Watch Ultra 2

UPDATE product_images 
SET image_url = 'https://images.unsplash.com/photo-1527443224154-c4a3942d3acf?auto=format&fit=crop&w=1000&q=80'
WHERE product_id = '40000001-0000-4000-8000-000000000010'; -- Màn hình Dell UltraSharp 27


-- Nhóm 3: Âm thanh & Thiết bị Studio (50000001-...)
UPDATE product_images 
SET image_url = 'https://images.unsplash.com/photo-1546435770-a3e426bf472b?auto=format&fit=crop&w=1000&q=80'
WHERE product_id = '50000001-0000-4000-8000-000000000001'; -- Sennheiser HD 600

UPDATE product_images 
SET image_url = 'https://images.unsplash.com/photo-1590602847861-f357a9332bbc?auto=format&fit=crop&w=1000&q=80'
WHERE product_id = '50000001-0000-4000-8000-000000000002'; -- Mic Shure SM7B

UPDATE product_images 
SET image_url = 'https://images.unsplash.com/photo-1598488035139-bdbb2231ce04?auto=format&fit=crop&w=1000&q=80'
WHERE product_id = '50000001-0000-4000-8000-000000000003'; -- Apollo Twin X

UPDATE product_images 
SET image_url = 'https://images.unsplash.com/photo-1545454675-3531b543be5d?auto=format&fit=crop&w=1000&q=80'
WHERE product_id = '50000001-0000-4000-8000-000000000004'; -- Loa Genelec 8030C

UPDATE product_images 
SET image_url = 'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?auto=format&fit=crop&w=1000&q=80'
WHERE product_id = '50000001-0000-4000-8000-000000000005'; -- Sony WH-1000XM5

UPDATE product_images 
SET image_url = 'https://images.unsplash.com/photo-1558089687-f282ffcbc126?auto=format&fit=crop&w=1000&q=80'
WHERE product_id = '50000001-0000-4000-8000-000000000006'; -- Chord Mojo 2 DAC

UPDATE product_images 
SET image_url = 'https://images.unsplash.com/photo-1516280440614-37939bbacd81?auto=format&fit=crop&w=1000&q=80'
WHERE product_id = '50000001-0000-4000-8000-000000000007'; -- Rodecaster Pro II

UPDATE product_images 
SET image_url = 'https://images.unsplash.com/photo-1590658268037-6bf12165a8df?auto=format&fit=crop&w=1000&q=80'
WHERE product_id = '50000001-0000-4000-8000-000000000008'; -- Shure SE846 Gen 2

UPDATE product_images 
SET image_url = 'https://images.unsplash.com/photo-1524368535928-5b5e00ddc76b?auto=format&fit=crop&w=1000&q=80'
WHERE product_id = '50000001-0000-4000-8000-000000000009'; -- Loa Yamaha HS8 White

UPDATE product_images 
SET image_url = 'https://images.unsplash.com/photo-1520523839898-50712825e617?auto=format&fit=crop&w=1000&q=80'
WHERE product_id = '50000001-0000-4000-8000-000000000010'; -- Sennheiser MD 421-II


-- Nhóm 4: Đồng hồ & Phụ kiện cao cấp (60000001-...)
UPDATE product_images 
SET image_url = 'https://images.unsplash.com/photo-1524805444758-089113d48a6d?auto=format&fit=crop&w=1000&q=80'
WHERE product_id = '60000001-0000-4000-8000-000000000001'; -- Tissot PRX 80 Blue

UPDATE product_images 
SET image_url = 'https://images.unsplash.com/photo-1522335789203-aabd1fc54bc9?auto=format&fit=crop&w=1000&q=80'
WHERE product_id = '60000001-0000-4000-8000-000000000002'; -- Seiko Speedtimer Chronograph

UPDATE product_images 
SET image_url = 'https://images.unsplash.com/photo-1547996160-71dfabb1d4e6?auto=format&fit=crop&w=1000&q=80'
WHERE product_id = '60000001-0000-4000-8000-000000000003'; -- Hamilton Khaki Field

UPDATE product_images 
SET image_url = 'https://images.unsplash.com/photo-1523170335258-f5ed11844a49?auto=format&fit=crop&w=1000&q=80'
WHERE product_id = '60000001-0000-4000-8000-000000000004'; -- Longines HydroConquest

UPDATE product_images 
SET image_url = 'https://images.unsplash.com/photo-1548036328-c9fa89d128fa?auto=format&fit=crop&w=1000&q=80'
WHERE product_id = '60000001-0000-4000-8000-000000000005'; -- Omega Seamaster Diver 300M

UPDATE product_images 
SET image_url = 'https://images.unsplash.com/photo-1542496658-e33a6d0d50f6?auto=format&fit=crop&w=1000&q=80'
WHERE product_id = '60000001-0000-4000-8000-000000000006'; -- Laco Aachen 39 Pilot

UPDATE product_images 
SET image_url = 'https://images.unsplash.com/photo-1533139502658-0198f920d8e8?auto=format&fit=crop&w=1000&q=80'
WHERE product_id = '60000001-0000-4000-8000-000000000007'; -- Orient Star Skeleton

UPDATE product_images 
SET image_url = 'https://images.unsplash.com/photo-1509042239860-f550ce710b93?auto=format&fit=crop&w=1000&q=80'
WHERE product_id = '60000001-0000-4000-8000-000000000008'; -- Frederique Constant Classics

UPDATE product_images 
SET image_url = 'https://images.unsplash.com/photo-1584917865442-de89df76afd3?auto=format&fit=crop&w=1000&q=80'
WHERE product_id = '60000001-0000-4000-8000-000000000009'; -- Seiko Turtle Diver 200m

UPDATE product_images 
SET image_url = 'https://images.unsplash.com/photo-1539185441755-769473a23570?auto=format&fit=crop&w=1000&q=80'
WHERE product_id = '60000001-0000-4000-8000-000000000010'; -- Christopher Ward C60 Trident


-- Nhóm 5: Thời trang & Đồ xa xỉ (70000001-...)
UPDATE product_images 
SET image_url = 'https://images.unsplash.com/photo-1584917865442-de89df76afd3?auto=format&fit=crop&w=1000&q=80'
WHERE product_id = '70000001-0000-4000-8000-000000000001'; -- Túi Louis Vuitton Neverfull

UPDATE product_images 
SET image_url = 'https://images.unsplash.com/photo-1553062407-98eeb64c6a62?auto=format&fit=crop&w=1000&q=80'
WHERE product_id = '70000001-0000-4000-8000-000000000002'; -- Thắt lưng Gucci Marmont

UPDATE product_images 
SET image_url = 'https://images.unsplash.com/photo-1552346154-21d32810aba3?auto=format&fit=crop&w=1000&q=80'
WHERE product_id = '70000001-0000-4000-8000-000000000003'; -- Sneaker Dior B23

UPDATE product_images 
SET image_url = 'https://images.unsplash.com/photo-1507679799987-c73779587ccf?auto=format&fit=crop&w=1000&q=80'
WHERE product_id = '70000001-0000-4000-8000-000000000004'; -- Blazer Thom Browne

UPDATE product_images 
SET image_url = 'https://images.unsplash.com/photo-1627123424574-724758594e93?auto=format&fit=crop&w=1000&q=80'
WHERE product_id = '70000001-0000-4000-8000-000000000005'; -- Ví Montblanc Meisterstuck

UPDATE product_images 
SET image_url = 'https://images.unsplash.com/photo-1511499767150-a48a237f0083?auto=format&fit=crop&w=1000&q=80'
WHERE product_id = '70000001-0000-4000-8000-000000000006'; -- Kính Gentle Monster

UPDATE product_images 
SET image_url = 'https://images.unsplash.com/photo-1601924994987-69e26d50dc26?auto=format&fit=crop&w=1000&q=80'
WHERE product_id = '70000001-0000-4000-8000-000000000007'; -- Khăn lụa Hermes

UPDATE product_images 
SET image_url = 'https://images.unsplash.com/photo-1595950653106-6c9ebd614d3a?auto=format&fit=crop&w=1000&q=80'
WHERE product_id = '70000001-0000-4000-8000-000000000008'; -- Sneaker Alexander McQueen

UPDATE product_images 
SET image_url = 'https://images.unsplash.com/photo-1581655353564-df123a1eb820?auto=format&fit=crop&w=1000&q=80'
WHERE product_id = '70000001-0000-4000-8000-000000000009'; -- Áo Polo Burberry

UPDATE product_images 
SET image_url = 'https://images.unsplash.com/photo-1548036328-c9fa89d128fa?auto=format&fit=crop&w=1000&q=80'
WHERE product_id = '70000001-0000-4000-8000-000000000010'; -- Túi Goyard Cap-Vert


-- Nhóm 6: Đời sống & Nội thất cao cấp (80000001-...)
-- NOTE: 80000001-...-0001 (Ghế Herman Miller Aeron) & 80000001-...-0006 (Nồi cơm Cuckoo)
-- previously pointed to dead Unsplash URLs (404 / ERR_BLOCKED_BY_ORB).
-- They are now backed by bundled local studio images in scripts/assets/ and uploaded to
-- MinIO bucket nexus-product-images via scripts/fix-broken-product-images-via-api.mjs
-- or scripts/migrate-images-to-s3.mjs.

UPDATE product_images 
SET image_url = 'https://images.unsplash.com/photo-1558317374-067fb5f30001?auto=format&fit=crop&w=1000&q=80'
WHERE product_id = '80000001-0000-4000-8000-000000000002'; -- Máy hút bụi Dyson V15

UPDATE product_images 
SET image_url = 'https://images.unsplash.com/photo-1603006905003-be475563bc59?auto=format&fit=crop&w=1000&q=80'
WHERE product_id = '80000001-0000-4000-8000-000000000003'; -- Nến thơm Diptyque Baies

UPDATE product_images 
SET image_url = 'https://images.unsplash.com/photo-1585771724684-38269d6639fd?auto=format&fit=crop&w=1000&q=80'
WHERE product_id = '80000001-0000-4000-8000-000000000004'; -- Quạt lọc không khí Dyson

UPDATE product_images 
SET image_url = 'https://images.unsplash.com/photo-1517668808822-9ebb02f2a0e6?auto=format&fit=crop&w=1000&q=80'
WHERE product_id = '80000001-0000-4000-8000-000000000005'; -- Máy pha cà phê DeLonghi

-- 80000001-0000-4000-8000-000000000006 (Nồi cơm Cuckoo) handled via scripts/assets/cuckoo-twin-pressure-1-8l.jpg -> MinIO

UPDATE product_images 
SET image_url = 'https://images.unsplash.com/photo-1507473885765-e6ed057f782c?auto=format&fit=crop&w=1000&q=80'
WHERE product_id = '80000001-0000-4000-8000-000000000007'; -- Đèn Dyson Solarcycle

UPDATE product_images 
SET image_url = 'https://images.unsplash.com/photo-1576092768241-dec231879fc3?auto=format&fit=crop&w=1000&q=80'
WHERE product_id = '80000001-0000-4000-8000-000000000008'; -- Ấm chén Minh Long

UPDATE product_images 
SET image_url = 'https://images.unsplash.com/photo-1522337360788-8b13dee7a37e?auto=format&fit=crop&w=1000&q=80'
WHERE product_id = '80000001-0000-4000-8000-000000000009'; -- Máy sấy tóc Dyson Supersonic

UPDATE product_images 
SET image_url = 'https://images.unsplash.com/photo-1545454675-3531b543be5d?auto=format&fit=crop&w=1000&q=80'
WHERE product_id = '80000001-0000-4000-8000-000000000010'; -- Loa Marshall Stanmore


-- Nhóm 7: Tai nghe từ phẳng cao cấp (90000001-...)
UPDATE product_images 
SET image_url = 'https://images.unsplash.com/photo-1546435770-a3e426bf472b?auto=format&fit=crop&w=1000&q=80'
WHERE product_id = '90000001-0000-4000-8000-000000000001'; -- Audeze LCD-X

UPDATE product_images 
SET image_url = 'https://images.unsplash.com/photo-1583394838336-acd977736f90?auto=format&fit=crop&w=1000&q=80'
WHERE product_id = '90000001-0000-4000-8000-000000000002'; -- HiFiMAN Arya Organic

UPDATE product_images 
SET image_url = 'https://images.unsplash.com/photo-1484704849700-f032a568e944?auto=format&fit=crop&w=1000&q=80'
WHERE product_id = '90000001-0000-4000-8000-000000000003'; -- Meze Empyrean II

UPDATE product_images 
SET image_url = 'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?auto=format&fit=crop&w=1000&q=80'
WHERE product_id = '90000001-0000-4000-8000-000000000004'; -- HiFiMAN Edition XS

UPDATE product_images 
SET image_url = 'https://images.unsplash.com/photo-1599669454699-248893623440?auto=format&fit=crop&w=1000&q=80'
WHERE product_id = '90000001-0000-4000-8000-000000000005'; -- Audeze Maxwell

UPDATE product_images 
SET image_url = 'https://images.unsplash.com/photo-1524678606370-a47ad25cb82a?auto=format&fit=crop&w=1000&q=80'
WHERE product_id = '90000001-0000-4000-8000-000000000006'; -- HiFiMAN Sundara

UPDATE product_images 
SET image_url = 'https://images.unsplash.com/photo-1572536147248-ac59a8abfa4b?auto=format&fit=crop&w=1000&q=80'
WHERE product_id = '90000001-0000-4000-8000-000000000007'; -- Dan Clark Aeon 2

UPDATE product_images 
SET image_url = 'https://images.unsplash.com/photo-1545127398-14699f92334b?auto=format&fit=crop&w=1000&q=80'
WHERE product_id = '90000001-0000-4000-8000-000000000008'; -- Audeze LCD-2

UPDATE product_images 
SET image_url = 'https://images.unsplash.com/photo-1527799820374-dcf8d9d4a388?auto=format&fit=crop&w=1000&q=80'
WHERE product_id = '90000001-0000-4000-8000-000000000009'; -- HiFiMAN Ananda Nano

UPDATE product_images 
SET image_url = 'https://images.unsplash.com/photo-1590658268037-6bf12165a8df?auto=format&fit=crop&w=1000&q=80'
WHERE product_id = '90000001-0000-4000-8000-000000000010'; -- Meze 109 Pro Walnut

