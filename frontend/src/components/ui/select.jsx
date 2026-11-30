import { useState, useRef, useEffect, useMemo, useId } from 'react';
import { cn } from './cn';

function normalizeSearchText(str = '') {
  return String(str)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .trim();
}

export function Select({
  id,
  name,
  value = '',
  onChange,
  onValueChange,
  onBlur,
  options = [],
  placeholder = 'Chọn một tùy chọn...',
  searchPlaceholder = 'Tìm kiếm nhanh...',
  emptyMessage = 'Không tìm thấy kết quả phù hợp',
  searchable,
  allowClear = false,
  disabled = false,
  loading = false,
  error = false,
  icon = null,
  size = 'default',
  ariaLabel,
  ariaInvalid,
  className,
  triggerClassName,
  contentClassName,
  side = 'auto',
  allowCustomInput = false,
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [openUpward, setOpenUpward] = useState(side === 'top');
  const [alignRight, setAlignRight] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [highlightedIndex, setHighlightedIndex] = useState(-1);

  const reactId = useId();
  const listboxId = id ? `${id}-listbox` : `select-listbox-${reactId}`;

  const containerRef = useRef(null);
  const searchInputRef = useRef(null);
  const listRef = useRef(null);

  const normalizedOptions = useMemo(
    () =>
      options.map((opt) =>
        typeof opt === 'object' && opt !== null
          ? {
              value: String(opt.value ?? ''),
              label: String(opt.label ?? opt.value ?? ''),
              badge: opt.badge || null,
              description: opt.description || null,
              disabled: Boolean(opt.disabled),
            }
          : {
              value: String(opt),
              label: String(opt),
              badge: null,
              description: null,
              disabled: false,
            }
      ),
    [options]
  );

  const stringValue = value === null || value === undefined ? '' : String(value);
  const selectedOption = useMemo(
    () => normalizedOptions.find((o) => o.value === stringValue) || null,
    [normalizedOptions, stringValue]
  );

  const isSearchEnabled =
    searchable !== undefined ? Boolean(searchable) : normalizedOptions.length >= 10;

  const filteredOptions = useMemo(() => {
    const q = normalizeSearchText(searchQuery);
    if (!q) return normalizedOptions;
    return normalizedOptions.filter((opt) => {
      const target = normalizeSearchText(
        `${opt.label} ${opt.badge || ''} ${opt.description || ''} ${opt.value}`
      );
      return target.includes(q);
    });
  }, [normalizedOptions, searchQuery]);

  const hasError = Boolean(error || ariaInvalid === true || ariaInvalid === 'true');

  const closeMenu = (shouldTriggerBlur = false) => {
    setIsOpen(false);
    setSearchQuery('');
    setHighlightedIndex(-1);
    if (shouldTriggerBlur) {
      onBlur?.();
    }
  };

  const openMenu = () => {
    if (disabled) return;
    if (typeof window !== 'undefined' && containerRef.current) {
      const rect = containerRef.current.getBoundingClientRect();
      const vw = window.innerWidth || document.documentElement.clientWidth || 0;
      setAlignRight(vw > 0 && rect.left + 320 > vw && rect.right > 240);

      if (side === 'top') {
        setOpenUpward(true);
      } else if (side === 'bottom') {
        setOpenUpward(false);
      } else {
        let boundTop = 0;
        let boundBottom = window.innerHeight || document.documentElement.clientHeight || 0;
        let parent = containerRef.current.parentElement;
        while (parent && parent !== document.body) {
          const style = window.getComputedStyle(parent);
          if (/(auto|scroll|hidden|clip)/.test(style.overflowY || style.overflow || '')) {
            const pRect = parent.getBoundingClientRect();
            boundTop = Math.max(boundTop, pRect.top);
            boundBottom = Math.min(boundBottom, pRect.bottom);
          }
          parent = parent.parentElement;
        }
        const spaceBelow = boundBottom - rect.bottom;
        const spaceAbove = rect.top - boundTop;
        const estimatedHeight = Math.min(
          normalizedOptions.length * 36 + (isSearchEnabled ? 48 : 16),
          260
        );
        setOpenUpward(spaceBelow < estimatedHeight && spaceAbove > spaceBelow);
      }
    } else if (side === 'top') {
      setOpenUpward(true);
    } else if (side === 'bottom') {
      setOpenUpward(false);
    }
    const currentIdx = normalizedOptions.findIndex((o) => o.value === stringValue);
    setSearchQuery('');
    setHighlightedIndex(currentIdx >= 0 ? currentIdx : 0);
    setIsOpen(true);
  };

  const toggleMenu = () => {
    if (disabled) return;
    if (isOpen) {
      closeMenu(true);
    } else {
      openMenu();
    }
  };

  useEffect(() => {
    if (!isOpen) return undefined;

    if (isSearchEnabled && searchInputRef.current) {
      searchInputRef.current.focus({ preventScroll: true });
    }

    if (listRef.current) {
      const selectedEl = listRef.current.querySelector('[data-selected="true"]');
      if (selectedEl && typeof selectedEl.scrollIntoView === 'function') {
        selectedEl.scrollIntoView({ block: 'nearest' });
      }
    }

    const handlePointerDownOutside = (event) => {
      if (containerRef.current && !containerRef.current.contains(event.target)) {
        setIsOpen(false);
        setSearchQuery('');
        setHighlightedIndex(-1);
        onBlur?.();
      }
    };

    const handleEscape = (event) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        setIsOpen(false);
        setSearchQuery('');
        setHighlightedIndex(-1);
      }
    };

    document.addEventListener('mousedown', handlePointerDownOutside);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handlePointerDownOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [isOpen, isSearchEnabled, onBlur]);

  const emitChange = (nextValue) => {
    const syntheticEvent = {
      target: {
        id,
        name,
        value: nextValue,
      },
      currentTarget: {
        id,
        name,
        value: nextValue,
      },
    };
    onChange?.(syntheticEvent);
    onValueChange?.(nextValue);
  };

  const handleSelectOption = (opt) => {
    if (opt.disabled) return;
    emitChange(opt.value);
    closeMenu(false);
  };

  const handleNativeSelectChange = (e) => {
    onChange?.(e);
    onValueChange?.(e.target.value);
  };

  const handleTriggerKeyDown = (e) => {
    if (disabled) return;
    if (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowDown') {
      e.preventDefault();
      if (!isOpen) {
        openMenu();
      } else if (e.key === 'ArrowDown') {
        setHighlightedIndex((prev) =>
          filteredOptions.length === 0 ? -1 : (prev + 1) % filteredOptions.length
        );
      } else if (e.key === 'Enter' && highlightedIndex >= 0 && filteredOptions[highlightedIndex]) {
        handleSelectOption(filteredOptions[highlightedIndex]);
      }
    } else if (e.key === 'ArrowUp' && isOpen) {
      e.preventDefault();
      setHighlightedIndex((prev) =>
        filteredOptions.length === 0
          ? -1
          : (prev - 1 + filteredOptions.length) % filteredOptions.length
      );
    }
  };

  const handleSearchKeyDown = (e) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHighlightedIndex((prev) =>
        filteredOptions.length === 0 ? -1 : (prev + 1) % filteredOptions.length
      );
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlightedIndex((prev) =>
        filteredOptions.length === 0
          ? -1
          : (prev - 1 + filteredOptions.length) % filteredOptions.length
      );
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (highlightedIndex >= 0 && filteredOptions[highlightedIndex]) {
        handleSelectOption(filteredOptions[highlightedIndex]);
      } else if (filteredOptions.length === 1) {
        handleSelectOption(filteredOptions[0]);
      }
    }
  };

  const sizeClasses =
    size === 'sm' ? 'h-9 px-3 text-xs rounded-xl' : 'h-10 px-3.5 text-sm rounded-xl';
  const hasExplicitWidth =
    typeof className === 'string' && /(?:^|\s)(?:[a-z0-9-]+:)*w-/.test(className);

  return (
    <div
      ref={containerRef}
      data-slot="select"
      className={cn('relative', !hasExplicitWidth && 'w-full', className)}
    >
      {/* Synchronized Accessible Native Select (preserves label/option semantics & form submission) */}
      <select
        id={id}
        name={name}
        aria-label={ariaLabel}
        aria-invalid={hasError}
        value={stringValue}
        disabled={disabled}
        tabIndex={-1}
        onMouseDown={(e) => e.preventDefault()}
        onClick={(e) => e.preventDefault()}
        onChange={handleNativeSelectChange}
        onBlur={onBlur}
        className="sr-only pointer-events-none"
      >
        <option value="">{placeholder}</option>
        {normalizedOptions.map((opt) => (
          <option key={opt.value} value={opt.value} disabled={opt.disabled}>
            {opt.label}
          </option>
        ))}
      </select>

      {/* Custom Shadcn Editorial Trigger */}
      <div
        role="button"
        data-slot="select-trigger"
        data-open={isOpen ? 'true' : 'false'}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-controls={isOpen ? listboxId : undefined}
        aria-disabled={disabled || undefined}
        tabIndex={disabled ? -1 : 0}
        onClick={toggleMenu}
        onKeyDown={handleTriggerKeyDown}
        className={cn(
          'w-full flex items-center justify-between gap-2 border transition-all duration-150 select-none focus-visible:outline-none',
          sizeClasses,
          disabled
            ? 'bg-surface-container border-line text-secondary/70 opacity-65 cursor-not-allowed'
            : hasError
              ? 'bg-rose-50/25 border-rose-400 text-on-surface cursor-pointer focus-visible:border-rose-500 focus-visible:ring-2 focus-visible:ring-rose-400/20'
              : isOpen
                ? 'bg-surface-container-lowest border-primary ring-2 ring-primary/15 text-on-surface cursor-pointer shadow-2xs'
                : 'bg-background hover:bg-surface-container-lowest border-line hover:border-outline/60 text-on-surface cursor-pointer focus-visible:bg-surface-container-lowest focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/15',
          triggerClassName
        )}
      >
        <div className="flex items-center gap-2 min-w-0 flex-1">
          {icon && (
            <span
              aria-hidden="true"
              className={cn(
                'material-symbols-outlined text-[16px] shrink-0 transition-colors',
                isOpen ? 'text-primary' : 'text-secondary'
              )}
            >
              {icon}
            </span>
          )}

          {selectedOption ? (
            <div className="flex items-center gap-2 min-w-0 flex-1">
              {selectedOption.badge && (
                <span className="px-1.5 py-0.5 rounded-md text-[10px] font-bold tracking-wider uppercase bg-brand-light text-primary border border-outline-variant/70 shrink-0">
                  {selectedOption.badge}
                </span>
              )}
              <span className="truncate font-medium text-on-surface">
                {selectedOption.label}
              </span>
            </div>
          ) : (
            <span className="truncate text-secondary/75 font-normal">
              {placeholder}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {loading && (
            <span
              aria-hidden="true"
              className="w-3.5 h-3.5 border-2 border-line border-t-primary rounded-full animate-spin"
            />
          )}
          <span
            aria-hidden="true"
            className={cn(
              'material-symbols-outlined text-[18px] transition-transform duration-200',
              isOpen ? 'rotate-180 text-primary' : 'text-secondary'
            )}
          >
            expand_more
          </span>
        </div>
      </div>

      {/* Custom Shadcn Popover Content */}
      {isOpen && !disabled && (() => {
        const shouldOpenUpward = openUpward || /\bbottom-full\b/.test(contentClassName || '');
        return (
        <div
          data-slot="select-content"
          data-side={shouldOpenUpward ? 'top' : 'bottom'}
          className={cn(
            'absolute min-w-full w-max max-w-[min(360px,calc(100vw-2rem))] z-50 rounded-xl border border-line bg-surface-container-lowest shadow-[0_14px_38px_-8px_rgba(27,28,26,0.18)] overflow-hidden',
            alignRight ? 'right-0' : 'left-0',
            shouldOpenUpward ? 'bottom-full mb-1.5' : 'top-full mt-1.5',
            contentClassName
          )}
        >
          {isSearchEnabled && (
            <div className="flex items-center gap-2 px-3 py-2 border-b border-line/80 bg-surface-container-low/60">
              <span className="material-symbols-outlined text-[16px] text-secondary shrink-0">
                search
              </span>
              <input
                ref={searchInputRef}
                type="text"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setHighlightedIndex(0);
                }}
                onKeyDown={handleSearchKeyDown}
                placeholder={searchPlaceholder}
                className="w-full bg-transparent text-xs text-on-surface placeholder:text-secondary/70 focus:outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  aria-label="Xóa từ khóa tìm kiếm"
                  onClick={() => {
                    setSearchQuery('');
                    searchInputRef.current?.focus({ preventScroll: true });
                  }}
                  className="text-secondary hover:text-on-surface cursor-pointer p-0.5 rounded"
                >
                  <span aria-hidden="true" className="material-symbols-outlined text-[14px]">close</span>
                </button>
              )}
            </div>
          )}

          <div
            id={listboxId}
            role="listbox"
            aria-label={ariaLabel || placeholder}
            ref={listRef}
            className="max-h-56 overflow-y-auto p-1.5 space-y-0.5"
          >
            {allowClear && !searchQuery && stringValue !== '' && (
              <div
                role="option"
                aria-selected={false}
                onClick={() => {
                  emitChange('');
                  closeMenu(false);
                }}
                className="flex items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-xs text-secondary hover:bg-surface-container-low hover:text-on-surface cursor-pointer transition-colors"
              >
                <span className="italic">{placeholder}</span>
                <span aria-hidden="true" className="material-symbols-outlined text-[14px]">restart_alt</span>
              </div>
            )}

            {filteredOptions.length === 0 ? (
              <div className="px-3 py-4 text-center text-xs text-secondary">
                <div>{emptyMessage}</div>
                {allowCustomInput && searchQuery.trim() && (
                  <div
                    data-slot="select-custom-item"
                    onClick={() => {
                      emitChange(searchQuery.trim());
                      closeMenu(false);
                    }}
                    className="mt-2.5 inline-flex items-center gap-1.5 py-1.5 px-3 rounded-lg bg-orange-50 text-[#E46E2E] hover:bg-orange-100 font-semibold cursor-pointer border border-orange-200 transition-colors"
                  >
                    <span aria-hidden="true" className="material-symbols-outlined text-[15px]">add_circle</span>
                    <span>Sử dụng: "{searchQuery.trim()}"</span>
                  </div>
                )}
              </div>
            ) : (
              filteredOptions.map((opt, idx) => {
                const isSelected = opt.value === stringValue;
                const isHighlighted = idx === highlightedIndex;

                return (
                  <div
                    key={opt.value}
                    role="option"
                    aria-selected={isSelected}
                    aria-disabled={opt.disabled || undefined}
                    data-slot="select-item"
                    data-selected={isSelected ? 'true' : 'false'}
                    onMouseEnter={() => setHighlightedIndex(idx)}
                    onClick={() => handleSelectOption(opt)}
                    className={cn(
                      'flex items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-xs sm:text-[13px] transition-colors duration-100 select-none',
                      opt.disabled
                        ? 'opacity-45 cursor-not-allowed'
                        : isSelected
                          ? 'bg-brand-light text-primary font-semibold cursor-pointer'
                          : isHighlighted
                            ? 'bg-surface-container-low text-on-surface cursor-pointer'
                            : 'text-on-surface hover:bg-surface-container-low cursor-pointer'
                    )}
                  >
                    <div className="flex items-center gap-2 min-w-0 flex-1">
                      {opt.badge && (
                        <span
                          className={cn(
                            'px-1.5 py-0.5 rounded text-[10px] font-bold tracking-wider uppercase border shrink-0',
                            isSelected
                              ? 'bg-primary text-on-primary border-primary'
                              : 'bg-surface-container-low text-on-surface-variant border-line'
                          )}
                        >
                          {opt.badge}
                        </span>
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="leading-snug break-words">{opt.label}</div>
                        {opt.description && (
                          <div className="text-[11px] text-secondary font-normal leading-snug break-words">
                            {opt.description}
                          </div>
                        )}
                      </div>
                    </div>

                    {isSelected && (
                      <span aria-hidden="true" className="material-symbols-outlined text-[16px] text-primary shrink-0">
                        check
                      </span>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
        );
      })()}
    </div>
  );
}

