-- =====================================================================
-- auction_svc :: V2__align_use_case_schema
-- Chuẩn hóa Schema theo SRS 3.5 / 3.6 & Use Case Specification (UC-AUC-01..08)
-- Tách riêng khỏi V3 để tránh lỗi "unsafe use of new value" của PostgreSQL
-- khi sử dụng giá trị enum mới thêm trong cùng một transaction.
-- =====================================================================

SET search_path TO auction_svc;

-- 1. Bổ sung các trạng thái còn thiếu vào enum auction_status và bid_status
ALTER TYPE auction_status ADD VALUE IF NOT EXISTS 'COMPLETED';
ALTER TYPE auction_status ADD VALUE IF NOT EXISTS 'UNPAID';

ALTER TYPE bid_status ADD VALUE IF NOT EXISTS 'WINNING';

-- 2. Bổ sung cột reservation_id (khóa tồn kho bên Fulfillment) vào bảng auctions
ALTER TABLE auctions
  ADD COLUMN IF NOT EXISTS reservation_id VARCHAR(100);

-- 3. Bổ sung cột masked_bidder_name (BR-08: che danh tính kèm hậu tố chống trùng) vào bảng bids
ALTER TABLE bids
  ADD COLUMN IF NOT EXISTS masked_bidder_name VARCHAR(100);

-- 4. BR-01 (SRS 3.5.1.1): Độc quyền SKU đang mở
-- Mỗi SKU chỉ có tối đa 01 phiên ở trạng thái SCHEDULED hoặc ACTIVE tại một thời điểm
CREATE UNIQUE INDEX IF NOT EXISTS ux_auctions_one_open_per_sku
  ON auctions (sku_id)
  WHERE status IN ('SCHEDULED', 'ACTIVE');
