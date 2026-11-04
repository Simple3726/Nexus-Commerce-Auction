import { forwardRef, useState } from 'react'
import Icon from '../Icon'

const FormInput = forwardRef(function FormInput(
  {
    id,
    name,
    type = 'text',
    placeholder,
    error,
    disabled = false,
    icon,
    prefix,
    suffix,
    className = '',
    inputClassName = '',
    ...props
  },
  ref
) {
  const [showPassword, setShowPassword] = useState(false)
  const isPassword = type === 'password'
  const computedType = isPassword ? (showPassword ? 'text' : 'password') : type

  const hasError = Boolean(error)

  return (
    <div className={`relative flex items-center w-full ${className}`}>
      {/* Leading icon or prefix */}
      {icon && (
        <span className="absolute left-3.5 text-[#888888] pointer-events-none flex items-center justify-center">
          <Icon name={icon} className="size-4" />
        </span>
      )}
      {prefix && (
        <span className="absolute left-3.5 text-xs font-semibold text-[#737373] pointer-events-none select-none">
          {prefix}
        </span>
      )}

      <input
        ref={ref}
        id={id || name}
        name={name}
        type={computedType}
        placeholder={placeholder}
        disabled={disabled}
        className={`w-full py-2.5 text-xs sm:text-sm bg-[#FAF9F5] rounded-xl transition-all outline-none font-sans ${
          icon ? 'pl-9' : prefix ? 'pl-11' : 'pl-3.5'
        } ${
          isPassword || suffix ? 'pr-10' : 'pr-3.5'
        } ${
          hasError
            ? 'border border-rose-400 bg-rose-50/20 text-rose-950 placeholder:text-rose-300 focus:border-rose-500 focus:ring-1 focus:ring-rose-400'
            : 'border border-[#E5E2DA] text-[#222222] placeholder:text-[#999999] focus:bg-white focus:border-[#E46E2E] focus:ring-1 focus:ring-[#E46E2E]'
        } ${disabled ? 'opacity-60 bg-[#F2EFE9] cursor-not-allowed select-none' : ''} ${inputClassName}`}
        aria-invalid={hasError ? 'true' : 'false'}
        {...props}
      />

      {/* Password toggle button */}
      {isPassword && !disabled && (
        <button
          type="button"
          onClick={() => setShowPassword((prev) => !prev)}
          className="absolute right-3 p-1 text-[#888888] hover:text-[#222222] transition-colors cursor-pointer rounded-lg hover:bg-neutral-100"
          title={showPassword ? 'Hide password' : 'Show password'}
          aria-label={showPassword ? 'Hide password' : 'Show password'}
        >
          <Icon name={showPassword ? 'visibility_off' : 'visibility'} className="size-4" />
        </button>
      )}

      {/* Trailing suffix */}
      {suffix && !isPassword && (
        <span className="absolute right-3.5 text-xs font-semibold text-[#888888] pointer-events-none select-none">
          {suffix}
        </span>
      )}
    </div>
  )
})

export default FormInput

