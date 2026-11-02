import { forwardRef } from 'react'
import Icon from '../Icon'

const FormSelect = forwardRef(function FormSelect(
  {
    id,
    name,
    options = [],
    placeholder,
    error,
    disabled = false,
    className = '',
    selectClassName = '',
    children,
    ...props
  },
  ref
) {
  const hasError = Boolean(error)

  return (
    <div className={`relative flex items-center w-full ${className}`}>
      <select
        ref={ref}
        id={id || name}
        name={name}
        disabled={disabled}
        className={`w-full py-2.5 pl-3.5 pr-9 text-xs sm:text-sm bg-[#FAF9F5] rounded-xl transition-all outline-none appearance-none font-sans cursor-pointer ${
          hasError
            ? 'border border-rose-400 bg-rose-50/20 text-rose-950 focus:border-rose-500 focus:ring-1 focus:ring-rose-400'
            : 'border border-[#E5E2DA] text-[#222222] focus:bg-white focus:border-[#E46E2E] focus:ring-1 focus:ring-[#E46E2E]'
        } ${disabled ? 'opacity-60 bg-[#F2EFE9] cursor-not-allowed' : ''} ${selectClassName}`}
        aria-invalid={hasError ? 'true' : 'false'}
        {...props}
      >
        {placeholder && (
          <option value="" disabled>
            {placeholder}
          </option>
        )}
        {children
          ? children
          : options.map((opt) => {
              const val = typeof opt === 'object' ? opt.value : opt
              const label = typeof opt === 'object' ? opt.label : opt
              return (
                <option key={val} value={val}>
                  {label}
                </option>
              )
            })}
      </select>

      <span className="absolute right-3 text-[#888888] pointer-events-none flex items-center">
        <Icon name="expand_more" className="size-4" />
      </span>
    </div>
  )
})

export default FormSelect

