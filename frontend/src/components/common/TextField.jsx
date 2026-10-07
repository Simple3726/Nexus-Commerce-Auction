import Icon from './Icon'

/**
 * Labelled text input with a leading icon, an optional trailing action
 * (e.g. clear / show password) and an optional slot next to the label.
 */
function TextField({
  id,
  label,
  labelAction,
  icon,
  trailing,
  inputRef,
  ...inputProps
}) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between">
        <label htmlFor={id} className="block text-xs font-semibold text-muted">
          {label}
        </label>
        {labelAction}
      </div>
      <div className="relative flex items-center">
        <Icon
          name={icon}
          className="pointer-events-none absolute left-3 size-[18px] text-muted"
        />
        <input
          id={id}
          ref={inputRef}
          className="w-full rounded-lg border border-line bg-surface-container-low py-2.5 pr-10 pl-10 text-sm text-ink transition-all placeholder:text-neutral-400 focus:bg-white focus:ring-2 focus:ring-brand focus:outline-none"
          {...inputProps}
        />
        {trailing}
      </div>
    </div>
  )
}

export default TextField
