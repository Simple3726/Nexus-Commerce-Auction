-- =====================================================================
-- notification_svc :: V6__redact_plaintext_otp_records
-- Security P0 remediation: scrub legacy plaintext 6-digit OTP codes from
-- notification, inbox_event, and event_log tables, and disable retries on
-- pending OTP email channels.
-- =====================================================================
SET search_path TO notification_svc;

-- 1. Scrub plaintext OTP content in existing In-App notification rows
UPDATE notification
SET content = 'A verification code to complete your account registration has been sent to your email. Please check your inbox (valid for 10 minutes).'
WHERE type = 'REGISTRATION_OTP';

UPDATE notification
SET content = 'A password reset verification code has been sent to your registered email (valid for 10 minutes). If you did not request this, please ignore or contact support.'
WHERE type = 'PASSWORD_RESET';

UPDATE notification
SET content = 'Yêu cầu xác thực rút tiền đã được gửi mã OTP tới email đăng ký của bạn (hiệu lực trong 5 phút). Nếu không phải bạn thực hiện, vui lòng đổi mật khẩu ngay.'
WHERE type = 'WITHDRAW_OTP';

-- 2. Disable any pending retryable email channels linked to OTP notifications
UPDATE notification_channel nc
SET is_retryable = FALSE,
    next_retry_at = NULL,
    status = CASE WHEN nc.status = 'PENDING' THEN 'FAILED' ELSE nc.status END,
    updated_at = NOW()
FROM notification n
WHERE nc.notification_id = n.id
  AND n.type IN ('REGISTRATION_OTP', 'PASSWORD_RESET', 'WITHDRAW_OTP')
  AND (nc.is_retryable = TRUE OR nc.next_retry_at IS NOT NULL);

-- 3. Redact plaintext OTP fields in inbox_event.payload
UPDATE inbox_event
SET payload = payload
    || CASE WHEN payload ? 'otpCode'          THEN '{"otpCode":"[REDACTED]"}'::jsonb          ELSE '{}'::jsonb END
    || CASE WHEN payload ? 'resetCode'        THEN '{"resetCode":"[REDACTED]"}'::jsonb        ELSE '{}'::jsonb END
    || CASE WHEN payload ? 'code'             THEN '{"code":"[REDACTED]"}'::jsonb             ELSE '{}'::jsonb END
    || CASE WHEN payload ? 'otp'              THEN '{"otp":"[REDACTED]"}'::jsonb              ELSE '{}'::jsonb END
    || CASE WHEN payload ? 'verificationCode' THEN '{"verificationCode":"[REDACTED]"}'::jsonb ELSE '{}'::jsonb END
WHERE LOWER(event_type) IN (
    'user.registration-otp-requested.v1',
    'user.password-reset-requested.v1',
    'user.withdraw-otp-requested.v1'
)
  AND payload IS NOT NULL
  AND jsonb_typeof(payload) = 'object'
  AND (payload ? 'otpCode' OR payload ? 'resetCode' OR payload ? 'code' OR payload ? 'otp' OR payload ? 'verificationCode');

-- 4. Redact plaintext OTP fields in event_log.payload
UPDATE event_log
SET payload = payload
    || CASE WHEN payload ? 'otpCode'          THEN '{"otpCode":"[REDACTED]"}'::jsonb          ELSE '{}'::jsonb END
    || CASE WHEN payload ? 'resetCode'        THEN '{"resetCode":"[REDACTED]"}'::jsonb        ELSE '{}'::jsonb END
    || CASE WHEN payload ? 'code'             THEN '{"code":"[REDACTED]"}'::jsonb             ELSE '{}'::jsonb END
    || CASE WHEN payload ? 'otp'              THEN '{"otp":"[REDACTED]"}'::jsonb              ELSE '{}'::jsonb END
    || CASE WHEN payload ? 'verificationCode' THEN '{"verificationCode":"[REDACTED]"}'::jsonb ELSE '{}'::jsonb END
WHERE LOWER(event_type) IN (
    'user.registration-otp-requested.v1',
    'user.password-reset-requested.v1',
    'user.withdraw-otp-requested.v1'
)
  AND payload IS NOT NULL
  AND jsonb_typeof(payload) = 'object'
  AND (payload ? 'otpCode' OR payload ? 'resetCode' OR payload ? 'code' OR payload ? 'otp' OR payload ? 'verificationCode');
