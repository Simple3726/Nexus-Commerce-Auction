import { useState } from 'react'
import ForgotPasswordForm from '../../components/auth/ForgotPasswordForm'
import Icon from '../../components/common/Icon'
import NexusLoader from '../../components/loading/NexusLoader'
import { authApi } from '../../api/auth'
import { markOtpSent } from '../../utils/otp'

function ForgotPasswordPage() {
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [successMessage, setSuccessMessage] = useState(null)
  const [errorMessage, setErrorMessage] = useState(null)

  const handlePasswordRecovery = async ({ email }) => {
    setIsSubmitting(true)
    setErrorMessage(null)
    setSuccessMessage(null)

    const normalizedEmail = email.trim().toLowerCase()

    try {
      await authApi.forgotPassword({ email: normalizedEmail })

      sessionStorage.setItem('pending_verification_email', normalizedEmail)
      markOtpSent()
      setSuccessMessage('Đã gửi hướng dẫn khôi phục! Đang chuyển đến bước xác thực...')

      // Smoothly navigate to OTP verification page
      setTimeout(() => {
        const targetUrl = `/verify-email?email=${encodeURIComponent(normalizedEmail)}`
        if (window.nexusNavigate) {
          window.nexusNavigate(targetUrl)
        } else {
          window.location.assign(targetUrl)
        }
      }, 500)
    } catch (err) {
      if (err.code === 'COMMON_VALIDATION') {
        setErrorMessage('Vui lòng nhập địa chỉ email hợp lệ.')
      } else {
        setErrorMessage(err.message || 'Không thể gửi hướng dẫn khôi phục. Vui lòng thử lại.')
      }
      setIsSubmitting(false)
    }
  }

  return (
    <div className="font-nimbus flex min-h-screen flex-col justify-between bg-surface text-on-surface">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-lg focus:bg-neutral-900 focus:px-4 focus:py-2 focus:text-xs focus:font-semibold focus:text-white"
      >
        Bỏ qua đến nội dung chính
      </a>
      {/* Header */}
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
          <div className="relative w-full">
            {/* Subtle decorative ambient orbs */}
            <div className="pointer-events-none absolute -top-12 -left-8 size-72 rounded-full bg-secondary-fixed/30 blur-3xl" />
            <div className="pointer-events-none absolute -right-8 -bottom-10 size-80 rounded-full bg-surface-container-high/40 blur-3xl" />

            {/* Dual-Column Auth Card */}
            <div className="relative grid w-full grid-cols-1 overflow-hidden rounded-3xl bg-white shadow-[0_20px_50px_rgba(0,0,0,0.06)] lg:grid-cols-12">
              {/* Left Panel: Context, Security & Brand Assurances */}
              <div className="relative flex flex-col justify-between overflow-hidden border-b border-line bg-surface-container-low p-6 lg:col-span-4 lg:border-r lg:border-b-0 lg:p-8">
                {/* Subtle Vector Aura Graphic */}
                <svg
                  className="pointer-events-none absolute -top-16 -right-16 size-48 text-surface-container opacity-50"
                  fill="currentColor"
                  viewBox="0 0 200 200"
                  aria-hidden="true"
                >
                  <circle
                    cx="100"
                    cy="100"
                    fill="none"
                    r="80"
                    stroke="currentColor"
                    strokeDasharray="6 6"
                    strokeWidth="1.5"
                  />
                  <circle
                    cx="100"
                    cy="100"
                    fill="none"
                    r="50"
                    stroke="currentColor"
                    strokeWidth="1"
                  />
                  <circle
                    cx="100"
                    cy="100"
                    fill="currentColor"
                    fillOpacity="0.1"
                    r="20"
                  />
                </svg>

                <div className="relative z-10 my-auto flex flex-1 flex-col justify-center">
                  <h2 className="text-[20px] leading-snug font-bold tracking-tight text-on-surface">
                    Khôi phục tài khoản
                  </h2>
                  <p className="mt-2 text-xs leading-relaxed text-on-surface-variant">
                    Nhập địa chỉ email liên kết với tài khoản NEXUS của bạn để nhận mã xác thực đặt lại mật khẩu an toàn.
                  </p>
                </div>
              </div>

              {/* Right Panel: Password Recovery Form */}
              <div className="p-8 lg:col-span-8 lg:p-12">
                <ForgotPasswordForm
                  onSubmit={handlePasswordRecovery}
                  isSubmitting={isSubmitting}
                  success={successMessage}
                  error={errorMessage}
                />
              </div>
            </div>

            {/* Trust Badges Below Card */}
            <div className="mt-6 flex flex-wrap items-center justify-center gap-6 text-xs text-on-surface-variant">
              <div className="flex items-center gap-2">
                <Icon name="gavel" className="size-4 text-on-surface" />
                <span>Kiểm toán đấu giá trực tuyến minh bạch</span>
              </div>
              <span className="hidden size-1 rounded-full bg-surface-container-highest sm:inline-block" />
              <div className="flex items-center gap-2">
                <Icon name="lock_clock" className="size-4 text-on-surface" />
                <span>Hỗ trợ xác thực hai yếu tố (2FA)</span>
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

export default ForgotPasswordPage
