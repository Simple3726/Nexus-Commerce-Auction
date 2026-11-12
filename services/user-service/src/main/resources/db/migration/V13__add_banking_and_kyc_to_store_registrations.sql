SET search_path TO user_svc;

-- =====================================================================
-- user_svc :: V13__add_banking_and_kyc_to_store_registrations.sql
-- Add banking and KYC document fields to store_registrations table
-- =====================================================================

ALTER TABLE store_registrations
    ADD COLUMN IF NOT EXISTS bank_name VARCHAR(100),
    ADD COLUMN IF NOT EXISTS bank_account_number VARCHAR(50),
    ADD COLUMN IF NOT EXISTS bank_account_holder VARCHAR(150),
    ADD COLUMN IF NOT EXISTS cccd_front_url TEXT,
    ADD COLUMN IF NOT EXISTS cccd_back_url TEXT,
    ADD COLUMN IF NOT EXISTS tax_document_url TEXT;

COMMENT ON COLUMN store_registrations.bank_name IS 'Tên ngân hàng thụ hưởng của gian hàng';
COMMENT ON COLUMN store_registrations.bank_account_number IS 'Số tài khoản ngân hàng';
COMMENT ON COLUMN store_registrations.bank_account_holder IS 'Tên chủ tài khoản thụ hưởng';
COMMENT ON COLUMN store_registrations.cccd_front_url IS 'Ảnh mặt trước CCCD/CMND xác thực danh tính';
COMMENT ON COLUMN store_registrations.cccd_back_url IS 'Ảnh mặt sau CCCD/CMND xác thực danh tính';
COMMENT ON COLUMN store_registrations.tax_document_url IS 'Giấy phép kinh doanh hoặc mã số thuế';
