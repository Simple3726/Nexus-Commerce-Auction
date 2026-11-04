import { createContext, useContext } from 'react';
import { cn } from './cn';

const TabsContext = createContext({
  value: '',
  onValueChange: () => {},
});

export function Tabs({ value, onValueChange, className, children, ...props }) {
  return (
    <TabsContext.Provider value={{ value, onValueChange }}>
      <div data-slot="tabs" className={cn('w-full', className)} {...props}>
        {children}
      </div>
    </TabsContext.Provider>
  );
}

export function TabsList({ className, children, ...props }) {
  return (
    <div
      data-slot="tabs-list"
      className={cn(
        'inline-flex items-center gap-1.5 rounded-2xl bg-surface-container-low/95 border border-line p-1.5 overflow-x-auto max-w-full scrollbar-none',
        className
      )}
      {...props}
    >
      {children}
    </div>
  );
}

export function TabsTrigger({
  value: tabValue,
  className,
  children,
  onClick,
  ...props
}) {
  const { value, onValueChange } = useContext(TabsContext);
  const isActive = value === tabValue;

  return (
    <button
      type="button"
      data-slot="tabs-trigger"
      data-state={isActive ? 'active' : 'inactive'}
      aria-pressed={isActive}
      onClick={(e) => {
        onValueChange?.(tabValue);
        onClick?.(e);
      }}
      className={cn(
        'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-xl px-3.5 py-2 text-xs sm:text-sm transition-all duration-150 cursor-pointer select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/25',
        isActive
          ? 'bg-surface-container-lowest text-primary font-semibold shadow-xs border border-line/90'
          : 'text-secondary hover:text-on-surface hover:bg-surface-container/65 border border-transparent font-medium',
        className
      )}
      {...props}
    >
      {children}
    </button>
  );
}

export function TabsContent({ value: tabValue, className, children, ...props }) {
  const { value } = useContext(TabsContext);
  if (value !== tabValue) return null;

  return (
    <div
      data-slot="tabs-content"
      data-state="active"
      className={cn('mt-6 focus-visible:outline-none', className)}
      {...props}
    >
      {children}
    </div>
  );
}

