-- =====================================================================
-- auction_svc :: V4__convert_enums_to_varchar
-- Chuyển đổi các cột enum của bảng auctions và bids sang VARCHAR(30)
-- để đồng bộ chuẩn toàn hệ thống Nexus (tương tự commerce-service),
-- loại bỏ lỗi PostgreSQL "operator does not exist: auction_status = character varying"
-- khi Hibernate 6 / Spring Data JPA bind tham số truy vấn kiểu VARCHAR.
-- =====================================================================

SET search_path TO auction_svc;

-- 1. Tạo hàm và Casts tương thích 2 chiều giữa enum và varchar TRƯỚC HẾT
-- để PostgreSQL có thể tự ép kiểu khi đối chiếu biểu thức cũ/mới
CREATE OR REPLACE FUNCTION auction_svc.auction_status_to_varchar(auction_svc.auction_status) RETURNS varchar AS $$
    SELECT $1::text;
$$ LANGUAGE SQL IMMUTABLE;

CREATE OR REPLACE FUNCTION auction_svc.varchar_to_auction_status(varchar) RETURNS auction_svc.auction_status AS $$
    SELECT $1::auction_svc.auction_status;
$$ LANGUAGE SQL IMMUTABLE;

CREATE OR REPLACE FUNCTION auction_svc.payment_status_to_varchar(auction_svc.payment_status) RETURNS varchar AS $$
    SELECT $1::text;
$$ LANGUAGE SQL IMMUTABLE;

CREATE OR REPLACE FUNCTION auction_svc.varchar_to_payment_status(varchar) RETURNS auction_svc.payment_status AS $$
    SELECT $1::auction_svc.payment_status;
$$ LANGUAGE SQL IMMUTABLE;

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_cast WHERE castsource = 'auction_svc.auction_status'::regtype AND casttarget = 'varchar'::regtype) THEN
        CREATE CAST (auction_svc.auction_status AS varchar) WITH FUNCTION auction_svc.auction_status_to_varchar(auction_svc.auction_status) AS IMPLICIT;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_cast WHERE castsource = 'varchar'::regtype AND casttarget = 'auction_svc.auction_status'::regtype) THEN
        CREATE CAST (varchar AS auction_svc.auction_status) WITH FUNCTION auction_svc.varchar_to_auction_status(varchar) AS IMPLICIT;
    END IF;

    IF NOT EXISTS (SELECT 1 FROM pg_cast WHERE castsource = 'auction_svc.payment_status'::regtype AND casttarget = 'varchar'::regtype) THEN
        CREATE CAST (auction_svc.payment_status AS varchar) WITH FUNCTION auction_svc.payment_status_to_varchar(auction_svc.payment_status) AS IMPLICIT;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_cast WHERE castsource = 'varchar'::regtype AND casttarget = 'auction_svc.payment_status'::regtype) THEN
        CREATE CAST (varchar AS auction_svc.payment_status) WITH FUNCTION auction_svc.varchar_to_payment_status(varchar) AS IMPLICIT;
    END IF;
EXCEPTION WHEN OTHERS THEN
    NULL;
END $$;

-- 2. Xóa các partial indexes và indexes phụ thuộc vào các cột status / payment_status
DROP INDEX IF EXISTS ux_auctions_one_open_per_sku;
DROP INDEX IF EXISTS ux_auctions_one_open_per_product;
DROP INDEX IF EXISTS ix_auctions_status_start;
DROP INDEX IF EXISTS ix_auctions_status_end;
DROP INDEX IF EXISTS ix_auctions_seller;
DROP INDEX IF EXISTS ix_auctions_payment_deadline;

-- 3. Drop default values trước khi alter type
ALTER TABLE auctions ALTER COLUMN status DROP DEFAULT;
ALTER TABLE auctions ALTER COLUMN visibility DROP DEFAULT;
ALTER TABLE bids ALTER COLUMN status DROP DEFAULT;

-- 4. Chuyển đổi kiểu dữ liệu cột sang VARCHAR(30)
ALTER TABLE auctions ALTER COLUMN status TYPE VARCHAR(30) USING status::text;
ALTER TABLE auctions ALTER COLUMN visibility TYPE VARCHAR(30) USING visibility::text;
ALTER TABLE auctions ALTER COLUMN payment_status TYPE VARCHAR(30) USING payment_status::text;

ALTER TABLE bids ALTER COLUMN status TYPE VARCHAR(30) USING status::text;

-- 5. Khôi phục default values
ALTER TABLE auctions ALTER COLUMN status SET DEFAULT 'SCHEDULED';
ALTER TABLE auctions ALTER COLUMN visibility SET DEFAULT 'PUBLIC';
ALTER TABLE bids ALTER COLUMN status SET DEFAULT 'ACCEPTED';

-- 6. Tái tạo các Index với kiểu dữ liệu mới
CREATE UNIQUE INDEX IF NOT EXISTS ux_auctions_one_open_per_sku
  ON auctions (sku_id)
  WHERE status IN ('SCHEDULED', 'ACTIVE');

CREATE UNIQUE INDEX IF NOT EXISTS ux_auctions_one_open_per_product
  ON auctions (product_id)
  WHERE status IN ('SCHEDULED', 'ACTIVE');

CREATE INDEX IF NOT EXISTS ix_auctions_status_start
  ON auctions (status, start_time)
  WHERE status = 'SCHEDULED';

CREATE INDEX IF NOT EXISTS ix_auctions_status_end
  ON auctions (status, end_time);

CREATE INDEX IF NOT EXISTS ix_auctions_seller
  ON auctions (seller_id, status);

CREATE INDEX IF NOT EXISTS ix_auctions_payment_deadline
  ON auctions (payment_deadline_at)
  WHERE payment_status = 'PENDING';

