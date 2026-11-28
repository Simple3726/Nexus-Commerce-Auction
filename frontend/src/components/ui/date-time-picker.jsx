import { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { createPortal } from 'react-dom';
import Icon from '../common/Icon';
import { cn } from './cn';

const WEEKDAY_LABELS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];

const HOURS = Array.from({ length: 24 }, (_, idx) => String(idx).padStart(2, '0'));
const MINUTES = Array.from({ length: 60 }, (_, idx) => String(idx).padStart(2, '0'));

const pad2 = (n) => String(n).padStart(2, '0');

function parseLocalDateTime(value) {
  if (typeof value !== 'string' || !value.trim()) return null;
  const match = value.trim().match(/^(\d{4})-(\d{2})-(\d{2})(?:[T\s](\d{2}):(\d{2}))?/);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);
  const hour = match[4] !== undefined ? Number(match[4]) : 0;
  const minute = match[5] !== undefined ? Number(match[5]) : 0;
  const probe = new Date(year, month, day, hour, minute);
  if (
    Number.isNaN(probe.getTime()) ||
    probe.getFullYear() !== year ||
    probe.getMonth() !== month ||
    probe.getDate() !== day
  ) {
    return null;
  }
  return { year, month, day, hour, minute };
}

function formatLocalDateTime({ year, month, day, hour, minute }) {
  return `${year}-${pad2(month + 1)}-${pad2(day)}T${pad2(hour)}:${pad2(minute)}`;
}

function toDateKey(year, month, day) {
  return `${year}-${pad2(month + 1)}-${pad2(day)}`;
}

function buildCalendarCells(viewYear, viewMonth) {
  const firstDayOfMonth = new Date(viewYear, viewMonth, 1);
  // Convert Sunday=0..Saturday=6 into Monday=0..Sunday=6
  const startOffset = (firstDayOfMonth.getDay() + 6) % 7;
  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
  const prevMonthDays = new Date(viewYear, viewMonth, 0).getDate();

  const cells = [];

  for (let i = startOffset - 1; i >= 0; i -= 1) {
    const d = prevMonthDays - i;
    const prevDate = new Date(viewYear, viewMonth - 1, d);
    cells.push({
      year: prevDate.getFullYear(),
      month: prevDate.getMonth(),
      day: d,
      inCurrentMonth: false,
    });
  }

  for (let d = 1; d <= daysInMonth; d += 1) {
    cells.push({
      year: viewYear,
      month: viewMonth,
      day: d,
      inCurrentMonth: true,
    });
  }

  let nextDay = 1;
  while (cells.length < 42) {
    const nextDate = new Date(viewYear, viewMonth + 1, nextDay);
    cells.push({
      year: nextDate.getFullYear(),
      month: nextDate.getMonth(),
      day: nextDay,
      inCurrentMonth: false,
    });
    nextDay += 1;
  }

  return cells;
}

/**
 * Shadcn / NEXUS editorial Date & Time Picker (24h, Vietnamese DD/MM/YYYY • HH:mm).
 * Emits local "YYYY-MM-DDTHH:mm" strings via onChange.
 */
