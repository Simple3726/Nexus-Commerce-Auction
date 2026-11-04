import { cn } from './cn';

export function Card({ className, children, ...props }) {
  return (
    <div
      data-slot="card"
      className={cn(
        'bg-surface-container-lowest text-on-surface border border-line rounded-2xl shadow-xs',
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

