import { useState } from 'react'
import Icon from '../common/Icon'
import { Button } from '../ui'

/**
 * Reset password form with dynamic strength meter and match confirmation.
 * The logoutAllDevices checkbox has been removed as requested.
 */
function ResetPasswordForm({
  onSubmit = () => { },
  isSubmitting = false,
  error = null,
  success = null,
  accountEmail = 'tai-khoan@nexus.vn',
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
      return { label: 'Chưa nhập', color: 'text-secondary', activeBars: 0, barColor: '' }
    }
    if (strengthScore <= 1) {
      return { label: 'Yếu', color: 'text-error', activeBars: 1, barColor: 'bg-error' }
    }
    if (strengthScore === 2) {
      return { label: 'Trung bình', color: 'text-amber-600', activeBars: 2, barColor: 'bg-amber-500' }
    }
    if (strengthScore === 3) {
      return { label: 'Khá tốt', color: 'text-brand', activeBars: 3, barColor: 'bg-brand' }
    }
    return { label: 'Mạnh & An toàn', color: 'text-emerald-700', activeBars: 4, barColor: 'bg-emerald-600' }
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
      setValidationError('Mật khẩu phải có ít nhất 8 ký tự.')
      return
    }
    if (newPassword !== confirmPassword) {
      setValidationError('Mật khẩu xác nhận không khớp. Vui lòng kiểm tra lại.')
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
            Đặt lại mật khẩu
          </h2>
          <p className="mt-1 text-xs text-muted">
            Vui lòng nhập và xác nhận mật khẩu bảo mật mới cho tài khoản của bạn.
          </p>
        </div>

        {/* Verified Account Chip */}
        <div className="mt-5 inline-flex items-center gap-2 rounded-xl bg-surface-container-low px-3.5 py-2 text-ink">
          <Icon name="check_circle" className="size-[18px] text-emerald-600" />
          <span className="text-xs font-medium">Tài khoản:</span>
          <span className="text-xs font-semibold tracking-wide">
            {accountEmail}
          </span>
        </div>

        {/* Feedback Banners */}
        {error && (
          <div role="alert" aria-live="assertive" className="mt-5 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-600">
            {error}
          </div>
        )}

        {success && (
          <div role="status" aria-live="polite" className="mt-5 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-700">
            <Icon name="check_circle" className="size-4 shrink-0" aria-hidden="true" />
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
                Mật khẩu mới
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
                placeholder="Nhập mật khẩu mới"
                className="w-full rounded-xl bg-surface-container-low py-3 pr-12 pl-11 text-sm text-on-surface transition-all placeholder:text-neutral-400 focus:bg-white focus:shadow-md focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowNewPassword((prev) => !prev)}
                className="absolute right-3.5 p-1 text-muted transition-colors hover:text-ink focus:outline-none"
                aria-label={showNewPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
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
                Xác nhận mật khẩu mới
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
                  <span>{passwordsMatch ? 'Mật khẩu trùng khớp' : 'Chưa trùng khớp'}</span>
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
                placeholder="Nhập lại mật khẩu mới"
                className="w-full rounded-xl bg-surface-container-low py-3 pr-12 pl-11 text-sm text-on-surface transition-all placeholder:text-neutral-400 focus:bg-white focus:shadow-md focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowConfirmPassword((prev) => !prev)}
                className="absolute right-3.5 p-1 text-muted transition-colors hover:text-ink focus:outline-none"
                aria-label={showConfirmPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
              >
                <Icon
                  name={showConfirmPassword ? 'visibility_off' : 'visibility'}
                  className="size-5"
                />
              </button>
            </div>
          </div>

          {validationError && (
            <p role="alert" className="text-xs text-error">{validationError}</p>
          )}

          {/* Submit CTA Button */}
          <Button
            type="submit"
            variant="brand"
            disabled={isSubmitting}
            className="group h-auto w-full gap-2 rounded-xl px-6 py-3.5 text-sm font-semibold tracking-wide shadow-md transition-all"
          >
            <span>{isSubmitting ? 'Đang cập nhật mật khẩu...' : 'Cập nhật mật khẩu & Đăng nhập'}</span>
            <Icon
              name="arrow_forward"
              className="size-5 transition-transform group-hover:translate-x-1"
              aria-hidden="true"
            />
          </Button>
        </form>
      </div>

      {/* Support Footer Inside Panel */}
      <div className="mt-8 flex items-center justify-center gap-1.5 pt-6 text-center text-xs">
        <span className="text-muted">Cần hỗ trợ bảo mật?</span>
        <a
          href="/support"
          className="inline-flex items-center gap-0.5 font-semibold text-brand hover:underline"
        >
          <span>Liên hệ Hỗ trợ NEXUS</span>
          <Icon name="open_in_new" className="size-3.5" />
        </a>
      </div>
    </div>
  )
}

export default ResetPasswordForm