export function DateTimePicker({
  id,
  name,
  value = '',
  onChange,
  min,
  max,
  required = false,
  disabled = false,
  placeholder = 'dd/mm/yyyy • --:--',
  presets,
  ariaLabel,
  className = '',
  triggerClassName = '',
}) {
  const containerRef = useRef(null);
  const triggerRef = useRef(null);
  const popoverRef = useRef(null);
  const hourListRef = useRef(null);
  const minuteListRef = useRef(null);

  const parsedValue = useMemo(() => parseLocalDateTime(value), [value]);
  const parsedMin = useMemo(() => parseLocalDateTime(min), [min]);
  const parsedMax = useMemo(() => parseLocalDateTime(max), [max]);

  const now = useMemo(() => new Date(), []);
  const todayKey = useMemo(
    () => toDateKey(now.getFullYear(), now.getMonth(), now.getDate()),
    [now]
  );

  const [isOpen, setIsOpen] = useState(false);
  const [viewYear, setViewYear] = useState(() => parsedValue?.year ?? now.getFullYear());
  const [viewMonth, setViewMonth] = useState(() => parsedValue?.month ?? now.getMonth());
  const [popoverCoords, setPopoverCoords] = useState({ top: 0, left: 0, placement: 'bottom' });

  const updatePosition = useCallback(() => {
    if (!triggerRef.current) return;
    const rect = triggerRef.current.getBoundingClientRect();
    const viewportWidth = window.innerWidth || 1024;
    const viewportHeight = window.innerHeight || 768;
    const desiredWidth = Math.min(392, Math.max(300, viewportWidth - 24));
    const estimatedHeight = 368;
    const spaceBelow = viewportHeight - rect.bottom;
    const spaceAbove = rect.top;
    const openUpward = spaceBelow < estimatedHeight && spaceAbove > spaceBelow;

    const clampedLeft = Math.max(
      12,
      Math.min(rect.left, viewportWidth - desiredWidth - 12)
    );

    const top = openUpward
      ? Math.max(12, rect.top - estimatedHeight - 8)
      : Math.min(viewportHeight - estimatedHeight - 12, rect.bottom + 8);

    setPopoverCoords({
      top: Math.max(12, top),
      left: clampedLeft,
      width: desiredWidth,
      placement: openUpward ? 'top' : 'bottom',
    });
  }, []);

  const openPicker = () => {
    if (disabled) return;
    const base = parsedValue || parseLocalDateTime(
      formatLocalDateTime({
        year: now.getFullYear(),
        month: now.getMonth(),
        day: now.getDate(),
        hour: now.getHours(),
        minute: now.getMinutes(),
      })
    );
    setViewYear(base.year);
    setViewMonth(base.month);
    updatePosition();
    setIsOpen(true);
  };

  const togglePicker = () => {
    if (isOpen) {
      setIsOpen(false);
    } else {
      openPicker();
    }
  };

  useEffect(() => {
    if (!isOpen) return undefined;

    const handlePointerDownOutside = (event) => {
      const inTrigger = containerRef.current?.contains(event.target);
      const inPopover = popoverRef.current?.contains(event.target);
      if (!inTrigger && !inPopover) {
        setIsOpen(false);
      }
    };

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        setIsOpen(false);
        triggerRef.current?.focus();
      }
    };

    const handleReposition = () => updatePosition();

    document.addEventListener('mousedown', handlePointerDownOutside);
    document.addEventListener('keydown', handleKeyDown, true);
    window.addEventListener('resize', handleReposition);
    window.addEventListener('scroll', handleReposition, true);

    return () => {
      document.removeEventListener('mousedown', handlePointerDownOutside);
      document.removeEventListener('keydown', handleKeyDown, true);
      window.removeEventListener('resize', handleReposition);
      window.removeEventListener('scroll', handleReposition, true);
    };
  }, [isOpen, updatePosition]);

  useEffect(() => {
    if (!isOpen) return;
    const scrollToActive = (container, selector) => {
      const el = container?.querySelector(selector);
      if (el && typeof el.scrollIntoView === 'function') {
        el.scrollIntoView({ block: 'center' });
      }
    };
    const raf = window.requestAnimationFrame(() => {
      scrollToActive(hourListRef.current, '[data-selected="true"]');
      scrollToActive(minuteListRef.current, '[data-selected="true"]');
    });
    return () => window.cancelAnimationFrame(raf);
  }, [isOpen]);

  const calendarCells = useMemo(
    () => buildCalendarCells(viewYear, viewMonth),
    [viewYear, viewMonth]
  );

  const selectedDateKey = parsedValue
    ? toDateKey(parsedValue.year, parsedValue.month, parsedValue.day)
    : '';
  const minDateKey = parsedMin
    ? toDateKey(parsedMin.year, parsedMin.month, parsedMin.day)
    : '';
  const maxDateKey = parsedMax
    ? toDateKey(parsedMax.year, parsedMax.month, parsedMax.day)
    : '';

  const activeHour = parsedValue?.hour ?? now.getHours();
  const activeMinute = parsedValue?.minute ?? now.getMinutes();

  const handlePrevMonth = () => {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const handleSelectDate = (cell) => {
    const cellKey = toDateKey(cell.year, cell.month, cell.day);
    if (minDateKey && cellKey < minDateKey) return;
    if (maxDateKey && cellKey > maxDateKey) return;

    const next = formatLocalDateTime({
      year: cell.year,
      month: cell.month,
      day: cell.day,
      hour: activeHour,
      minute: activeMinute,
    });
    setViewYear(cell.year);
    setViewMonth(cell.month);
    onChange?.(next);
  };

  const handleSelectHour = (hourNum) => {
    const base = parsedValue || {
      year: now.getFullYear(),
      month: now.getMonth(),
      day: now.getDate(),
      hour: hourNum,
      minute: activeMinute,
    };
    onChange?.(
      formatLocalDateTime({
        year: base.year,
        month: base.month,
        day: base.day,
        hour: hourNum,
        minute: base.minute,
      })
    );
  };

  const handleSelectMinute = (minuteNum) => {
    const base = parsedValue || {
      year: now.getFullYear(),
      month: now.getMonth(),
      day: now.getDate(),
      hour: activeHour,
      minute: minuteNum,
    };
    onChange?.(
      formatLocalDateTime({
        year: base.year,
        month: base.month,
        day: base.day,
        hour: base.hour,
        minute: minuteNum,
      })
    );
  };

  const handleSelectToday = () => {
    const current = new Date();
    const next = formatLocalDateTime({
      year: current.getFullYear(),
      month: current.getMonth(),
      day: current.getDate(),
      hour: activeHour,
      minute: activeMinute,
    });
    setViewYear(current.getFullYear());
    setViewMonth(current.getMonth());
    onChange?.(next);
  };

  const formattedDate = parsedValue
    ? `${pad2(parsedValue.day)}/${pad2(parsedValue.month + 1)}/${parsedValue.year}`
    : '';
  const formattedTime = parsedValue
    ? `${pad2(parsedValue.hour)}:${pad2(parsedValue.minute)}`
    : '';

  const popoverContent = isOpen ? (
    <div
      ref={popoverRef}
      role="dialog"
      aria-label={ariaLabel || 'Chọn ngày và giờ'}
      data-slot="datetime-popover"
      onClick={(e) => e.stopPropagation()}
      onMouseDown={(e) => e.stopPropagation()}
      style={{
        position: 'fixed',
        top: `${popoverCoords.top}px`,
        left: `${popoverCoords.left}px`,
        width: `${popoverCoords.width}px`,
        zIndex: 150,
      }}
      className="font-nimbus rounded-xl border border-[#EAEAEA] bg-white p-3.5 text-[#1b1c1a] shadow-[0_18px_45px_-12px_rgba(27,28,26,0.24)]"
    >
      <div className="flex flex-col sm:flex-row gap-3">
        {/* Calendar Pane */}
        <div className="flex-1 min-w-[216px]">
          <div className="flex items-center justify-between mb-2.5">
            <span className="text-xs font-bold tracking-tight text-[#1b1c1a] tabular-nums">
              Tháng {pad2(viewMonth + 1)}, {viewYear}
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={handlePrevMonth}
                aria-label="Tháng trước"
                className="w-7 h-7 inline-flex items-center justify-center rounded-lg border border-[#EAEAEA] bg-[#FAF9F5] text-[#333333] hover:bg-[#FAF0E6] hover:border-[#E46E2E]/50 hover:text-[#C2410C] transition cursor-pointer"
              >
                <Icon name="chevron_left" className="text-base" />
              </button>
              <button
                type="button"
                onClick={handleNextMonth}
                aria-label="Tháng sau"
                className="w-7 h-7 inline-flex items-center justify-center rounded-lg border border-[#EAEAEA] bg-[#FAF9F5] text-[#333333] hover:bg-[#FAF0E6] hover:border-[#E46E2E]/50 hover:text-[#C2410C] transition cursor-pointer"
              >
                <Icon name="chevron_right" className="text-base" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-7 gap-0.5 mb-1">
            {WEEKDAY_LABELS.map((dayLabel) => (
              <div
                key={dayLabel}
                className="h-6 flex items-center justify-center text-[11px] font-semibold text-[#5F5F5A]"
              >
                {dayLabel}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-0.5" role="grid" aria-label="Lịch chọn ngày">
            {calendarCells.map((cell) => {
              const cellKey = toDateKey(cell.year, cell.month, cell.day);
              const isSelected = cellKey === selectedDateKey;
              const isToday = cellKey === todayKey;
              const isDisabled =
                (minDateKey && cellKey < minDateKey) ||
                (maxDateKey && cellKey > maxDateKey);

              return (
                <button
                  key={cellKey}
                  type="button"
                  disabled={Boolean(isDisabled)}
                  aria-label={`${pad2(cell.day)}/${pad2(cell.month + 1)}/${cell.year}`}
                  aria-pressed={isSelected}
                  onClick={() => handleSelectDate(cell)}
                  className={cn(
                    'h-7 w-full rounded-lg text-xs tabular-nums transition flex items-center justify-center cursor-pointer',
                    isDisabled && 'text-[#C8C5BC] cursor-not-allowed hover:bg-transparent',
                    !isDisabled && !isSelected && cell.inCurrentMonth && 'text-[#1b1c1a] font-medium hover:bg-[#FAF0E6] hover:text-[#C2410C]',
                    !isDisabled && !isSelected && !cell.inCurrentMonth && 'text-[#8C8B84] hover:bg-[#FAF9F5] hover:text-[#333333]',
                    !isDisabled && !isSelected && isToday && 'border border-[#E46E2E]/60 text-[#C2410C] font-semibold',
                    isSelected && 'bg-[#C2410C] text-white font-semibold shadow-xs hover:bg-[#9A3412] hover:text-white'
                  )}
                >
                  {cell.day}
                </button>
              );
            })}
          </div>
        </div>

        {/* Time Pane */}
        <div className="sm:w-[126px] border-t sm:border-t-0 sm:border-l border-[#EAEAEA] pt-3 sm:pt-0 sm:pl-3 flex flex-col">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[11px] font-semibold text-[#5F5F5A]">Giờ (24h)</span>
            <span className="px-1.5 py-0.5 rounded-md bg-[#FAF9F5] border border-[#E5E2DA] text-[11px] font-bold text-[#C2410C] tabular-nums">
              {pad2(activeHour)}:{pad2(activeMinute)}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-1.5 flex-1">
            <div className="flex flex-col">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-[#737373] text-center mb-1">
                Giờ
              </span>
              <div
                ref={hourListRef}
                role="listbox"
                aria-label="Chọn giờ"
                className="h-[188px] overflow-y-auto custom-scrollbar space-y-0.5 pr-0.5 rounded-lg bg-[#FAF9F5] border border-[#EAEAEA] p-1"
              >
                {HOURS.map((hStr, idx) => {
                  const isActive = idx === activeHour;
                  return (
                    <button
                      key={hStr}
                      type="button"
                      role="option"
                      aria-selected={isActive}
                      data-selected={isActive ? 'true' : 'false'}
                      onClick={() => handleSelectHour(idx)}
                      className={cn(
                        'w-full py-1 rounded-md text-xs tabular-nums text-center transition cursor-pointer',
                        isActive
                          ? 'bg-[#C2410C] text-white font-semibold'
                          : 'text-[#333333] hover:bg-[#FAF0E6] hover:text-[#C2410C]'
                      )}
                    >
                      {hStr}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex flex-col">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-[#737373] text-center mb-1">
                Phút
              </span>
              <div
                ref={minuteListRef}
                role="listbox"
                aria-label="Chọn phút"
                className="h-[188px] overflow-y-auto custom-scrollbar space-y-0.5 pr-0.5 rounded-lg bg-[#FAF9F5] border border-[#EAEAEA] p-1"
              >
                {MINUTES.map((mStr, idx) => {
                  const isActive = idx === activeMinute;
                  return (
                    <button
                      key={mStr}
                      type="button"
                      role="option"
                      aria-selected={isActive}
                      data-selected={isActive ? 'true' : 'false'}
                      onClick={() => handleSelectMinute(idx)}
                      className={cn(
                        'w-full py-1 rounded-md text-xs tabular-nums text-center transition cursor-pointer',
                        isActive
                          ? 'bg-[#C2410C] text-white font-semibold'
                          : 'text-[#333333] hover:bg-[#FAF0E6] hover:text-[#C2410C]'
                      )}
                    >
                      {mStr}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Footer Quick Presets & Confirm */}
      <div className="mt-3 pt-2.5 border-t border-[#EAEAEA] flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {Array.isArray(presets) && presets.length > 0 ? (
            presets.map((preset) => (
              <button
                key={preset.label}
                type="button"
                onClick={() => {
                  const nextVal = preset.getValue?.();
                  if (nextVal) {
                    const parsedPreset = parseLocalDateTime(nextVal);
                    if (parsedPreset) {
                      setViewYear(parsedPreset.year);
                      setViewMonth(parsedPreset.month);
                    }
                    onChange?.(nextVal);
                  }
                }}
                className="px-2 py-1 rounded-md border border-[#E5E2DA] bg-[#FAF9F5] text-[11px] font-medium text-[#333333] hover:border-[#E46E2E] hover:bg-[#FAF0E6] hover:text-[#C2410C] transition cursor-pointer"
              >
                {preset.label}
              </button>
            ))
          ) : (
            <button
              type="button"
              onClick={handleSelectToday}
              className="px-2 py-1 rounded-md border border-[#E5E2DA] bg-[#FAF9F5] text-[11px] font-medium text-[#333333] hover:border-[#E46E2E] hover:bg-[#FAF0E6] hover:text-[#C2410C] transition cursor-pointer"
            >
              Hôm nay
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={() => setIsOpen(false)}
          className="px-3 py-1 rounded-md bg-[#1b1c1a] text-white text-[11px] font-semibold hover:bg-[#C2410C] transition cursor-pointer ml-auto"
        >
          Xong
        </button>
      </div>
    </div>
  ) : null;

  return (
    <div ref={containerRef} className={cn('relative w-full font-nimbus', className)}>
      {name && (
        <input
          type="hidden"
          name={name}
          value={value || ''}
          required={required}
        />
      )}
      <button
        ref={triggerRef}
        id={id}
        type="button"
        disabled={disabled}
        aria-haspopup="dialog"
        aria-expanded={isOpen}
        aria-required={required || undefined}
        onClick={togglePicker}
        className={cn(
          'w-full h-9.5 px-3 py-2 rounded-lg border text-xs font-medium transition flex items-center justify-between gap-2 text-left cursor-pointer',
          'border-[#E5E2DA] bg-[#FAF9F5] text-[#1b1c1a] hover:bg-white hover:border-[#D5D0C5]',
          'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E46E2E]/40 focus-visible:border-[#E46E2E] focus-visible:bg-white',
          isOpen && 'bg-white border-[#E46E2E] ring-1 ring-[#E46E2E]',
          disabled && 'opacity-60 cursor-not-allowed hover:bg-[#FAF9F5]',
          triggerClassName
        )}
      >
        <span className="flex items-center gap-2 min-w-0 truncate tabular-nums">
          <Icon name="calendar_today" className="text-[15px] text-[#C2410C] shrink-0" />
          {parsedValue ? (
            <span className="truncate">
              <span className="font-semibold text-[#1b1c1a]">{formattedDate}</span>
              <span className="mx-1.5 text-[#A1A09A]">•</span>
              <span className="font-medium text-[#444440]">{formattedTime}</span>
            </span>
          ) : (
            <span className="text-[#737373] font-normal truncate">{placeholder}</span>
          )}
        </span>
        <Icon
          name="expand_more"
          className={cn(
            'text-base text-[#5F5F5A] shrink-0 transition-transform duration-150',
            isOpen && 'rotate-180 text-[#C2410C]'
          )}
        />
      </button>

      {typeof document !== 'undefined' && popoverContent
        ? createPortal(popoverContent, document.body)
        : popoverContent}
    </div>
  );
}
