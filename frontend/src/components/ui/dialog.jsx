import { useEffect } from 'react';
import { cn } from './cn';

const DIALOG_SIZES = {
  sm: 'max-w-md',
  md: 'max-w-xl',
  lg: 'max-w-3xl',
  xl: 'max-w-5xl',
  '2xl': 'max-w-6xl',
  '3xl': 'max-w-7xl',
};

export function Dialog({ open, onOpenChange, children }) {
  useEffect(() => {
    if (!open) return undefined;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        onOpenChange?.(false);
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [open, onOpenChange]);

  if (!open) return null;

  return (
    <div
      data-slot="dialog-overlay"
      onClick={() => onOpenChange?.(false)}
      className="fixed inset-0 z-[100] flex items-center justify-center p-3 sm:p-5 pt-24 sm:pt-24 pb-8 bg-ink/50 backdrop-blur-xs overflow-y-auto"
    >
      {children}
    </div>
  );
}

export function DialogContent({
  className,
  size = 'md',
  onClose,
  hideCloseButton = false,
  children,
  ...props
}) {
  const hasCustomMaxWidth = typeof className === 'string' && /\bmax-w-/.test(className);

  return (
    <div
      role="dialog"
      aria-modal="true"
      data-slot="dialog-content"
      onClick={(e) => e.stopPropagation()}
      className={cn(
        'relative w-full my-auto bg-surface-container-lowest text-on-surface border border-line rounded-2xl p-5 sm:p-6 shadow-2xl max-h-[82vh] overflow-y-auto overflow-x-hidden custom-scrollbar',
        !hasCustomMaxWidth && (DIALOG_SIZES[size] || DIALOG_SIZES.md),
        className
      )}
      {...props}
    >
      {!hideCloseButton && onClose && (
        <button
          type="button"
          onClick={onClose}
          aria-label="Đóng hộp thoại"
          className="absolute top-4 right-4 w-8 h-8 rounded-xl flex items-center justify-center text-secondary hover:text-on-surface hover:bg-surface-container-low transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/25 z-10"
        >
          <span className="material-symbols-outlined text-[19px]">close</span>
        </button>
      )}
      {children}
    </div>
  );
}

export function DialogHeader({ className, children, ...props }) {
  return (
    <div
      data-slot="dialog-header"
      className={cn('pb-4 pr-8 border-b border-line/80 space-y-1', className)}
      {...props}
    >
      {children}
    </div>
  );
}

export function DialogTitle({ className, children, ...props }) {
  return (
    <h3
      data-slot="dialog-title"
      className={cn('text-base sm:text-lg font-semibold tracking-tight text-on-surface', className)}
      {...props}
    >
      {children}
    </h3>
  );
}

export function DialogDescription({ className, children, ...props }) {
  return (
    <p
      data-slot="dialog-description"
      className={cn('text-xs sm:text-sm text-secondary leading-relaxed', className)}
      {...props}
    >
      {children}
    </p>
  );
}

export function DialogFooter({ className, children, ...props }) {
  return (
    <div
      data-slot="dialog-footer"
      className={cn('flex items-center justify-end gap-2.5 pt-4 mt-2 border-t border-line/80', className)}
      {...props}
    >
      {children}
    </div>
  );
}
