import { useState, useMemo } from 'react'
import Icon from '../common/Icon'
import SocialLoginButtons from './SocialLoginButtons'

function getPasswordStrength(password) {
  if (!password) return { score: 0, label: 'Chưa nhập', color: 'text-gray-400', barColor: 'bg-gray-200' }
  let score = 0
  if (password.length >= 8) score += 1
  if (/[A-Z]/.test(password) && /[a-z]/.test(password)) score += 1
  if (/[0-9]/.test(password) || /[^A-Za-z0-9]/.test(password)) score += 1

  if (score === 1) {
    return { score: 1, label: 'Yếu', color: 'text-red-500', barColor: 'bg-red-500' }
  }
  if (score === 2) {
    return { score: 2, label: 'Trung bình', color: 'text-[#E46E2E]', barColor: 'bg-[#E46E2E]' }
  }
  return { score: 3, label: 'Mạnh', color: 'text-emerald-600', barColor: 'bg-emerald-500' }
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

  const handleSubmit = (e) => {
    e.preventDefault()
  }

  return (
    <div className="flex flex-1 flex-col justify-center bg-white p-6 sm:p-8 lg:p-10">
      {/* Title & Subtitle */}
      <div className="mb-6">
        <h1 className="text-2xl font-bold tracking-tight text-[#222222]">
          Tạo tài khoản NEXUS
        </h1>
        <p className="mt-1 text-sm text-[#434343]">
          Bắt đầu mua sắm &amp; tham gia các phiên đấu giá trực tiếp ngay hôm nay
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
          hoặc đăng ký bằng email
        </span>
      </div>

      {/* Form */}
      <form className="space-y-4" onSubmit={handleSubmit}>
        {/* Row 1: Full Name & Phone Number */}
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-[#222222]" htmlFor="fullname">
              Họ và tên
            </label>
            <div className="relative">
              <input
                id="fullname"
                name="fullname"
                type="text"
                required
                value={formData.fullname}
                onChange={handleChange}
                placeholder="Nguyễn Văn A"
                className="w-full rounded-lg border border-[#E5E2DA] bg-white py-2 pr-3 pl-9 text-sm text-[#222222] transition-colors placeholder:text-[#434343]/50 focus:border-[#E46E2E] focus:ring-1 focus:ring-[#E46E2E] focus:outline-none"
              />
              <span className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-[#434343]">
                <Icon name="person" className="size-[18px]" />
              </span>
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-[#222222]" htmlFor="phone">
              Số điện thoại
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
            Địa chỉ Email
          </label>
          <div className="relative">
            <input
              id="email"
              name="email"
              type="email"
              required
              value={formData.email}
              onChange={handleChange}
              placeholder="example@domain.com"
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
            Mật khẩu
          </label>
          <div className="relative">
            <input
              id="signup-password"
              name="password"
              type={showPassword ? 'text' : 'password'}
              required
              value={formData.password}
              onChange={handleChange}
              placeholder="Tối thiểu 8 ký tự"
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
                className={`h-1 flex-1 rounded-full transition-colors ${
                  strength.score >= 1 ? strength.barColor : 'bg-[#E5E2DA]'
                }`}
              />
              <div
                className={`h-1 flex-1 rounded-full transition-colors ${
                  strength.score >= 2 ? strength.barColor : 'bg-[#E5E2DA]'
                }`}
              />
              <div
                className={`h-1 flex-1 rounded-full transition-colors ${
                  strength.score >= 3 ? strength.barColor : 'bg-[#E5E2DA]'
                }`}
              />
            </div>
            <div className="flex items-center justify-between text-[11px] text-[#434343]">
              <span>
                Độ mạnh: <span className={`font-semibold ${strength.color}`}>{strength.label}</span>
              </span>
              <span className="text-[10px]">Chứa chữ hoa, số &amp; ký tự đặc biệt</span>
            </div>
          </div>
        </div>

        {/* Row 4: Confirm Password */}
        <div>
          <label className="mb-1.5 block text-xs font-semibold text-[#222222]" htmlFor="confirm-password">
            Xác nhận mật khẩu
          </label>
          <div className="relative">
            <input
              id="confirm-password"
              name="confirmPassword"
              type={showConfirmPassword ? 'text' : 'password'}
              required
              value={formData.confirmPassword}
              onChange={handleChange}
              placeholder="Nhập lại mật khẩu"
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

        {/* Row 5: Role Interest */}
        <div>
          <div className="mb-1.5 flex items-center justify-between">
            <label className="block text-xs font-semibold text-[#222222]">
              Vai trò quan tâm chính
            </label>
            {formData.role !== 'buyer' ? (
              <span className="text-[11px] font-medium text-[#E46E2E]">
                * Yêu cầu xác nhận điều khoản
              </span>
            ) : (
              <span className="text-[11px] text-[#434343]/60">
                Không bắt buộc điều khoản
              </span>
            )}
          </div>
          <div className="grid grid-cols-3 gap-2">
            {[
              { id: 'buyer', label: 'Người mua' },
              { id: 'seller', label: 'Người bán' },
              { id: 'admin', label: 'Người quản trị' },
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
            Tôi đồng ý với{' '}
            <a href="/terms" className="font-medium text-[#E46E2E] hover:underline">
              Điều khoản dịch vụ
            </a>{' '}
            và{' '}
            <a href="/privacy" className="font-medium text-[#E46E2E] hover:underline">
              Chính sách quyền riêng tư
            </a>{' '}
            của NEXUS
            {formData.role !== 'buyer' ? (
              <span className="ml-1 font-semibold text-[#E46E2E]">* (Bắt buộc)</span>
            ) : (
              <span className="ml-1 text-[11px] text-[#434343]/60">(Tùy chọn)</span>
            )}
          </label>
        </div>

        {/* Primary CTA Button */}
        <button
          type="submit"
          className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#E46E2E] py-3 px-4 font-semibold text-white shadow-md shadow-[#E46E2E]/20 transition-all duration-150 hover:brightness-105 active:scale-[0.99]"
        >
          <span>Đăng Ký Tài Khoản</span>
          <Icon name="arrow_forward" className="size-[18px]" />
        </button>
      </form>

      {/* Login Link */}
      <p className="mt-5 text-center text-xs text-[#434343]">
        Đã có tài khoản?{' '}
        <a href="/login" className="font-semibold text-[#E46E2E] hover:underline">
          Đăng nhập ngay
        </a>
      </p>
    </div>
  )
}

export default SignUpForm
