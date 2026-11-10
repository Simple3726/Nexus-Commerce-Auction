import { forwardRef } from 'react';
import { cn } from './cn';

export const Label = forwardRef(function Label(
  { className, children, ...props },
  ref
) {
  return (
    <label
      ref={ref}
      data-slot="label"
      className={cn(
        'block text-xs font-semibold text-ink tracking-tight select-none',
        className
      )}
      {...props}
    >
      {children}
    </label>
  );
});

export const Input = forwardRef(function Input(
  { className, type = 'text', error = false, ...props },
  ref
) {
  const hasError = Boolean(error || props['aria-invalid'] === true || props['aria-invalid'] === 'true');
  return (
    <input
      ref={ref}
      type={type}
      data-slot="input"
      className={cn(
        'w-full h-10 rounded-xl border px-3.5 py-2 text-sm text-on-surface placeholder:text-secondary/65 transition-all duration-150 focus:outline-none disabled:opacity-60 disabled:bg-surface-container disabled:cursor-not-allowed read-only:bg-surface-container-low read-only:text-secondary',
        hasError
          ? 'border-rose-400 bg-rose-50/25 focus:bg-surface-container-lowest focus:border-rose-500 focus:ring-2 focus:ring-rose-400/20'
          : 'border-line bg-background hover:border-outline/55 focus:bg-surface-container-lowest focus:border-primary focus:ring-2 focus:ring-primary/15',
        className
      )}
      {...props}
    />
  );
});

export const Textarea = forwardRef(function Textarea(
  { className, error = false, ...props },
  ref
) {
  const hasError = Boolean(error || props['aria-invalid'] === true || props['aria-invalid'] === 'true');
  return (
    <textarea
      ref={ref}
      data-slot="textarea"
      className={cn(
        'w-full rounded-xl border p-3.5 text-sm text-on-surface placeholder:text-secondary/65 transition-all duration-150 focus:outline-none disabled:opacity-60 disabled:bg-surface-container disabled:cursor-not-allowed',
        hasError
          ? 'border-rose-400 bg-rose-50/25 focus:bg-surface-container-lowest focus:border-rose-500 focus:ring-2 focus:ring-rose-400/20'
          : 'border-line bg-background hover:border-outline/55 focus:bg-surface-container-lowest focus:border-primary focus:ring-2 focus:ring-primary/15',
        className
      )}
      {...props}
    />
  );
});

