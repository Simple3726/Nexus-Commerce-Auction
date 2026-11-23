import { useRef, useState } from 'react'
import Icon from '../common/Icon'
import TextField from '../common/TextField'
import SocialLoginButtons from './SocialLoginButtons'
import { Button } from '../ui'
import { navigate } from '../../utils/navigation'

const ICON_BUTTON_CLASS =
  'absolute right-3 p-1 text-muted transition-colors hover:text-ink rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand'

/**
 * Login form. Pass `onSubmit({ email, password, remember })`, `isSubmitting`,
 * and optional `error` message.
 */
function LoginForm({
  onSubmit = () => {},
  isSubmitting = false,
  error = null,
}) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [remember, setRemember] = useState(true)
  const emailRef = useRef(null)
  const submitLockRef = useRef(false)

  const handleSubmit = async (event) => {
    event.preventDefault()
    if (isSubmitting || submitLockRef.current) return
    submitLockRef.current = true
    try {
      const trimmedIdentifier = email.trim()
      const trimmedPassword = password.trim()
      await onSubmit({
        identifier: trimmedIdentifier,
        email: trimmedIdentifier,
        password: trimmedPassword,
        remember,
      })
    } finally {
      submitLockRef.current = false
    }
  }

  const clearEmail = () => {
    setEmail('')
    emailRef.current?.focus()
  }

  return (
    <div className="mx-auto w-full max-w-md space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-ink">
          Đăng nhập tài khoản
        </h1>
        <p className="mt-1.5 text-sm text-muted">
          Truy cập đơn mua ngay, phiên đấu giá trực tuyến và danh sách theo dõi của bạn
        </p>
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 p-3.5 text-xs font-medium text-red-700"
        >
          <Icon name="error" className="mt-0.5 size-4 shrink-0 text-red-600" />
          <span>{error}</span>
        </div>
      )}

      <SocialLoginButtons />

      <div className="relative flex items-center justify-center">
        <div className="h-px w-full bg-surface-container-high" />
        <span className="absolute bg-white px-3 text-xs text-muted">
          hoặc đăng nhập bằng email
        </span>
      </div>

      <form className="space-y-4" onSubmit={handleSubmit}>
        <TextField
          id="identifier"
          type="text"
          label="Email hoặc Số điện thoại"
          icon="mail"
          placeholder="ten@email.com hoặc 0912 345 678"
          autoComplete="username"
          required
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          inputRef={emailRef}
          trailing={
            email && (
              <button
                type="button"
                title="Xóa nội dung"
                aria-label="Xóa thông tin đăng nhập"
                onClick={clearEmail}
                className={ICON_BUTTON_CLASS}
              >
                <Icon name="close" className="size-4" />
              </button>
            )
          }
        />

        <TextField
          id="password"
          type={showPassword ? 'text' : 'password'}
          label="Mật khẩu"
          icon="lock"
          placeholder="Nhập mật khẩu bảo mật của bạn"
          autoComplete="current-password"
          required
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          labelAction={
            <a
              href="/forgot-password"
              onClick={(e) => {
                e.preventDefault()
                navigate('/forgot-password')
              }}
              className="text-xs font-medium text-brand hover:underline"
            >
              Quên mật khẩu?
            </a>
          }
          trailing={
            <button
              type="button"
              title="Ẩn/hiện mật khẩu"
              aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
              onClick={() => setShowPassword((visible) => !visible)}
              className={ICON_BUTTON_CLASS}
            >
              <Icon
                name={showPassword ? 'visibility_off' : 'visibility'}
                className="size-[18px]"
              />
            </button>
          }
        />

        <div className="flex items-center justify-between pt-1">
          <label className="flex cursor-pointer items-center gap-2 select-none">
            <input
              type="checkbox"
              checked={remember}
              onChange={(event) => setRemember(event.target.checked)}
              className="size-4 cursor-pointer rounded accent-brand"
            />
            <span className="text-xs text-muted">Ghi nhớ đăng nhập</span>
          </label>
          <span className="flex items-center gap-1 text-[11px] font-medium text-muted">
            <Icon name="shield" className="size-3.5 text-emerald-600" />
            Bảo mật 2FA
          </span>
        </div>

        <div className="pt-2">
          <Button
            type="submit"
            variant="brand"
            disabled={isSubmitting}
            className="h-auto w-full gap-2 rounded-lg px-5 py-3 text-sm font-semibold shadow-md transition-all duration-300 hover:shadow-lg"
          >
            <span>Đăng nhập vào NEXUS</span>
            <Icon name="arrow_forward" className="size-[18px]" aria-hidden="true" />
          </Button>
        </div>
      </form>


      <p className="pt-1 text-center text-xs text-muted">
        Bạn chưa có tài khoản?
        <a
          href="/register"
          onClick={(e) => {
            e.preventDefault()
            navigate('/signup')
          }}
          className="ml-1 font-semibold text-brand hover:underline"
        >
          Đăng ký miễn phí
        </a>
      </p>
    </div>
  )
}

export default LoginForm
