import { cn } from './cn';
import { Button } from './button';

const EMPTY_STATE_VARIANTS = {
  card: 'bg-surface-container-lowest border border-surface-container-high rounded-2xl py-12 sm:py-16 px-4 sm:px-6 shadow-2xs',
  dashed:
    'bg-[#FAFAF8] border border-dashed border-[#E5E5E0] rounded-xl py-6 sm:py-8 px-4 sm:px-5',
  compact: 'py-8 px-4',
  plain: 'py-12 px-4',
};

/**
 * Standardized Empty State primitive across Buyer, Seller, and Admin portals.
 */
export function EmptyState({
  icon = 'inventory_2',
  title = 'Chưa có dữ liệu',
  description,
  actionLabel,
  onAction,
  actionHref,
  actionVariant = 'default',
  secondaryActionLabel,
  onSecondaryAction,
  variant = 'card',
  className,
  iconClassName,
  children,
  ...props
}) {
  return (
    <div
      role="status"
      data-slot="empty-state"
      className={cn(
        'text-center flex flex-col items-center justify-center space-y-2.5',
        EMPTY_STATE_VARIANTS[variant] || EMPTY_STATE_VARIANTS.card,
        className
      )}
      {...props}
    >
      {icon && (
        <span
          className={cn(
            'material-symbols-outlined text-3xl sm:text-4xl text-secondary/80 select-none',
            iconClassName
          )}
          aria-hidden="true"
        >
          {icon}
        </span>
      )}

      {title && (
        <h3 className="text-sm sm:text-base font-bold text-on-surface">
          {title}
        </h3>
      )}

      {description && (
        <p className="text-xs text-secondary max-w-sm mx-auto leading-relaxed">
          {description}
        </p>
      )}

      {children}

      {(actionLabel || secondaryActionLabel) && (
        <div className="pt-1.5 flex flex-wrap items-center justify-center gap-2">
          {secondaryActionLabel && onSecondaryAction && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onSecondaryAction}
            >
              {secondaryActionLabel}
            </Button>
          )}

          {actionLabel &&
            (actionHref && !onAction ? (
              <a
                href={actionHref}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-primary hover:bg-primary-container text-white text-xs font-semibold transition-colors cursor-pointer"
              >
                {actionLabel}
              </a>
            ) : (
              <Button
                type="button"
                variant={actionVariant}
                size="sm"
                onClick={onAction}
              >
                {actionLabel}
              </Button>
            ))}
        </div>
      )}
    </div>
  );
}

export default EmptyState;
