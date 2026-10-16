import { useState, useMemo } from 'react'
import Icon from '../common/Icon'
import SocialLoginButtons from './SocialLoginButtons'
import NexusLoader from '../loading/NexusLoader'
import { authApi } from '../../api/auth'
import { navigate } from '../../utils/navigation'

function getPasswordStrength(password) {
  if (!password) return { score: 0, label: 'Not entered', color: 'text-gray-400', barColor: 'bg-gray-200' }
  let score = 0
  if (password.length >= 8) score += 1
  if (/[A-Z]/.test(password) && /[a-z]/.test(password)) score += 1
  if (/[0-9]/.test(password) || /[^A-Za-z0-9]/.test(password)) score += 1

  if (score === 1) {
    return { score: 1, label: 'Weak', color: 'text-red-500', barColor: 'bg-red-500' }
  }
  if (score === 2) {
    return { score: 2, label: 'Fair', color: 'text-[#E46E2E]', barColor: 'bg-[#E46E2E]' }
  }
  return { score: 3, label: 'Strong', color: 'text-emerald-600', barColor: 'bg-emerald-500' }
}

function SignUpForm() {
  const [formData, setFormData] = useState({
    fullname: '',
    phone: '',
    email: '',
    password: '',
    confirmPassword: '',
    role: 'buyer',
    terms: false,
  })

  const [isSubmitting, setIsSubmitting] = useState(false)
  const [errorMessage, setErrorMessage] = useState(null)
  const [successMessage, setSuccessMessage] = useState(null)
  const [showPassword, setShowPassword] = useState(false)
  const [showConfirmPassword, setShowConfirmPassword] = useState(false)

  const strength = useMemo(() => getPasswordStrength(formData.password), [formData.password])

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target
    setFormData((prev) => ({
      ...prev,
      [name]: type === 'checkbox' ? checked : value,
    }))
  }

  //Xử lý khi người dùng submit form đăng ký 
  const handleSubmit = async (e) => {
    e.preventDefault()
    setErrorMessage(null)
    setSuccessMessage(null)

    const cleanPhone = formData.phone.trim().replace(/\s+/g, '')
    const phoneRegex = /^(0|\+84)[3|5|7|8|9][0-9]{8}$/
    if (!phoneRegex.test(cleanPhone)) {
      setErrorMessage(
        'Invalid phone number format (e.g., 0912345678 or +84912345678).'
      )
      return
    }

    if (formData.password.length < 8) {
      setErrorMessage('Password must be at least 8 characters long.')
      return
    }

    if (formData.password !== formData.confirmPassword) {
      setErrorMessage('Passwords do not match. Please verify.')
      return
    }

    if (formData.role !== 'buyer' && !formData.terms) {
      setErrorMessage(
        'Please accept the Terms of Service and Privacy Policy to continue.'
      )
      return
    }

    setIsSubmitting(true)

    try {
      const payload = {
        fullName: formData.fullname.trim(),
        email: formData.email.trim().toLowerCase(),
        phone: cleanPhone,
        password: formData.password,
        sellerType: formData.role === 'seller' ? 'INDIVIDUAL' : null,
      }

      await authApi.register(payload)

      // Automatically log in after registration
      const loginResult = await authApi.login({
        identifier: cleanPhone || payload.email,
        password: payload.password,
      })

      if (loginResult?.accessToken) {
        document.cookie = `access_token=${loginResult.accessToken}; path=/; max-age=${loginResult.expiresIn || 3600}; SameSite=Lax`
      }

      setSuccessMessage('Account registered successfully! Redirecting to marketplace...')

      setTimeout(() => {
        window.location.href = '/marketplace'
      }, 1000)
    } catch (err) {
      if (err.code === 'USR_EMAIL_ALREADY_EXISTS') {
        setErrorMessage('This email address is already in use. Please use a different email or log in.')
      } else if (err.code === 'USR_PHONE_ALREADY_EXISTS') {
        setErrorMessage('This phone number is already registered. Please use a different phone number.')
      } else {
        setErrorMessage(err.message || 'Registration failed. Please try again.')
      }
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div className="flex flex-1 flex-col justify-center bg-white p-6 sm:p-8 lg:p-10">
      {/* Title & Subtitle */}
      <div className="mb-6">
        <h1 className="text-2xl font-bold tracking-tight text-[#222222]">
          Create your NEXUS account
        </h1>
        <p className="mt-1 text-sm text-[#434343]">
          Start shopping and participating in live auctions today
        </p>
      </div>

      {/* Social Registration Buttons */}
      <div className="mb-5">
        <SocialLoginButtons />
      </div>

      {/* Divider */}
      <div className="relative mb-5 flex items-center justify-center">
        <div className="w-full border-t border-[#E5E2DA]" />
        <span className="absolute bg-white px-3 text-[11px] font-medium tracking-wider text-[#434343] uppercase">
          or register with email
        </span>
      </div>

      {/* Alert Banners */}
      {errorMessage && (
        <div className="mb-4 flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700">
          <Icon name="error" className="mt-0.5 size-4 shrink-0 text-red-500" />
          <div className="flex-1 font-medium">{errorMessage}</div>
        </div>
      )}

      {successMessage && (
        <div className="mb-4 flex items-start gap-2.5 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-800">
          <Icon name="check_circle" className="mt-0.5 size-4 shrink-0 text-emerald-600" />
          <div className="flex-1 font-medium">{successMessage}</div>
        </div>
      )}

      {/* Form */}
      <form className="space-y-4" onSubmit={handleSubmit}>
        {/* Row 1: Full Name & Phone Number */}
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-[#222222]" htmlFor="fullname">
              Full name
            </label>
            <div className="relative">
              <input
                id="fullname"
                name="fullname"
                type="text"
                required
                value={formData.fullname}
                onChange={handleChange}
                placeholder="John Doe"
                className="w-full rounded-lg border border-[#E5E2DA] bg-white py-2 pr-3 pl-9 text-sm text-[#222222] transition-colors placeholder:text-[#434343]/50 focus:border-[#E46E2E] focus:ring-1 focus:ring-[#E46E2E] focus:outline-none"
              />
              <span className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-[#434343]">
                <Icon name="person" className="size-[18px]" />
              </span>
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-[#222222]" htmlFor="phone">
              Phone number
            </label>
            <div className="relative">
              <input
                id="phone"
                name="phone"
                type="tel"
                required
                value={formData.phone}
                onChange={handleChange}
                placeholder="0912 345 678"
                className="w-full rounded-lg border border-[#E5E2DA] bg-white py-2 pr-3 pl-9 text-sm text-[#222222] transition-colors placeholder:text-[#434343]/50 focus:border-[#E46E2E] focus:ring-1 focus:ring-[#E46E2E] focus:outline-none"
              />
              <span className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-[#434343]">
                <Icon name="call" className="size-[18px]" />
              </span>
            </div>
          </div>
        </div>

        {/* Row 2: Email Address */}
        <div>
          <label className="mb-1.5 block text-xs font-semibold text-[#222222]" htmlFor="email">
            Email address
          </label>
          <div className="relative">
            <input
              id="email"
              name="email"
              type="email"
              required
              value={formData.email}
              onChange={handleChange}
              placeholder="alex@example.com"
              className="w-full rounded-lg border border-[#E5E2DA] bg-white py-2 pr-3 pl-9 text-sm text-[#222222] transition-colors placeholder:text-[#434343]/50 focus:border-[#E46E2E] focus:ring-1 focus:ring-[#E46E2E] focus:outline-none"
            />
            <span className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-[#434343]">
              <Icon name="mail" className="size-[18px]" />
            </span>
          </div>
        </div>

        {/* Row 3: Password with strength bar */}
        <div>
          <label className="mb-1.5 block text-xs font-semibold text-[#222222]" htmlFor="signup-password">
            Password
          </label>
          <div className="relative">
            <input
              id="signup-password"
              name="password"
              type={showPassword ? 'text' : 'password'}
              required
              value={formData.password}
              onChange={handleChange}
              placeholder="Minimum 8 characters"
              className="w-full rounded-lg border border-[#E5E2DA] bg-white py-2 pr-10 pl-9 text-sm text-[#222222] transition-colors placeholder:text-[#434343]/50 focus:border-[#E46E2E] focus:ring-1 focus:ring-[#E46E2E] focus:outline-none"
            />
            <span className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-[#434343]">
              <Icon name="lock" className="size-[18px]" />
            </span>
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              className="absolute top-1/2 right-2.5 -translate-y-1/2 text-[#434343] transition-colors hover:text-[#222222] focus:outline-none"
              aria-label={showPassword ? 'Hide password' : 'Show password'}
            >
              <Icon name={showPassword ? 'visibility_off' : 'visibility'} className="size-[18px]" />
            </button>
          </div>

          {/* Password Strength Meter */}
          <div className="mt-2">
            <div className="mb-1 flex items-center gap-1.5">
              <div
                className={`h-1 flex-1 rounded-full transition-colors ${strength.score >= 1 ? strength.barColor : 'bg-[#E5E2DA]'
                  }`}
              />
              <div
                className={`h-1 flex-1 rounded-full transition-colors ${strength.score >= 2 ? strength.barColor : 'bg-[#E5E2DA]'
                  }`}
              />
              <div
                className={`h-1 flex-1 rounded-full transition-colors ${strength.score >= 3 ? strength.barColor : 'bg-[#E5E2DA]'
                  }`}
              />
            </div>
            <div className="flex items-center justify-between text-[11px] text-[#434343]">
              <span>
                Strength: <span className={`font-semibold ${strength.color}`}>{strength.label}</span>
              </span>
              <span className="text-[10px]">Uppercase, numbers &amp; symbols</span>
            </div>
          </div>
        </div>

        {/* Row 4: Confirm Password */}
        <div>
          <label className="mb-1.5 block text-xs font-semibold text-[#222222]" htmlFor="confirm-password">
            Confirm password
          </label>
          <div className="relative">
            <input
              id="confirm-password"
              name="confirmPassword"
              type={showConfirmPassword ? 'text' : 'password'}
              required
              value={formData.confirmPassword}
              onChange={handleChange}
              placeholder="Re-enter your password"
              className="w-full rounded-lg border border-[#E5E2DA] bg-white py-2 pr-10 pl-9 text-sm text-[#222222] transition-colors placeholder:text-[#434343]/50 focus:border-[#E46E2E] focus:ring-1 focus:ring-[#E46E2E] focus:outline-none"
            />
            <span className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-[#434343]">
              <Icon name="lock_reset" className="size-[18px]" />
            </span>
            <button
              type="button"
              onClick={() => setShowConfirmPassword((prev) => !prev)}
              className="absolute top-1/2 right-2.5 -translate-y-1/2 text-[#434343] transition-colors hover:text-[#222222] focus:outline-none"
              aria-label={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
            >
              <Icon name={showConfirmPassword ? 'visibility_off' : 'visibility'} className="size-[18px]" />
            </button>
          </div>
        </div>

        {/* Row 5: Role Selection */}
        <div>
          <div className="mb-1.5 flex items-center justify-between">
            <label className="block text-xs font-semibold text-[#222222]">
              Primary account role
            </label>
            {formData.role !== 'buyer' ? (
              <span className="text-[11px] font-medium text-[#E46E2E]">
                * Terms acceptance required
              </span>
            ) : (
              <span className="text-[11px] text-[#434343]/60">
                Optional agreement
              </span>
            )}
          </div>
          <div className="grid grid-cols-3 gap-2">
            {[
              { id: 'buyer', label: 'Buyer' },
              { id: 'seller', label: 'Seller' },
              { id: 'admin', label: 'Administrator' },
            ].map((role) => (
              <label key={role.id} className="cursor-pointer">
                <input
                  type="radio"
                  name="role"
                  value={role.id}
                  checked={formData.role === role.id}
                  onChange={handleChange}
                  className="peer sr-only"
                />
                <div className="rounded-lg border border-[#E5E2DA] px-2.5 py-1.5 text-center text-xs font-medium text-[#434343] transition-all peer-checked:border-[#E46E2E] peer-checked:bg-[#E46E2E]/5 peer-checked:text-[#E46E2E]">
                  {role.label}
                </div>
              </label>
            ))}
          </div>
        </div>

        {/* Terms Checkbox */}
        <div className="flex items-start gap-2.5 pt-1">
          <input
            id="terms-agree"
            name="terms"
            type="checkbox"
            required={formData.role !== 'buyer'}
            checked={formData.terms}
            onChange={handleChange}
            className="mt-0.5 cursor-pointer rounded border-[#E5E2DA] text-[#E46E2E] focus:ring-[#E46E2E]"
          />
          <label htmlFor="terms-agree" className="cursor-pointer text-xs leading-snug text-[#434343] select-none">
            I agree to NEXUS's{' '}
            <a href="/terms" className="font-medium text-[#E46E2E] hover:underline">
              Terms of Service
            </a>{' '}
            and{' '}
            <a href="/privacy" className="font-medium text-[#E46E2E] hover:underline">
              Privacy Policy
            </a>
            {formData.role !== 'buyer' ? (
              <span className="ml-1 font-semibold text-[#E46E2E]">* (Required)</span>
            ) : (
              <span className="ml-1 text-[11px] text-[#434343]/60">(Optional)</span>
            )}
          </label>
        </div>

        {/* Primary CTA Button */}
        <button
          type="submit"
          disabled={isSubmitting}
          className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#E46E2E] py-3 px-4 font-semibold text-white shadow-md shadow-[#E46E2E]/20 transition-all duration-150 hover:brightness-105 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60"
        >
          <span>Create Account</span>
          <Icon name="arrow_forward" className="size-[18px]" />
        </button>
      </form>

      {/* Fullscreen Nexus Brand Loader during registration & auto-login */}
      {isSubmitting && (
        <NexusLoader fullScreen text="Creating your account & logging in..." />
      )}

      {/* Login Link */}
      <p className="mt-5 text-center text-xs text-[#434343]">
        Already have an account?{' '}
        <a
          href="/login"
          onClick={(e) => {
            e.preventDefault()
            navigate('/login')
          }}
          className="font-semibold text-[#E46E2E] hover:underline"
        >
          Log in here
        </a>
      </p>
    </div>
  )
}

export default SignUpForm
