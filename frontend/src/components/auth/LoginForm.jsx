import { useRef, useState } from 'react'
import Icon from '../common/Icon'
import TextField from '../common/TextField'
import SocialLoginButtons from './SocialLoginButtons'
import { navigate } from '../../utils/navigation'

const ICON_BUTTON_CLASS =
  'absolute right-3 p-1 text-muted transition-colors hover:text-ink'

/**
 * Login form. Pass `onSubmit({ email, password, remember })`, `isSubmitting`,
 * and optional `error` message.
 */
function LoginForm({
  onSubmit = () => { },
  isSubmitting = false,
  error = null,
}) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [remember, setRemember] = useState(true)
  const emailRef = useRef(null)

  const handleSubmit = (event) => {
    event.preventDefault()
    if (isSubmitting) return
    const trimmedIdentifier = email.trim()
    const trimmedPassword = password.trim()
    onSubmit({ identifier: trimmedIdentifier, email: trimmedIdentifier, password: trimmedPassword, remember })
  }

  const clearEmail = () => {
    setEmail('')
    emailRef.current?.focus()
  }

  return (
    <div className="mx-auto w-full max-w-md space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-ink">
          Log in to your account
        </h1>
        <p className="mt-1.5 text-sm text-muted">
          Access your direct purchases, live auction bids, and watchlist
        </p>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-600">
          {error}
        </div>
      )}

      {/* Dev / Quick Demo Fill Buttons */}
      <div className="rounded-xl border border-amber-200/90 bg-amber-50/70 p-3.5 text-xs shadow-xs">
        <p className="mb-2 flex items-center gap-1.5 font-semibold text-amber-950">
          <Icon name="bolt" className="size-4 text-amber-600" />
          <span>Tài khoản Demo (Không cần bật backend):</span>
        </p>
        <div className="grid grid-cols-3 gap-2">
          <button
            type="button"
            onClick={() => {
              setEmail('seller@nexus.com')
              setPassword('Seller@123')
            }}
            className="flex flex-col items-center justify-center rounded-lg border border-amber-200 bg-white p-2 text-center transition hover:bg-amber-100/70 active:scale-95"
          >
            <span className="font-semibold text-amber-900">Seller</span>
            <span className="text-[10px] text-muted truncate max-w-full">seller@nexus.com</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setEmail('buyer@nexus.com')
              setPassword('Buyer@123')
            }}
            className="flex flex-col items-center justify-center rounded-lg border border-amber-200 bg-white p-2 text-center transition hover:bg-amber-100/70 active:scale-95"
          >
            <span className="font-semibold text-amber-900">Buyer</span>
            <span className="text-[10px] text-muted truncate max-w-full">buyer@nexus.com</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setEmail('admin@nexus.com')
              setPassword('Admin@123')
            }}
            className="flex flex-col items-center justify-center rounded-lg border border-amber-200 bg-white p-2 text-center transition hover:bg-amber-100/70 active:scale-95"
          >
            <span className="font-semibold text-amber-900">Admin</span>
            <span className="text-[10px] text-muted truncate max-w-full">admin@nexus.com</span>
          </button>
        </div>
      </div>

      <SocialLoginButtons />

      <div className="relative flex items-center justify-center">
        <div className="h-px w-full bg-surface-container-high" />
        <span className="absolute bg-white px-3 text-xs text-muted">
          or sign in with email
        </span>
      </div>

      <form className="space-y-4" onSubmit={handleSubmit}>
        <TextField
          id="identifier"
          type="text"
          label="Email or Phone Number"
          icon="mail"
          placeholder="name@example.com or 0912 345 678"
          autoComplete="username"
          required
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          inputRef={emailRef}
          trailing={
            email && (
              <button
                type="button"
                title="Clear input"
                aria-label="Clear identifier"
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
          label="Password"
          icon="lock"
          placeholder="Enter your security password"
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
              Forgot password?
            </a>
          }
          trailing={
            <button
              type="button"
              title="Toggle password visibility"
              aria-label={showPassword ? 'Hide password' : 'Show password'}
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
            <span className="text-xs text-muted">Remember me</span>
          </label>
          <span className="flex items-center gap-1 text-[11px] font-medium text-muted">
            <Icon name="shield" className="size-3.5 text-emerald-600" />
            2FA Ready
          </span>
        </div>

        <div className="pt-2">
          <button
            type="submit"
            disabled={isSubmitting}
            className="flex w-full items-center justify-center gap-2 overflow-hidden rounded-lg bg-brand px-5 py-3 text-sm font-semibold text-white shadow-md transition-all duration-300 hover:shadow-lg hover:brightness-95 disabled:cursor-not-allowed disabled:opacity-95"
          >
            <span>Sign In to NEXUS</span>
            <Icon name="arrow_forward" className="size-[18px]" />
          </button>
        </div>
      </form>

      <div className="flex items-center justify-center gap-2 rounded-lg border border-line bg-surface-container-low px-4 py-2.5 text-center">
        <Icon name="lock" className="size-4 text-muted" />
        <span className="text-xs text-muted">
          Protected by NEXUS Escrow &amp; 256-bit encryption
        </span>
      </div>

      <p className="pt-1 text-center text-xs text-muted">
        Don&apos;t have an account?
        <a
          href="/register"
          onClick={(e) => {
            e.preventDefault()
            navigate('/signup')
          }}
          className="ml-1 font-semibold text-brand hover:underline"
        >
          Sign up for free
        </a>
      </p>
    </div>
  )
}

export default LoginForm
