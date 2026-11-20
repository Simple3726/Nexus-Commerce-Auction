import { useRef, useState } from 'react'
import Icon from '../common/Icon'
import { Button } from '../ui'
import { navigate } from '../../utils/navigation'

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
      setValidationError('Vui lòng nhập địa chỉ email hợp lệ.')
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
          onClick={(e) => {
            e.preventDefault()
            navigate('/login')
          }}
          className="group mb-8 inline-flex items-center gap-1.5 text-xs font-medium text-on-surface-variant transition-colors hover:text-primary"
        >
          <Icon
            name="arrow_back"
            className="size-4 transition-transform group-hover:-translate-x-1"
          />
          <span>Quay lại Đăng nhập</span>
        </a>

        {/* Form Header */}
        <div className="mb-8">
          <div className="flex items-center justify-between">
            <h1 className="text-2xl font-bold tracking-tight text-on-surface sm:text-[32px] sm:leading-10">
              Quên mật khẩu?
            </h1>
            <span className="rounded bg-surface-container-high px-2.5 py-1 text-xs font-medium text-on-surface">
              Bước 1/2
            </span>
          </div>
          <p className="mt-2 text-sm text-on-surface-variant">
            Nhập địa chỉ email đã đăng ký để nhận mã xác thực khôi phục mật khẩu.
          </p>
        </div>

        {/* Success Notice / Notification Banner */}
        {success && (
          <div role="status" aria-live="polite" className="mb-6 flex items-start gap-3 rounded-2xl bg-surface-container p-4 text-on-surface shadow-sm">
            <Icon
              name="mark_email_read"
              className="mt-0.5 size-5 shrink-0 text-brand"
              aria-hidden="true"
            />
            <div>
              <p className="text-xs font-semibold text-on-surface">
                Đã gửi hướng dẫn khôi phục!
              </p>
              <p className="mt-0.5 text-xs text-on-surface-variant">
                {success}
              </p>
            </div>
          </div>
        )}

        {/* Global Error Banner */}
        {error && (
          <div role="alert" aria-live="assertive" className="mb-6 rounded-2xl border border-red-200 bg-red-50 p-4 text-xs text-red-600">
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
                Địa chỉ Email <span className="text-error">*</span>
              </label>
              <span className="text-xs text-on-surface-variant/70">
                Email liên kết tài khoản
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
                placeholder="ban@email.com"
                className="w-full rounded-xl bg-surface-container-low py-3.5 pr-11 pl-12 text-sm text-on-surface placeholder:text-on-surface-variant/50 transition-all focus:bg-white focus:shadow-[0_0_0_2px_rgba(0,0,0,0.85)] focus:outline-none"
              />
              {email && (
                <button
                  type="button"
                  onClick={handleClearEmail}
                  aria-label="Xóa địa chỉ email"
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
          <Button
            type="submit"
            variant="brand"
            disabled={isSubmitting}
            className="h-auto w-full gap-2 rounded-xl px-6 py-4 text-sm font-semibold shadow-md transition-all duration-150 hover:shadow-lg"
          >
            <span>{isSubmitting ? 'Đang gửi mã xác thực...' : 'Gửi mã khôi phục mật khẩu'}</span>
            <Icon name="arrow_forward" className="size-5" aria-hidden="true" />
          </Button>
        </form>

        {/* Alternative Options Box */}
        <div className="mt-8 flex items-start gap-3.5 rounded-2xl bg-surface-container-low p-4">
          <div className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg bg-surface-container-high">
            <Icon name="help_outline" className="size-[18px] text-on-surface" />
          </div>
          <div className="text-xs leading-relaxed text-on-surface-variant">
            <span>Không nhớ địa chỉ email đã đăng ký tài khoản? </span>
            <a
              href="/support"
              className="font-semibold text-on-surface underline transition-colors hover:text-primary"
            >
              Liên hệ Bộ phận Hỗ trợ NEXUS
            </a>
            <span> để được xác minh danh tính thủ công.</span>
          </div>
        </div>
      </div>

      {/* Footer inside Card */}
      <div className="mt-10 flex flex-col items-center justify-between gap-3 text-center sm:flex-row sm:text-left">
        <p className="text-xs text-on-surface-variant">
          Bạn đã nhớ mật khẩu?
          <a
            href="/login"
            onClick={(e) => {
              e.preventDefault()
              navigate('/login')
            }}
            className="ml-1 font-bold text-on-surface hover:underline"
          >
            Đăng nhập ngay
          </a>
        </p>
        <a
          href="/security"
          className="flex items-center gap-1 text-xs text-on-surface-variant transition-colors hover:text-on-surface"
        >
          <Icon name="shield" className="size-3.5" />
          <span>Chính sách bảo mật giao dịch</span>
        </a>
      </div>
    </div>
  )
}

export default ForgotPasswordForm
