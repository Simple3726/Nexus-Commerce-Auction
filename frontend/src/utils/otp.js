/**
 * OTP expiry helpers for the password-recovery flow.
 *
 * Backend (user-service AuthServiceImpl) keeps the reset code in Redis for
 * PASSWORD_RESET_TTL = 15 minutes, so the frontend countdown mirrors that value.
 * The absolute expiry timestamp is persisted in sessionStorage so the timer
 * survives page reloads instead of restarting from 15:00.
 */

export const OTP_TTL_SECONDS = 15 * 60

const OTP_EXPIRES_AT_KEY = 'pending_otp_expires_at'

/**
 * Record that a new OTP was just sent. Returns the new expiry timestamp (ms).
 */
export function markOtpSent() {
  const expiresAt = Date.now() + OTP_TTL_SECONDS * 1000
  sessionStorage.setItem(OTP_EXPIRES_AT_KEY, String(expiresAt))
  return expiresAt
}

/**
 * Read the stored expiry timestamp (ms), or null if none/invalid.
 */
export function getOtpExpiresAt() {
  const raw = sessionStorage.getItem(OTP_EXPIRES_AT_KEY)
  const value = Number(raw)
  return raw && Number.isFinite(value) && value > 0 ? value : null
}

/**
 * Clear OTP expiry state (call after a successful reset).
 */
export function clearOtpExpiry() {
  sessionStorage.removeItem(OTP_EXPIRES_AT_KEY)
}
