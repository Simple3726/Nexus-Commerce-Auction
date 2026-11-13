-- =====================================================================
-- auction_svc :: V6__add_auction_certificate_and_inquiries
-- 1. Mở rộng bảng auctions với 6 trường chứng chỉ kiểm định (Inspection Certificate)
-- 2. Tạo bảng auction_inquiries phục vụ Hỏi đáp phòng đấu giá
-- 3. Tạo các ràng buộc kiểm tra tính hợp lệ và chỉ mục truy vấn tối ưu
-- =====================================================================

SET search_path TO auction_svc;

-- 1. Bổ sung các cột Chứng chỉ kiểm định vào bảng auctions
ALTER TABLE auctions
  ADD COLUMN certificate_code            VARCHAR(100),
  ADD COLUMN certificate_inspector       VARCHAR(255),
  ADD COLUMN certificate_inspection_date DATE,
  ADD COLUMN certificate_status_badge    VARCHAR(100),
  ADD COLUMN certificate_summary         TEXT,
  ADD COLUMN certificate_findings        JSONB;

ALTER TABLE auctions
  ADD CONSTRAINT ck_auctions_certificate_findings_array
  CHECK (certificate_findings IS NULL OR jsonb_typeof(certificate_findings) = 'array');

-- 2. Tạo bảng auction_inquiries
CREATE TABLE auction_inquiries (
  id           UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
  auction_id   UUID         NOT NULL REFERENCES auctions(id) ON DELETE RESTRICT,
  sender_id    UUID         NOT NULL,
  question     TEXT         NOT NULL,
  answer       TEXT,
  answered_by  UUID,
  answered_at  TIMESTAMPTZ,
  status       VARCHAR(30)  NOT NULL DEFAULT 'PENDING',
  created_at   TIMESTAMPTZ  NOT NULL DEFAULT now(),
  updated_at   TIMESTAMPTZ  NOT NULL DEFAULT now(),
  CONSTRAINT ck_auction_inquiries_status
    CHECK (status IN ('PENDING', 'ANSWERED')),
  CONSTRAINT ck_auction_inquiries_question_not_blank
    CHECK (question ~ '[^[:space:]]'),
  CONSTRAINT ck_auction_inquiries_question_max_length
    CHECK (length(question) <= 1000),
  CONSTRAINT ck_auction_inquiries_answer_not_blank
    CHECK (answer IS NULL OR answer ~ '[^[:space:]]'),
  CONSTRAINT ck_auction_inquiries_answer_max_length
    CHECK (answer IS NULL OR length(answer) <= 2000),
  CONSTRAINT ck_auction_inquiries_state_consistency
    CHECK (
      (status = 'PENDING' AND answer IS NULL AND answered_by IS NULL AND answered_at IS NULL)
      OR
      (status = 'ANSWERED' AND answer IS NOT NULL AND answered_by IS NOT NULL AND answered_at IS NOT NULL)
    )
);

-- 3. Tạo chỉ mục phục vụ truy vấn danh sách hỏi đáp
CREATE INDEX ix_auction_inquiries_auction_created
  ON auction_inquiries (auction_id, created_at DESC, id DESC);

CREATE INDEX ix_auction_inquiries_sender
  ON auction_inquiries (sender_id, created_at DESC);

CREATE INDEX ix_auction_inquiries_status
  ON auction_inquiries (auction_id, status);
