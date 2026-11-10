import Icon from '../Icon'

export default function FormErrorMessage({ error, className = '' }) {
  if (!error) return null

  // error can be string, or react-hook-form error object { message: '...' }
  const message = typeof error === 'string' ? error : error?.message

  if (!message) return null

  return (
    <div
      role="alert"
      className={`flex items-center gap-1.5 text-[11px] sm:text-xs text-rose-600 font-medium mt-1 animate-in fade-in duration-150 ${className}`}
    >
      <Icon name="error" className="size-3.5 shrink-0 text-rose-500" />
      <span className="leading-tight">{message}</span>
    </div>
  )
}

