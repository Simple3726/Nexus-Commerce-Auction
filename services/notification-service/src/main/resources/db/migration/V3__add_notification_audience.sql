SET search_path TO notification_svc;

-- =====================================================================
-- notification_svc :: V3__add_notification_audience
-- Thêm cột audience để phân định rõ phạm vi thông báo (BUYER, SELLER, ADMIN, SYSTEM)
-- Loại bỏ việc frontend phải suy đoán vai trò từ notification type
-- =====================================================================

ALTER TABLE notification 
ADD COLUMN IF NOT EXISTS audience VARCHAR(20) NOT NULL DEFAULT 'BUYER';

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'ck_notification_audience'
    ) THEN
        ALTER TABLE notification 
        ADD CONSTRAINT ck_notification_audience CHECK (audience IN ('BUYER', 'SELLER', 'ADMIN', 'SYSTEM'));
    END IF;
END $$;

-- Backfill dữ liệu thông báo cũ theo type
UPDATE notification 
SET audience = 'SELLER' 
WHERE type IN (
    'AUCTION_ENDED',
    'CATEGORY_MAPPING_REVIEWED',
    'STORE_APPROVED',
    'STORE_REJECTED',
    'PRODUCT_CREATED',
    'PRODUCT_UPDATED',
    'PRODUCT_DELETED',
    'VOUCHER_CREATED',
    'VOUCHER_UPDATED',
    'VOUCHER_DELETED'
);

UPDATE notification
SET audience = 'ADMIN'
WHERE type IN (
    'STORE_REGISTRATION_SUBMITTED',
    'CATEGORY_MAPPING_REQUESTED'
);

UPDATE notification
SET audience = 'SYSTEM'
WHERE type IN (
    'WELCOME',
    'REGISTRATION_OTP',
    'PASSWORD_RESET',
    'PASSWORD_CHANGED',
    'SYSTEM_ANNOUNCEMENT'
);

CREATE INDEX IF NOT EXISTS ix_notification_user_audience ON notification (user_id, audience, created_at DESC);
