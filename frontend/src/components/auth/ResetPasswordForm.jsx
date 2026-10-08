import { useState } from 'react'
import Icon from '../common/Icon'

/**
 * Reset password form with dynamic strength meter and match confirmation.
 * The logoutAllDevices checkbox has been removed as requested.
 */
function ResetPasswordForm({
  onSubmit = () => { },
  isSubmitting = false,
  error = null,
  success = null,
  accountEmail = 'c***r@nexus-marketplace.com',
  onPasswordChange = () => { },
}) {
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showNewPassword, setShowNewPassword] = useState(false)
  const [showConfirmPassword, setShowConfirmPassword] = useState(false)
  const [validationError, setValidationError] = useState('')

  // Password strength calculation
  const lenValid = newPassword.length >= 8
  const caseValid = /[A-Z]/.test(newPassword) && /[a-z]/.test(newPassword)
  const specialOrNumValid = /[0-9!@#$%^&*(),.?":{}|<>]/.test(newPassword)
  const notTrivial =
    newPassword.length > 0 &&
    !['password', '12345678', 'nexus123', 'admin123'].includes(
      newPassword.toLowerCase()
    )

  let strengthScore = 0
  if (lenValid) strengthScore++
  if (caseValid) strengthScore++
  if (specialOrNumValid) strengthScore++
  if (notTrivial && newPassword.length >= 10) strengthScore++

  const getStrengthInfo = () => {
    if (newPassword.length === 0) {
      return { label: 'Not entered', color: 'text-secondary', activeBars: 0, barColor: '' }
    }
    if (strengthScore <= 1) {
      return { label: 'Weak', color: 'text-error', activeBars: 1, barColor: 'bg-error' }
    }
    if (strengthScore === 2) {
      return { label: 'Fair', color: 'text-amber-600', activeBars: 2, barColor: 'bg-amber-500' }
    }
    if (strengthScore === 3) {
      return { label: 'Good', color: 'text-brand', activeBars: 3, barColor: 'bg-brand' }
    }
    return { label: 'Strong & Secure', color: 'text-emerald-700', activeBars: 4, barColor: 'bg-emerald-600' }
  }

  const strength = getStrengthInfo()
  const passwordsMatch = confirmPassword.length > 0 && newPassword === confirmPassword

  const handleNewPasswordChange = (e) => {
    const val = e.target.value
    setNewPassword(val)
    if (validationError) setValidationError('')
    onPasswordChange(val)
  }

  const handleConfirmPasswordChange = (e) => {
    setConfirmPassword(e.target.value)
    if (validationError) setValidationError('')
  }

  const handleSubmit = (event) => {
    event.preventDefault()
    if (isSubmitting) return

    if (!lenValid) {
      setValidationError('Password must be at least 8 characters.')
      return
    }
    if (newPassword !== confirmPassword) {
      setValidationError('Passwords do not match. Please verify.')
      return
    }

    onSubmit({ newPassword })
  }

  return (
    <div className="flex flex-col justify-between">
      <div>
        {/* Form Header */}
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-ink">
            Reset Password
          </h2>
          <p className="mt-1 text-xs text-muted">
            Please enter and confirm a new security password for your account.
          </p>
        </div>

        {/* Verified Account Chip */}
        <div className="mt-5 inline-flex items-center gap-2 rounded-xl bg-surface-container-low px-3.5 py-2 text-ink">
          <Icon name="check_circle" className="size-[18px] text-emerald-600" />
          <span className="text-xs font-medium">Account:</span>
          <span className="text-xs font-semibold tracking-wide">
            {accountEmail}
          </span>
        </div>

        {/* Feedback Banners */}
        {error && (
          <div className="mt-5 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-600">
            {error}
          </div>
        )}

        {success && (
          <div className="mt-5 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-700">
            <Icon name="check_circle" className="size-4 shrink-0" />
            <span>{success}</span>
          </div>
        )}

        {/* Form */}
        <form onSubmit={handleSubmit} className="mt-6 space-y-6">
          {/* New Password */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label
                htmlFor="new-password"
                className="block text-xs font-semibold text-ink"
              >
                New Password
              </label>
              <span className={`text-xs font-semibold ${strength.color}`}>
                {strength.label}
              </span>
            </div>

            <div className="relative flex items-center">
              <Icon
                name="lock"
                className="pointer-events-none absolute left-3.5 size-5 text-muted"
              />
              <input
                id="new-password"
                type={showNewPassword ? 'text' : 'password'}
                autoComplete="new-password"
                required
                value={newPassword}
                onChange={handleNewPasswordChange}
                placeholder="Enter new password"
                className="w-full rounded-xl bg-surface-container-low py-3 pr-12 pl-11 text-sm text-on-surface transition-all placeholder:text-neutral-400 focus:bg-white focus:shadow-md focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowNewPassword((prev) => !prev)}
                className="absolute right-3.5 p-1 text-muted transition-colors hover:text-ink focus:outline-none"
                aria-label={showNewPassword ? 'Hide password' : 'Show password'}
              >
                <Icon
                  name={showNewPassword ? 'visibility_off' : 'visibility'}
                  className="size-5"
                />
              </button>
            </div>

            {/* Dynamic Strength Meter (4 bars) */}
            <div className="grid h-1.5 grid-cols-4 gap-1.5 pt-1">
              {[0, 1, 2, 3].map((idx) => (
                <div
                  key={idx}
                  className={`h-1 rounded-full transition-colors duration-300 ${
                    idx < strength.activeBars
                      ? strength.barColor
                      : 'bg-surface-container-highest'
                  }`}
                />
              ))}
            </div>
          </div>

          {/* Confirm Password */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label
                htmlFor="confirm-password"
                className="block text-xs font-semibold text-ink"
              >
                Confirm New Password
              </label>
              {confirmPassword.length > 0 && (
                <span
                  className={`flex items-center gap-1 text-xs font-semibold ${
                    passwordsMatch ? 'text-emerald-700' : 'text-error'
                  }`}
                >
                  <Icon
                    name={passwordsMatch ? 'check_circle' : 'close'}
                    className="size-3.5"
                  />
                  <span>{passwordsMatch ? 'Passwords match' : 'Do not match'}</span>
                </span>
              )}
            </div>

            <div className="relative flex items-center">
              <Icon
                name="lock_reset"
                className="pointer-events-none absolute left-3.5 size-5 text-muted"
              />
              <input
                id="confirm-password"
                type={showConfirmPassword ? 'text' : 'password'}
                autoComplete="new-password"
                required
                value={confirmPassword}
                onChange={handleConfirmPasswordChange}
                placeholder="Re-enter new password"
                className="w-full rounded-xl bg-surface-container-low py-3 pr-12 pl-11 text-sm text-on-surface transition-all placeholder:text-neutral-400 focus:bg-white focus:shadow-md focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowConfirmPassword((prev) => !prev)}
                className="absolute right-3.5 p-1 text-muted transition-colors hover:text-ink focus:outline-none"
                aria-label={showConfirmPassword ? 'Hide password' : 'Show password'}
              >
                <Icon
                  name={showConfirmPassword ? 'visibility_off' : 'visibility'}
                  className="size-5"
                />
              </button>
            </div>
          </div>

          {validationError && (
            <p className="text-xs text-error">{validationError}</p>
          )}

          {/* Submit CTA Button */}
          <button
            type="submit"
            disabled={isSubmitting}
            className="group flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-brand py-3.5 px-6 text-sm font-semibold tracking-wide text-white shadow-md transition-all hover:brightness-95 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-90"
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
                <span>Updating password...</span>
              </>
            ) : (
              <>
                <span>Update Password &amp; Sign In</span>
                <Icon
                  name="arrow_forward"
                  className="size-5 transition-transform group-hover:translate-x-1"
                />
              </>
            )}
          </button>
        </form>
      </div>

      {/* Support Footer Inside Panel */}
      <div className="mt-8 flex items-center justify-center gap-1.5 pt-6 text-center text-xs">
        <span className="text-muted">Need security assistance?</span>
        <a
          href="/support"
          className="inline-flex items-center gap-0.5 font-semibold text-brand hover:underline"
        >
          <span>Contact NEXUS Support</span>
          <Icon name="open_in_new" className="size-3.5" />
        </a>
      </div>
    </div>
  )
}

export default ResetPasswordForm
