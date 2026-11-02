import FormErrorMessage from './FormErrorMessage'

export default function FormField({
  label,
  id,
  required = false,
  optional = false,
  error,
  helperText,
  children,
  className = '',
  labelClassName = '',
}) {
  return (
    <div className={`space-y-1.5 ${className}`}>
      {label && (
        <div className="flex items-center justify-between">
          <label
            htmlFor={id}
            className={`block text-xs font-semibold text-[#222222] tracking-tight ${labelClassName}`}
          >
            {label}
            {required && <span className="text-red-500 ml-1 font-bold">*</span>}
          </label>
          {optional && (
            <span className="text-[11px] text-[#888888] font-normal">Optional</span>
          )}
        </div>
      )}

      {children}

      {error ? (
        <FormErrorMessage error={error} />
      ) : helperText ? (
        <p className="text-[11px] text-[#737373] mt-1 leading-normal">{helperText}</p>
      ) : null}
    </div>
  )
}

