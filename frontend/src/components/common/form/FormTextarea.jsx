import { forwardRef } from 'react'

const FormTextarea = forwardRef(function FormTextarea(
  {
    id,
    name,
    rows = 3,
    placeholder,
    error,
    disabled = false,
    maxLength,
    showCount = false,
    value,
    className = '',
    textareaClassName = '',
    ...props
  },
  ref
) {
  const hasError = Boolean(error)
  const currentLength =
    typeof value === 'string'
      ? value.length
      : typeof props.defaultValue === 'string'
      ? props.defaultValue.length
      : 0

  return (
    <div className={`relative w-full ${className}`}>
      <textarea
        ref={ref}
        id={id || name}
        name={name}
        rows={rows}
        placeholder={placeholder}
        disabled={disabled}
        maxLength={maxLength}
        value={value}
        className={`w-full p-3.5 text-xs sm:text-sm bg-[#FAF9F5] rounded-xl transition-all outline-none font-sans resize-y ${
          hasError
            ? 'border border-rose-400 bg-rose-50/20 text-rose-950 placeholder:text-rose-300 focus:border-rose-500 focus:ring-1 focus:ring-rose-400'
            : 'border border-[#E5E2DA] text-[#222222] placeholder:text-[#999999] focus:bg-white focus:border-[#E46E2E] focus:ring-1 focus:ring-[#E46E2E]'
        } ${disabled ? 'opacity-60 bg-[#F2EFE9] cursor-not-allowed select-none' : ''} ${textareaClassName}`}
        aria-invalid={hasError ? 'true' : 'false'}
        {...props}
      />

      {showCount && maxLength && (
        <div className="text-[10px] text-[#888888] text-right mt-0.5">
          {`${currentLength} / ${maxLength}`}
        </div>
      )}
    </div>
  )
})

export default FormTextarea

