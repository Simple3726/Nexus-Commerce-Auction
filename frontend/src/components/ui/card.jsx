import { cn } from './cn';

const HAS_BG_REGEX = /(?:^|\s)(?:[a-z-]+:)*bg-/;
const HAS_TEXT_COLOR_REGEX =
  /(?:^|\s)(?:[a-z-]+:)*text-(?:white|black|transparent|current|inherit|on-|secondary|tertiary|brand|primary|\[|(?:slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)-)/;
const HAS_BORDER_NONE_REGEX = /(?:^|\s)(?:[a-z-]+:)*border-0(?:\s|$)/;
const HAS_BORDER_COLOR_REGEX =
  /(?:^|\s)(?:[a-z-]+:)*border-(?:transparent|line|white|black|current|\[|(?:slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose|brand|primary|surface)-)/;

export function Card({ className = '', children, ...props }) {
  const hasCustomBg = HAS_BG_REGEX.test(className);
  const hasCustomTextColor = HAS_TEXT_COLOR_REGEX.test(className);
  const hasBorderZero = HAS_BORDER_NONE_REGEX.test(className);
  const hasCustomBorderColor = HAS_BORDER_COLOR_REGEX.test(className);

  return (
    <div
      data-slot="card"
      className={cn(
        !hasCustomBg && 'bg-surface-container-lowest',
        !hasCustomTextColor && 'text-on-surface',
        !hasBorderZero && (hasCustomBorderColor ? 'border' : 'border border-line'),
        'rounded-2xl shadow-xs',
        className
      )}
      {...props}
    >
      {children}
    </div>
  );
}

export function CardHeader({ className, children, ...props }) {
  return (
    <div
      data-slot="card-header"
      className={cn(
        'flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-5 md:p-6 border-b border-line/80',
        className
      )}
      {...props}
    >
      {children}
    </div>
  );
}

export function CardTitle({ className, children, ...props }) {
  return (
    <h2
      data-slot="card-title"
      className={cn(
        'text-base sm:text-lg font-semibold tracking-tight text-on-surface',
        className
      )}
      {...props}
    >
      {children}
    </h2>
  );
}

export function CardDescription({ className, children, ...props }) {
  return (
    <p
      data-slot="card-description"
      className={cn('text-xs sm:text-sm text-secondary mt-0.5 leading-relaxed', className)}
      {...props}
    >
      {children}
    </p>
  );
}

export function CardContent({ className, children, ...props }) {
  return (
    <div data-slot="card-content" className={cn('p-5 md:p-6', className)} {...props}>
      {children}
    </div>
  );
}

export function CardFooter({ className, children, ...props }) {
  return (
    <div
      data-slot="card-footer"
      className={cn(
        'flex items-center justify-between gap-3 px-5 md:px-6 py-4 border-t border-line/80 bg-surface-container-low/45 rounded-b-2xl',
        className
      )}
      {...props}
    >
      {children}
    </div>
  );
}

