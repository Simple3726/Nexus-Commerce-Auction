import { useState } from 'react'
import VerifyEmailForm from '../../components/auth/VerifyEmailForm'
import Icon from '../../components/common/Icon'
import NexusLoader from '../../components/loading/NexusLoader'
import { authApi } from '../../api/auth'
import { getOtpExpiresAt, markOtpSent } from '../../utils/otp'

function VerifyEmailPage() {
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [successMessage, setSuccessMessage] = useState(null)
  const [errorMessage, setErrorMessage] = useState(null)

  // Retrieve email from URL query or session storage if navigated from signup/forgot-password
  const getResolvedEmail = () => {
    const params = new URLSearchParams(window.location.search)
    return (
      params.get('email') ||
      sessionStorage.getItem('pending_verification_email') ||
      'tai-khoan@nexus.vn'
    )
  }

  const [currentEmail, setCurrentEmail] = useState(getResolvedEmail)

  // Absolute OTP expiry (ms). Falls back to a fresh 15-minute window when the
  // page is opened directly without going through Forgot Password.
  const [otpExpiresAt, setOtpExpiresAt] = useState(() => getOtpExpiresAt() ?? markOtpSent())

  const handleVerify = ({ code }) => {
    if (Date.now() >= otpExpiresAt) {
      setSuccessMessage(null)
      setErrorMessage('Mã xác thực này đã hết hạn. Vui lòng yêu cầu gửi mã mới.')
      return
    }

    setIsSubmitting(true)
    setErrorMessage(null)
    setSuccessMessage(null)

    // Store verified code and email into session storage
    sessionStorage.setItem('pending_verification_email', currentEmail)
    sessionStorage.setItem('pending_verification_code', code)

    setTimeout(() => {
      setIsSubmitting(false)
      setSuccessMessage('Đã nhận mã xác thực! Đang chuyển đến bước đặt mật khẩu mới...')
      setTimeout(() => {
        const nextUrl = `/reset-password?email=${encodeURIComponent(currentEmail)}&code=${encodeURIComponent(code)}`
        if (window.nexusNavigate) {
          window.nexusNavigate(nextUrl)
        } else {
          window.location.assign(nextUrl)
        }
      }, 700)
    }, 400)
  }

  const handleResend = async () => {
    setErrorMessage(null)
    try {
      await authApi.forgotPassword({ email: currentEmail })
      setOtpExpiresAt(markOtpSent())
      setSuccessMessage(`Mã xác thực 6 chữ số mới đã được gửi tới ${currentEmail}.`)
      setTimeout(() => setSuccessMessage(null), 4000)
    } catch (err) {
      setErrorMessage(err.message || 'Không thể gửi lại mã xác thực. Vui lòng thử lại.')
    }
  }

  const handleChangeEmail = async () => {
    let updated = null
    if (window.nexusPrompt) {
      updated = await window.nexusPrompt({
        title: 'Thay đổi Email nhận mã',
        message: 'Nhập địa chỉ email mới để nhận mã xác thực:',
        defaultValue: currentEmail,
        placeholder: 'ban@email.com',
        confirmText: 'Cập nhật Email',
        required: true,
      })
    } else if (typeof window !== 'undefined' && window.prompt) {
      updated = window.prompt('Nhập địa chỉ email mới:', currentEmail)
    }
    if (updated && updated.includes('@')) {
      const cleanEmail = updated.trim().toLowerCase()
      setCurrentEmail(cleanEmail)
      sessionStorage.setItem('pending_verification_email', cleanEmail)
      setSuccessMessage(`Đã cập nhật email nhận mã thành ${cleanEmail}.`)
      setTimeout(() => setSuccessMessage(null), 3000)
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
        <div className="mx-auto w-full max-w-5xl">
          <div className="flex w-full flex-col overflow-hidden rounded-3xl bg-white shadow-xl md:flex-row">
            {/* Left Column: Context & Security */}
            <div className="relative flex flex-col justify-between overflow-hidden bg-surface-container-low p-8 md:w-5/12 lg:p-10">
              <div className="pointer-events-none absolute -top-16 -right-16 size-52 rounded-full bg-secondary-container/40 blur-2xl" />

              <div className="relative z-10 my-auto flex flex-col justify-center">
                <h1 className="text-2xl leading-tight font-bold tracking-tight text-on-surface lg:text-[26px]">
                  Xác thực tài khoản
                </h1>
                <p className="mt-3 text-sm leading-relaxed text-on-surface-variant">
                  Vui lòng nhập mã xác thực gồm 6 chữ số đã được gửi tới địa chỉ email đăng ký của bạn để xác minh danh tính và đặt lại mật khẩu an toàn.
                </p>
              </div>
            </div>

            {/* Right Column: Interactive 6-digit OTP Form */}
            <div className="flex flex-col justify-between bg-white p-8 md:w-7/12 lg:p-10">
              <VerifyEmailForm
                email={currentEmail}
                expiresAt={otpExpiresAt}
                onSubmit={handleVerify}
                onResend={handleResend}
                onChangeEmail={handleChangeEmail}
                isSubmitting={isSubmitting}
                error={errorMessage}
                success={successMessage}
              />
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

export default VerifyEmailPage
