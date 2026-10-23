SET search_path TO notification_svc;

-- =====================================================================
-- notification_svc :: V2__add_templates_and_user_contact
-- Thêm bảng notification_template và user_contact (SRS 5.6, ADR-0001)
-- =====================================================================

CREATE TABLE IF NOT EXISTS notification_template (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    type        VARCHAR(50) NOT NULL,
    channel     VARCHAR(10) NOT NULL,
    locale      VARCHAR(10) NOT NULL DEFAULT 'vi',
    subject     VARCHAR(255),
    body_format TEXT NOT NULL,
    version     INT NOT NULL DEFAULT 1,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT uq_template UNIQUE (type, channel, locale, version),
    CONSTRAINT ck_template_channel CHECK (channel IN ('EMAIL', 'PUSH', 'IN_APP'))
);

CREATE TABLE IF NOT EXISTS user_contact (
    user_id      UUID PRIMARY KEY,
    email        VARCHAR(255) NOT NULL,
    full_name    VARCHAR(150),
    locale       VARCHAR(10) NOT NULL DEFAULT 'vi',
    email_status VARCHAR(20) NOT NULL DEFAULT 'VALID',
    updated_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT ck_email_status CHECK (email_status IN ('VALID', 'BOUNCED', 'COMPLAINED'))
);

CREATE INDEX IF NOT EXISTS ix_user_contact_email ON user_contact (email);

-- Seed default notification templates
INSERT INTO notification_template (type, channel, locale, subject, body_format, version)
VALUES
  ('OUTBID', 'IN_APP', 'vi', 'Bạn đã bị trả giá cao hơn!', 'Giá thầu của bạn cho phiên đấu giá {auctionTitle} đã bị vượt qua bởi mức giá {newAmount} VND.', 1),
  ('OUTBID', 'EMAIL', 'vi', '[Nexus] Bạn đã bị trả giá cao hơn cho {auctionTitle}', '<p>Xin chào <b>{fullName}</b>,</p><p>Giá thầu của bạn tại phiên đấu giá <b>{auctionTitle}</b> đã bị vượt qua. Mức giá cao nhất hiện tại là <b>{newAmount} VND</b>.</p><p><a href="{auctionLink}">Bấm vào đây để đặt giá lại ngay</a>.</p>', 1),
  ('AUCTION_WON', 'IN_APP', 'vi', 'Chúc mừng! Bạn đã thắng phiên đấu giá!', 'Bạn đã thắng phiên đấu giá {auctionTitle} với mức giá {winningAmount} VND. Vui lòng thanh toán đơn hàng.', 1),
  ('AUCTION_WON', 'EMAIL', 'vi', '[Nexus] Chúc mừng bạn đã thắng phiên đấu giá {auctionTitle}', '<p>Xin chào <b>{fullName}</b>,</p><p>Chúc mừng bạn đã là người chiến thắng phiên đấu giá <b>{auctionTitle}</b> với giá thầu <b>{winningAmount} VND</b>.</p><p>Vui lòng tiến hành thanh toán đơn hàng trước thời hạn quy định.</p>', 1),
  ('WELCOME', 'EMAIL', 'vi', 'Chào mừng bạn đến với sàn đấu giá Nexus!', '<p>Xin chào <b>{fullName}</b>,</p><p>Tài khoản của bạn đã được đăng ký thành công trên nền tảng Nexus E-Commerce & Auction. Chúc bạn có những trải nghiệm tuyệt vời!</p>', 1),
  ('PASSWORD_RESET', 'EMAIL', 'vi', '[Nexus] Yêu cầu đặt lại mật khẩu', '<p>Xin chào <b>{fullName}</b>,</p><p>Chúng tôi nhận được yêu cầu đặt lại mật khẩu cho tài khoản Nexus của bạn. Mã OTP xác thực của bạn là: <b>{otpCode}</b> (có hiệu lực trong vòng 10 phút).</p><p>Nếu bạn không thực hiện yêu cầu này, vui lòng bỏ qua email.</p>', 1),
  ('ORDER_PAID', 'IN_APP', 'vi', 'Thanh toán thành công', 'Đơn hàng #{orderId} của bạn đã được thanh toán thành công. Đơn vị bán sẽ sớm tiến hành chuẩn bị đơn hàng.', 1),
  ('ORDER_PAID', 'EMAIL', 'vi', '[Nexus] Xác nhận thanh toán thành công đơn hàng #{orderId}', '<p>Xin chào <b>{fullName}</b>,</p><p>Đơn hàng <b>#{orderId}</b> đã được thanh toán thành công với số tiền <b>{totalAmount} VND</b>.</p><p>Chúng tôi sẽ cập nhật trạng thái khi kiện hàng được gửi đi.</p>', 1)
ON CONFLICT (type, channel, locale, version) DO NOTHING;
