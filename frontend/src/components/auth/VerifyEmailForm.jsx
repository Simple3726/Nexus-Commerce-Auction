import { useEffect, useRef, useState } from 'react'
import Icon from '../common/Icon'
import { navigate } from '../../utils/navigation'
import { OTP_TTL_SECONDS } from '../../utils/otp'

const formatMmSs = (totalSeconds) =>
  `${String(Math.floor(totalSeconds / 60)).padStart(2, '0')}:${String(totalSeconds % 60).padStart(2, '0')}`

/**
 * 6-digit OTP verification form matching Stitch specification.
 * Supports auto-focus next, backspace navigation, paste 6-digit code,
 * resend timer countdown, and email change callback.
 */
function VerifyEmailForm({
  email = 'alex.collector@nexus-marketplace.com',
  expiresAt = null,
  onSubmit = () => { },
  onResend = () => { },
  onChangeEmail = () => { },
  isSubmitting = false,
  error = null,
  success = null,
}) {
  const [digits, setDigits] = useState(['', '', '', '', '', ''])
  const [countdown, setCountdown] = useState(48)
  const [now, setNow] = useState(() => Date.now())
  const inputRefs = useRef([])

  // Resend countdown timer
  useEffect(() => {
    if (countdown > 0) {
      const timer = setTimeout(() => setCountdown((prev) => prev - 1), 1000)
      return () => clearTimeout(timer)
    }
  }, [countdown])

  // OTP expiry clock (15 minutes, mirrors backend PASSWORD_RESET_TTL)
  useEffect(() => {
    if (!expiresAt) return undefined
    const interval = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(interval)
  }, [expiresAt])

  const otpSecondsLeft = expiresAt
    ? Math.min(OTP_TTL_SECONDS, Math.max(0, Math.ceil((expiresAt - now) / 1000)))
    : OTP_TTL_SECONDS
  const isExpired = Boolean(expiresAt) && otpSecondsLeft === 0
  const isExpiringSoon = !isExpired && otpSecondsLeft <= 60
  const otpProgress = (otpSecondsLeft / OTP_TTL_SECONDS) * 100

  // Once the code has expired the user may request a new one immediately
  const canResend = countdown === 0 || isExpired

  const handleDigitChange = (index, value) => {
    // Take only the last entered character if multiple typed
    const char = value.slice(-1)
    if (char && !/^[0-9]$/.test(char)) return

    const newDigits = [...digits]
    newDigits[index] = char
    setDigits(newDigits)

    // Auto advance to next input
    if (char && index < 5) {
      inputRefs.current[index + 1]?.focus()
    }
  }

  const handleKeyDown = (index, event) => {
    if (event.key === 'Backspace' && !digits[index] && index > 0) {
      inputRefs.current[index - 1]?.focus()
    }
  }

  const handlePaste = (event) => {
    event.preventDefault()
    const pastedData = event.clipboardData.getData('text').trim()
    if (/^[0-9]{6}$/.test(pastedData)) {
      const newDigits = pastedData.split('')
      setDigits(newDigits)
      inputRefs.current[5]?.focus()
    }
  }

  const handleResendClick = () => {
    if (!canResend) return
    onResend()
    setCountdown(60)
    setDigits(['', '', '', '', '', ''])
    inputRefs.current[0]?.focus()
  }

  const handleSubmit = (event) => {
    event.preventDefault()
    if (isSubmitting || isExpired) return

    const code = digits.join('')
    if (code.length < 6) return

    onSubmit({ email, code })
  }

  const formattedCountdown = `(${formatMmSs(countdown)})`

  return (
    <div className="mx-auto flex w-full max-w-md flex-1 flex-col justify-between">
      <div>
        {/* Header Icon & Title */}
        <div className="mb-8 text-center">
          <div className="mx-auto mb-4 flex size-14 items-center justify-center rounded-2xl bg-brand/10 text-brand">
            <Icon name="mark_email_unread" className="size-8" />
          </div>

          <h2 className="text-2xl leading-snug font-bold tracking-tight text-ink lg:text-[26px]">
            Enter Verification Code
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-muted">
            A 6-digit verification code has been sent to
            <br />
            <span className="font-semibold text-ink">{email}</span>
          </p>

          <button
            type="button"
            onClick={onChangeEmail}
            className="mt-1.5 inline-flex items-center gap-1 text-[13px] font-medium text-brand transition-colors hover:underline"
          >
            <span>Change email</span>
            <Icon name="edit" className="size-3.5" />
          </button>
        </div>

        {/* Feedback Banners */}
        {error && (
          <div className="mb-6 rounded-xl border border-red-200 bg-red-50 p-3 text-center text-xs text-red-600">
            {error}
          </div>
        )}

        {success && (
          <div className="mb-6 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-center text-xs text-emerald-700">
            {success}
          </div>
        )}

        {/* 6-Digit OTP Form */}
        <form onSubmit={handleSubmit} className="space-y-6">
          {/* OTP Expiry Countdown (15 minutes) */}
          <div
            role="timer"
            aria-live="polite"
            data-testid="otp-expiry-timer"
            className={`rounded-xl border px-4 py-3 transition-colors ${isExpired
                ? 'border-red-200 bg-red-50'
                : isExpiringSoon
                  ? 'border-amber-200 bg-amber-50'
                  : 'border-line bg-surface'
              }`}
          >
            <div className="flex items-center justify-between gap-3">
              <div
                className={`flex items-center gap-2 text-[13px] font-medium ${isExpired ? 'text-red-600' : isExpiringSoon ? 'text-amber-700' : 'text-on-surface-variant'
                  }`}
              >
                <Icon name={isExpired ? 'timer_off' : 'timer'} className="size-4" />
                <span>{isExpired ? 'Code expired' : 'Code expires in'}</span>
              </div>
              <span
                className={`font-mono text-base font-bold tabular-nums ${isExpired ? 'text-red-600' : isExpiringSoon ? 'text-amber-700' : 'text-ink'
                  }`}
              >
                {formatMmSs(otpSecondsLeft)}
              </span>
            </div>
            <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-surface-container-high">
              <div
                className={`h-full rounded-full transition-[width] duration-1000 ease-linear ${isExpired ? 'bg-red-500' : isExpiringSoon ? 'bg-amber-500' : 'bg-brand'
                  }`}
                style={{ width: `${otpProgress}%` }}
              />
            </div>
            {isExpired && (
              <p className="mt-2 text-xs text-red-600">
                This code is no longer valid. Please request a new code below.
              </p>
            )}
          </div>

          <div
            className="flex items-center justify-center gap-2 sm:gap-3"
            onPaste={handlePaste}
          >
            {digits.map((digit, idx) => (
              <input
                key={idx}
                ref={(el) => (inputRefs.current[idx] = el)}
                type="text"
                inputMode="numeric"
                maxLength={1}
                value={digit}
                placeholder="•"
                disabled={isExpired}
                aria-label={`Digit ${idx + 1}`}
                onChange={(e) => handleDigitChange(idx, e.target.value)}
                onKeyDown={(e) => handleKeyDown(idx, e.target.value ? null : e)}
                className="size-12 rounded-xl border border-line bg-surface text-center text-2xl font-bold text-ink shadow-xs transition-all focus:border-brand focus:bg-white focus:outline-none disabled:cursor-not-allowed disabled:opacity-50 sm:size-14"
              />
            ))}
          </div>

          {/* Resend Section */}
          <div className="text-center text-[13px] text-muted">
            <p>
              Didn&apos;t receive the code?{' '}
              {!canResend ? (
                <span className="font-medium text-on-surface-variant">
                  Resend code in {formattedCountdown}
                </span>
              ) : (
                <button
                  type="button"
                  onClick={handleResendClick}
                  className="font-semibold text-brand transition-colors hover:underline"
                >
                  Resend code now
                </button>
              )}
            </p>
          </div>

          {/* Submit Button */}
          <button
            type="submit"
            disabled={isSubmitting || isExpired || digits.join('').length < 6}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-brand py-3.5 px-6 text-[15px] font-semibold text-white shadow-md transition-all hover:brightness-95 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-80"
          >
            <Icon name="verified" className="size-5" />
            <span>{isSubmitting ? 'Verifying code...' : 'Verify Code'}</span>
          </button>
        </form>

        {/* Back to Login Link */}
        <div className="mt-6 text-center">
          <a
            href="/login"
            onClick={(e) => {
              e.preventDefault()
              navigate('/login')
            }}
            className="inline-flex items-center gap-1.5 text-[13px] font-medium text-muted transition-colors hover:text-ink"
          >
            <Icon name="arrow_back" className="size-4" />
            <span>Back to Login</span>
          </a>
        </div>
      </div>

      {/* Trust Seal Footer inside Card */}
      <div className="mt-8 flex items-center justify-center gap-2 border-t border-surface-container-high/60 pt-6 text-xs text-muted">
        <Icon name="shield_lock" className="size-4 text-secondary" />
        <span>Protected by NEXUS Escrow &amp; 256-bit encryption</span>
      </div>
    </div>
  )
}

export default VerifyEmailForm
