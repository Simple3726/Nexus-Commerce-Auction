import { useRef, useState } from 'react'
import Icon from '../common/Icon'

/**
 * Forgot password form with email validation, clear button,
 * step indicator, help instructions, and back to login link.
 */
function ForgotPasswordForm({
  onSubmit = () => { },
  isSubmitting = false,
  error = null,
  success = null,
}) {
  const [email, setEmail] = useState('')
  const [validationError, setValidationError] = useState('')
  const emailRef = useRef(null)

  const handleInputChange = (event) => {
    setEmail(event.target.value)
    if (validationError) {
      setValidationError('')
    }
  }

  const handleClearEmail = () => {
    setEmail('')
    setValidationError('')
    emailRef.current?.focus()
  }

  const handleSubmit = (event) => {
    event.preventDefault()
    if (isSubmitting) return

    if (!email || !email.includes('@')) {
      setValidationError('Please enter a valid email address.')
      emailRef.current?.focus()
      return
    }

    onSubmit({ email })
  }

  return (
    <div className="flex flex-col justify-between">
      <div>
        {/* Back Link */}
        <a
          href="/login"
          className="group mb-8 inline-flex items-center gap-1.5 text-xs font-medium text-on-surface-variant transition-colors hover:text-primary"
        >
          <Icon
            name="arrow_back"
            className="size-4 transition-transform group-hover:-translate-x-1"
          />
          <span>Back to Login</span>
        </a>

        {/* Form Header */}
        <div className="mb-8">
          <div className="flex items-center justify-between">
            <h1 className="text-2xl font-bold tracking-tight text-on-surface sm:text-[32px] sm:leading-10">
              Forgot password?
            </h1>
            <span className="rounded bg-surface-container-high px-2.5 py-1 text-xs font-medium text-on-surface">
              Step 1/2
            </span>
          </div>
          <p className="mt-2 text-sm text-on-surface-variant">
            Enter your registered email address to receive secure password recovery instructions.
          </p>
        </div>

        {/* Success Notice / Notification Banner */}
        {success && (
          <div className="mb-6 flex items-start gap-3 rounded-2xl bg-surface-container p-4 text-on-surface shadow-sm">
            <Icon
              name="mark_email_read"
              className="mt-0.5 size-5 shrink-0 text-brand"
            />
            <div>
              <p className="text-xs font-semibold text-on-surface">
                Recovery instructions sent!
              </p>
              <p className="mt-0.5 text-xs text-on-surface-variant">
                {success}
              </p>
            </div>
          </div>
        )}

        {/* Global Error Banner */}
        {error && (
          <div className="mb-6 rounded-2xl border border-red-200 bg-red-50 p-4 text-xs text-red-600">
            {error}
          </div>
        )}

        {/* Interactive Reset Form */}
        <form onSubmit={handleSubmit} className="space-y-6">
          <div>
            <div className="mb-2 flex items-center justify-between">
              <label
                htmlFor="recoveryEmail"
                className="text-xs font-medium text-on-surface"
              >
                Email Address <span className="text-error">*</span>
              </label>
              <span className="text-xs text-on-surface-variant/70">
                Linked to auction account
              </span>
            </div>

            <div className="relative flex items-center">
              <Icon
                name="mail"
                className="pointer-events-none absolute left-4 size-5 text-on-surface-variant/70"
              />
              <input
                id="recoveryEmail"
                name="email"
                type="email"
                required
                ref={emailRef}
                value={email}
                onChange={handleInputChange}
                placeholder="collector@nexus-marketplace.com"
                className="w-full rounded-xl bg-surface-container-low py-3.5 pr-11 pl-12 text-sm text-on-surface placeholder:text-on-surface-variant/50 transition-all focus:bg-white focus:shadow-[0_0_0_2px_rgba(0,0,0,0.85)] focus:outline-none"
              />
              {email && (
                <button
                  type="button"
                  onClick={handleClearEmail}
                  aria-label="Clear email input"
                  className="absolute right-3.5 rounded-full p-1 text-on-surface-variant transition-colors hover:bg-surface-container-high hover:text-on-surface"
                >
                  <Icon name="close" className="size-4" />
                </button>
              )}
            </div>

            {validationError && (
              <p className="mt-2 flex items-center gap-1 text-xs text-error">
                <span>{validationError}</span>
              </p>
            )}
          </div>

          {/* Submit Button */}
          <button
            type="submit"
            disabled={isSubmitting}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-brand py-4 px-6 text-sm font-semibold text-white shadow-md transition-all duration-150 hover:shadow-lg active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-90"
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
                <span>Sending instructions...</span>
              </>
            ) : (
              <>
                <span>Send Recovery Instructions</span>
                <Icon name="arrow_forward" className="size-5" />
              </>
            )}
          </button>
        </form>

        {/* Alternative Options Box */}
        <div className="mt-8 flex items-start gap-3.5 rounded-2xl bg-surface-container-low p-4">
          <div className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg bg-surface-container-high">
            <Icon name="help_outline" className="size-[18px] text-on-surface" />
          </div>
          <div className="text-xs leading-relaxed text-on-surface-variant">
            <span>Can&apos;t recall the email associated with your account? </span>
            <a
              href="/support"
              className="font-semibold text-on-surface underline transition-colors hover:text-primary"
            >
              Contact NEXUS Customer Support
            </a>
            <span> for manual identity verification by our security team.</span>
          </div>
        </div>
      </div>

      {/* Footer inside Card */}
      <div className="mt-10 flex flex-col items-center justify-between gap-3 text-center sm:flex-row sm:text-left">
        <p className="text-xs text-on-surface-variant">
          Remembered your password?
          <a
            href="/login"
            className="ml-1 font-bold text-on-surface hover:underline"
          >
            Log in now
          </a>
        </p>
        <a
          href="/security"
          className="flex items-center gap-1 text-xs text-on-surface-variant transition-colors hover:text-on-surface"
        >
          <Icon name="shield" className="size-3.5" />
          <span>Transaction Security Policy</span>
        </a>
      </div>
    </div>
  )
}

export default ForgotPasswordForm
