import { cn } from './cn';

const BADGE_VARIANTS = {
  default: 'bg-primary text-on-primary border-transparent',
  warm: 'bg-brand-light text-on-primary-fixed-variant border-outline-variant/80',
  secondary: 'bg-surface-container-low text-on-surface-variant border-line',
  outline: 'bg-surface-container-lowest text-on-surface border-line',
  success: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  warning: 'bg-amber-50 text-amber-900 border-amber-200/90',
  destructive: 'bg-rose-50 text-rose-700 border-rose-200',
};

export function Badge({
  className,
  variant = 'secondary',
  children,
  ...props
}) {
  return (
    <span
      data-slot="badge"
      className={cn(
        'inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold tracking-tight transition-colors shrink-0',
        BADGE_VARIANTS[variant] || BADGE_VARIANTS.secondary,
        className
      )}
      {...props}
    >
      {children}
    </span>
  );
}

