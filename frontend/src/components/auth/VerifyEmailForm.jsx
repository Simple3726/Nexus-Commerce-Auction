import { useEffect, useRef, useState } from 'react'
import Icon from '../common/Icon'

/**
 * 6-digit OTP verification form matching Stitch specification.
 * Supports auto-focus next, backspace navigation, paste 6-digit code,
 * resend timer countdown, and email change callback.
 */
function VerifyEmailForm({
  email = 'alex.collector@nexus-marketplace.com',
  onSubmit = () => { },
  onResend = () => { },
  onChangeEmail = () => { },
  isSubmitting = false,
  error = null,
  success = null,
}) {
  const [digits, setDigits] = useState(['', '', '', '', '', ''])
  const [countdown, setCountdown] = useState(48)
  const inputRefs = useRef([])

  // Resend countdown timer
  useEffect(() => {
    if (countdown > 0) {
      const timer = setTimeout(() => setCountdown((prev) => prev - 1), 1000)
      return () => clearTimeout(timer)
    }
  }, [countdown])

  const canResend = countdown === 0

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
  }

  const handleSubmit = (event) => {
    event.preventDefault()
    if (isSubmitting) return

    const code = digits.join('')
    if (code.length < 6) return

    onSubmit({ email, code })
  }

  const formattedCountdown = `(${String(Math.floor(countdown / 60)).padStart(2, '0')}:${String(
    countdown % 60
  ).padStart(2, '0')})`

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
                onChange={(e) => handleDigitChange(idx, e.target.value)}
                onKeyDown={(e) => handleKeyDown(idx, e.target.value ? null : e)}
                className="size-12 rounded-xl border border-line bg-surface text-center text-2xl font-bold text-ink shadow-xs transition-all focus:border-brand focus:bg-white focus:outline-none sm:size-14"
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
            disabled={isSubmitting || digits.join('').length < 6}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-brand py-3.5 px-6 text-[15px] font-semibold text-white shadow-md transition-all hover:brightness-95 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-80"
          >
            {isSubmitting ? (
              <>
                <svg
                  className="size-5 animate-spin text-white"
                  fill="none"
                  viewBox="0 0 24 24"
                  aria-hidden="true"
                >
                  <circle
                    className="opacity-25"
                    cx="12"
                    cy="12"
                    r="10"
                    stroke="currentColor"
                    strokeWidth="4"
                  />
                  <path
                    className="opacity-75"
                    fill="currentColor"
                    d="M4 12a8 8 0 018-8v8H4z"
                  />
                </svg>
                <span>Verifying code...</span>
              </>
            ) : (
              <>
                <Icon name="verified" className="size-5" />
                <span>Verify Account</span>
              </>
            )}
          </button>
        </form>

        {/* Back to Login Link */}
        <div className="mt-6 text-center">
          <a
            href="/login"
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
