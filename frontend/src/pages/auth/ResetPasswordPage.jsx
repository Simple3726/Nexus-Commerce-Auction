import { useState } from 'react'
import ResetPasswordForm from '../../components/auth/ResetPasswordForm'
import Icon from '../../components/common/Icon'
import NexusLoader from '../../components/loading/NexusLoader'
import { authApi } from '../../api/auth'
import { clearOtpExpiry } from '../../utils/otp'

function ResetPasswordPage() {
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [successMessage, setSuccessMessage] = useState(null)
  const [errorMessage, setErrorMessage] = useState(null)

  // Retrieve email and verification code from URL or session storage
  const params = new URLSearchParams(window.location.search)
  const email =
    params.get('email') ||
    sessionStorage.getItem('pending_verification_email') ||
    ''
  const code =
    params.get('code') ||
    sessionStorage.getItem('pending_verification_code') ||
    ''

  // Dynamic live tracking for the left-side criteria checklist
  const [passwordValue, setPasswordValue] = useState('')

  const ruleLength = passwordValue.length >= 8
  const ruleCasing = /[A-Z]/.test(passwordValue) && /[a-z]/.test(passwordValue)
  const ruleSpecial = /[0-9!@#$%^&*(),.?":{}|<>]/.test(passwordValue)
  const ruleUnique =
    passwordValue.length > 0 &&
    !['password', '12345678', 'nexus123', 'admin123'].includes(
      passwordValue.toLowerCase()
    ) &&
    ruleLength

  const handleResetSubmit = async ({ newPassword }) => {
    setIsSubmitting(true)
    setErrorMessage(null)
    setSuccessMessage(null)

    if (!email) {
      setErrorMessage('Thiếu thông tin email khôi phục. Vui lòng thực hiện lại quy trình quên mật khẩu.')
      setIsSubmitting(false)
      return
    }

    if (!code) {
      setErrorMessage('Thiếu mã xác thực 6 chữ số. Vui lòng thực hiện lại quy trình khôi phục.')
      setIsSubmitting(false)
      return
    }

    try {
      await authApi.resetPassword({
        email: email.trim().toLowerCase(),
        code: code.trim(),
        newPassword,
      })

      setSuccessMessage('Đặt lại mật khẩu thành công! Đang chuyển đến trang đăng nhập...')
      sessionStorage.removeItem('pending_verification_email')
      sessionStorage.removeItem('pending_verification_code')
      clearOtpExpiry()

      setTimeout(() => {
        if (window.nexusNavigate) {
          window.nexusNavigate('/login')
        } else {
          window.location.assign('/login')
        }
      }, 1000)
    } catch (err) {
      if (err.code === 'USR_RESET_CODE_EXPIRED') {
        setErrorMessage('Mã xác thực đã hết hạn. Vui lòng yêu cầu mã mới.')
      } else if (err.code === 'USR_RESET_CODE_INVALID') {
        setErrorMessage('Mã xác thực không hợp lệ. Vui lòng kiểm tra lại hoặc yêu cầu mã mới.')
      } else if (err.code === 'USR_PASSWORD_SAME_AS_OLD') {
        setErrorMessage('Mật khẩu mới phải khác với mật khẩu cũ của bạn.')
      } else {
        setErrorMessage(err.message || 'Không thể cập nhật mật khẩu. Vui lòng thử lại.')
      }
    } finally {
      setIsSubmitting(false)
    }
  }

  const checklistItems = [
    { label: 'Tối thiểu 8 ký tự', valid: ruleLength },
    { label: 'Có ít nhất 1 chữ hoa và 1 chữ thường', valid: ruleCasing },
    { label: 'Chứa chữ số hoặc ký tự đặc biệt', valid: ruleSpecial },
    { label: 'Không trùng mật khẩu phổ biến dễ đoán', valid: ruleUnique },
  ]

  return (
    <div className="font-nimbus flex min-h-screen flex-col justify-between bg-surface text-on-surface">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-lg focus:bg-neutral-900 focus:px-4 focus:py-2 focus:text-xs focus:font-semibold focus:text-white"
      >
        Bỏ qua đến nội dung chính
      </a>
      {/* Top Header */}
      <header className="w-full bg-surface/80 shadow-[0_1px_8px_rgba(0,0,0,0.04)] backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-6 lg:px-12">
          <a
            href="/marketplace"
            className="flex items-center gap-2 text-xs font-medium text-on-surface-variant transition-colors hover:text-on-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand rounded-md px-1.5 py-1"
          >
            <Icon name="arrow_back" className="size-[18px]" aria-hidden="true" />
            <span>Quay lại Cửa hàng</span>
          </a>

          <a
            href="/marketplace"
            aria-label="NEXUS Đấu giá - Trang chủ"
            className="flex items-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand rounded-md px-1.5 py-1"
          >
            <span className="text-base font-bold tracking-widest text-on-surface uppercase">
              NEXUS
            </span>
            <span className="rounded bg-surface-container-high px-2 py-0.5 text-xs tracking-wider text-on-surface uppercase">
              Đấu giá
            </span>
          </a>

          <div className="flex w-24 justify-end" aria-hidden="true">
            <Icon name="lock" className="size-5 text-secondary" />
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main id="main-content" className="flex w-full flex-1 items-center justify-center bg-surface px-6 py-8">
        <div className="w-full max-w-5xl">
          <div className="relative mx-auto flex w-full flex-col items-center">
            {/* Split Dual-Column Card */}
            <div className="flex w-full flex-col overflow-hidden rounded-3xl bg-white shadow-xl transition-all duration-300 lg:flex-row">
              {/* Left Panel: Security Context & Password Checklist */}
              <div className="relative flex w-full flex-col justify-between overflow-hidden bg-surface-container p-6 lg:w-5/12">
                {/* Decorative ambient gradient ring */}
                <div className="pointer-events-none absolute -bottom-24 -left-24 size-72 rounded-full bg-gradient-to-tr from-brand/10 via-brand/5 to-transparent blur-2xl" />

                <div className="relative z-10">
                  {/* Pill Badge */}
                  <div className="mb-4 inline-flex items-center gap-1.5 rounded-full bg-surface-container-high px-2.5 py-1 text-xs text-ink">
                    <Icon name="verified" className="size-4 text-brand" />
                    <span className="text-[11px] font-semibold tracking-wide">
                      Bảo mật cao
                    </span>
                  </div>

                  {/* Heading & Intro */}
                  <h1 className="text-2xl leading-snug font-bold tracking-tight text-ink">
                    Thiết lập mật khẩu mới
                  </h1>
                  <p className="mt-2 text-xs leading-relaxed text-muted">
                    Bảo vệ số dư ký quỹ, quyền tham gia đấu giá VIP và phương thức thanh toán của bạn trên NEXUS.
                  </p>

                  {/* Requirements Dynamic Checklist */}
                  <div className="mt-5 space-y-2.5">
                    <p className="text-[11px] font-semibold tracking-wider text-muted uppercase">
                      Tiêu chuẩn bảo mật:
                    </p>
                    {checklistItems.map((item, index) => (
                      <div
                        key={index}
                        className={`flex items-center gap-2 text-xs font-medium transition-colors duration-200 ${
                          item.valid ? 'text-emerald-700' : 'text-secondary'
                        }`}
                      >
                        <span
                          className={`rounded-full p-0.5 transition-colors ${
                            item.valid
                              ? 'bg-emerald-100 text-emerald-600'
                              : 'bg-surface-container-high text-secondary'
                          }`}
                        >
                          <Icon
                            name={item.valid ? 'check_circle' : 'radio_button_unchecked'}
                            className="size-4"
                          />
                        </span>
                        <span>{item.label}</span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Trust Mini Card inside left pane */}
                <div className="relative z-10 mt-6 flex items-center gap-3 rounded-xl bg-surface/70 p-3 shadow-xs backdrop-blur-xs">
                  <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-surface-container-highest">
                    <Icon name="shield_lock" className="size-5 text-brand" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-ink">
                      Két bảo mật NEXUS
                    </p>
                    <p className="truncate text-[11px] leading-4 text-muted">
                      Mã hóa bảo vệ đầu-cuối tự động
                    </p>
                  </div>
                </div>
              </div>

              {/* Right Panel: Action Form */}
              <div className="w-full p-8 lg:w-7/12 lg:p-12">
                <ResetPasswordForm
                  onSubmit={handleResetSubmit}
                  isSubmitting={isSubmitting}
                  success={successMessage}
                  error={errorMessage}
                  accountEmail={email || undefined}
                  onPasswordChange={setPasswordValue}
                />
              </div>
            </div>

          </div>
        </div>
      </main>

      {/* Footer */}
      <footer className="w-full bg-surface-container-low py-6 shadow-[0_-1px_8px_rgba(0,0,0,0.02)]">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-4 px-6 text-xs text-on-surface-variant sm:flex-row lg:px-12">
          <p>© {new Date().getFullYear()} NEXUS Đấu Giá Trực Tuyến. Bảo lưu mọi quyền.</p>
          <nav className="flex items-center gap-6">
            <a href="/terms" className="transition-colors hover:text-on-surface">
              Điều khoản dịch vụ
            </a>
            <a href="/privacy" className="transition-colors hover:text-on-surface">
              Chính sách bảo mật
            </a>
            <a href="/help" className="transition-colors hover:text-on-surface">
              Trung tâm trợ giúp
            </a>
          </nav>
        </div>
      </footer>

      {isSubmitting && (
        <NexusLoader fullScreen />
      )}
    </div>
  )
}

export default ResetPasswordPage
