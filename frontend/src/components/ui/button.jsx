import { forwardRef, useRef, useState } from 'react';
import { cn } from './cn';

const BUTTON_VARIANTS = {
  default:
    'bg-primary text-on-primary hover:bg-primary-container active:bg-on-primary-fixed-variant shadow-xs border border-transparent',
  brand:
    'bg-brand text-white hover:bg-brand-hover active:bg-brand-dark shadow-xs border border-transparent',
  outline:
    'bg-surface-container-lowest text-on-surface border border-line hover:bg-surface-container-low hover:border-outline/60 active:bg-surface-container shadow-2xs',
  secondary:
    'bg-surface-container-low text-on-surface border border-surface-container-high hover:bg-surface-container active:bg-surface-container-high',
  soft:
    'bg-brand-light text-primary border border-outline-variant/80 hover:bg-primary-fixed/70 active:bg-primary-fixed',
  success:
    'bg-emerald-50 text-emerald-800 border border-emerald-200 hover:bg-emerald-100 active:bg-emerald-200/70',
  destructive:
    'bg-rose-50 text-rose-700 border border-rose-200 hover:bg-rose-100 hover:border-rose-300 active:bg-rose-200/60',
  ghost:
    'bg-transparent text-secondary hover:text-on-surface hover:bg-surface-container-low border border-transparent',
  link:
    'bg-transparent text-primary hover:text-primary-container underline-offset-4 hover:underline border-0 p-0 h-auto',
};

const BUTTON_SIZES = {
  default: 'h-10 px-4 py-2 text-xs sm:text-sm rounded-xl',
  sm: 'h-9 px-3.5 py-1.5 text-xs rounded-xl',
  xs: 'h-7 px-2.5 py-1 text-[11px] rounded-lg',
  lg: 'h-11 px-6 py-2.5 text-sm rounded-xl',
  icon: 'h-9 w-9 p-0 rounded-xl',
  'icon-xs': 'h-7 w-7 p-0 rounded-lg',
};

export const Button = forwardRef(function Button(
  {
    className,
    variant = 'default',
    size = 'default',
    type = 'button',
    loading = false,
    loadingText,
    preventDoubleClick = true,
    disabled,
    onClick,
    children,
    ...props
  },
  ref
) {
  const inFlightRef = useRef(false);
  const [asyncPending, setAsyncPending] = useState(false);

  const isBusy = Boolean(loading || asyncPending);
  const isDisabled = Boolean(disabled || isBusy);

  const handleClick = (event) => {
    if (isDisabled) {
      event.preventDefault();
      return;
    }
    if (preventDoubleClick && inFlightRef.current) {
      event.preventDefault();
      return;
    }
    if (typeof onClick !== 'function') {
      return;
    }

    const result = onClick(event);
    if (preventDoubleClick && result && typeof result.then === 'function') {
      inFlightRef.current = true;
      setAsyncPending(true);
      Promise.resolve(result).finally(() => {
        inFlightRef.current = false;
        setAsyncPending(false);
      });
    }
  };

  return (
    <button
      ref={ref}
      type={type}
      disabled={isDisabled}
      aria-busy={isBusy ? 'true' : undefined}
      onClick={onClick ? handleClick : undefined}
      data-slot="button"
      className={cn(
        'inline-flex items-center justify-center gap-1.5 font-semibold whitespace-nowrap transition-all duration-150 cursor-pointer select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/25 focus-visible:ring-offset-1 focus-visible:ring-offset-background disabled:opacity-50 disabled:pointer-events-none',
        BUTTON_VARIANTS[variant] || BUTTON_VARIANTS.default,
        BUTTON_SIZES[size] || BUTTON_SIZES.default,
        className
      )}
      {...props}
    >
      {loading && (
        <span
          className="material-symbols-outlined text-[16px] animate-spin shrink-0"
          aria-hidden="true"
        >
          progress_activity
        </span>
      )}
      {loading && loadingText ? <span>{loadingText}</span> : children}
    </button>
  );
});

