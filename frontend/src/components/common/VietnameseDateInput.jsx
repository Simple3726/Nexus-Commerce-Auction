import { useState, useRef, useEffect, useMemo, useCallback } from 'react'
import { createPortal } from 'react-dom'
import Icon from './Icon'
import { formatToDDMMYYYY, formatToYYYYMMDD } from '../../utils/date'

const WEEKDAY_LABELS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN']
const pad2 = (n) => String(n).padStart(2, '0')

function parseIsoDate(iso) {
  if (typeof iso !== 'string' || !iso.trim()) return null
  const match = iso.trim().match(/^(\d{4})-(\d{2})-(\d{2})/)
  if (!match) return null
  const year = Number(match[1])
  const month = Number(match[2]) - 1
  const day = Number(match[3])
  const probe = new Date(year, month, day)
  if (
    Number.isNaN(probe.getTime()) ||
    probe.getFullYear() !== year ||
    probe.getMonth() !== month ||
    probe.getDate() !== day
  ) {
    return null
  }
  return { year, month, day }
}

function toIsoDate(year, month, day) {
  return `${year}-${pad2(month + 1)}-${pad2(day)}`
}

function buildCalendarCells(viewYear, viewMonth) {
  const firstDayOfMonth = new Date(viewYear, viewMonth, 1)
  const startOffset = (firstDayOfMonth.getDay() + 6) % 7
  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate()
  const prevMonthDays = new Date(viewYear, viewMonth, 0).getDate()

  const cells = []

  for (let i = startOffset - 1; i >= 0; i -= 1) {
    const d = prevMonthDays - i
    const prevDate = new Date(viewYear, viewMonth - 1, d)
    cells.push({
      year: prevDate.getFullYear(),
      month: prevDate.getMonth(),
      day: d,
      inCurrentMonth: false,
    })
  }

  for (let d = 1; d <= daysInMonth; d += 1) {
    cells.push({
      year: viewYear,
      month: viewMonth,
      day: d,
      inCurrentMonth: true,
    })
  }

  let nextDay = 1
  while (cells.length < 42) {
    const nextDate = new Date(viewYear, viewMonth + 1, nextDay)
    cells.push({
      year: nextDate.getFullYear(),
      month: nextDate.getMonth(),
      day: nextDay,
      inCurrentMonth: false,
    })
    nextDay += 1
  }

  return cells
}

/**
 * Vietnamese Date Input component
 * Displays date in Day/Month/Year order (DD/MM/YYYY)
 * Emits ISO date "YYYY-MM-DD" via onChange
 */
export default function VietnameseDateInput({
  value,
  onChange,
  min,
  max,
  required = false,
  className = '',
  placeholder = 'dd/mm/yyyy',
}) {
  const [prevValue, setPrevValue] = useState(value)
  const [displayText, setDisplayText] = useState(() => formatToDDMMYYYY(value))
  const [isOpen, setIsOpen] = useState(false)

  const now = useMemo(() => new Date(), [])
  const parsedValue = useMemo(() => parseIsoDate(value), [value])
  const [viewYear, setViewYear] = useState(() => parsedValue?.year ?? now.getFullYear())
  const [viewMonth, setViewMonth] = useState(() => parsedValue?.month ?? now.getMonth())
  const [popoverCoords, setPopoverCoords] = useState({ top: 0, left: 0 })

  const containerRef = useRef(null)
  const buttonRef = useRef(null)
  const popoverRef = useRef(null)

  if (prevValue !== value) {
    setPrevValue(value)
    setDisplayText(formatToDDMMYYYY(value))
  }

  const updatePosition = useCallback(() => {
    const el = containerRef.current
    if (!el) return
    const rect = el.getBoundingClientRect()
    const popoverWidth = 272
    const popoverHeight = 310
    const spaceBelow = window.innerHeight - rect.bottom
    const openAbove = spaceBelow < popoverHeight && rect.top > popoverHeight
    const top = openAbove ? Math.max(8, rect.top - popoverHeight - 6) : rect.bottom + 6
    const left = Math.min(Math.max(8, rect.left), Math.max(8, window.innerWidth - popoverWidth - 8))
    setPopoverCoords({ top, left })
  }, [])

  const openCalendar = () => {
    const base = parsedValue || parseIsoDate(toIsoDate(now.getFullYear(), now.getMonth(), now.getDate()))
    if (base) {
      setViewYear(base.year)
      setViewMonth(base.month)
    }
    updatePosition()
    setIsOpen(true)
  }

  const toggleCalendar = () => {
    if (isOpen) {
      setIsOpen(false)
    } else {
      openCalendar()
    }
  }

  useEffect(() => {
    if (!isOpen) return undefined

    const handlePointerDownOutside = (event) => {
      const inTrigger = containerRef.current?.contains(event.target)
      const inPopover = popoverRef.current?.contains(event.target)
      if (!inTrigger && !inPopover) {
        setIsOpen(false)
      }
    }

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        event.stopPropagation()
        setIsOpen(false)
        buttonRef.current?.focus()
      }
    }

    document.addEventListener('mousedown', handlePointerDownOutside)
    document.addEventListener('keydown', handleKeyDown, true)
    window.addEventListener('resize', updatePosition)
    window.addEventListener('scroll', updatePosition, true)

    return () => {
      document.removeEventListener('mousedown', handlePointerDownOutside)
      document.removeEventListener('keydown', handleKeyDown, true)
      window.removeEventListener('resize', updatePosition)
      window.removeEventListener('scroll', updatePosition, true)
    }
  }, [isOpen, updatePosition])

  const handleTextChange = (e) => {
    const raw = e.target.value.replace(/[^0-9/]/g, '')
    const digits = raw.replace(/\D/g, '')

    let formatted = digits
    if (digits.length > 2 && digits.length <= 4) {
      formatted = `${digits.slice(0, 2)}/${digits.slice(2)}`
    } else if (digits.length > 4) {
      formatted = `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4, 8)}`
    }

    setDisplayText(formatted)

    if (formatted.length === 10) {
      const iso = formatToYYYYMMDD(formatted)
      if (iso && !isNaN(new Date(iso).getTime())) {
        onChange(iso)
      }
    }
  }

  const handleSelectDate = (iso) => {
    onChange(iso)
    setDisplayText(formatToDDMMYYYY(iso))
    setIsOpen(false)
  }

  const handlePrevMonth = () => {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1)
      setViewMonth(11)
    } else {
      setViewMonth((m) => m - 1)
    }
  }

  const handleNextMonth = () => {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1)
      setViewMonth(0)
    } else {
      setViewMonth((m) => m + 1)
    }
  }

  const calendarCells = useMemo(
    () => buildCalendarCells(viewYear, viewMonth),
    [viewYear, viewMonth]
  )

  const todayIso = toIsoDate(now.getFullYear(), now.getMonth(), now.getDate())
  const selectedIso = parsedValue ? toIsoDate(parsedValue.year, parsedValue.month, parsedValue.day) : ''
  const minIso = min ? String(min).slice(0, 10) : ''
  const maxIso = max ? String(max).slice(0, 10) : ''

  const isDateDisabled = (iso) => {
    if (minIso && iso < minIso) return true
    if (maxIso && iso > maxIso) return true
    return false
  }

  return (
    <div ref={containerRef} className="relative w-full flex items-center">
      <input
        type="text"
        required={required}
        placeholder={placeholder}
        maxLength={10}
        value={displayText}
        onChange={handleTextChange}
        className={`w-full px-3 py-2 pr-9 text-xs bg-white border border-[#E5E2DA] rounded-lg focus:outline-none focus:border-[#E46E2E] text-[#222222] font-medium tracking-wide ${className}`}
      />
      <button
        ref={buttonRef}
        type="button"
        onClick={toggleCalendar}
        aria-label="Chọn ngày (Ngày/Tháng/Năm)"
        aria-expanded={isOpen}
        title="Chọn ngày (Ngày/Tháng/Năm)"
        className="absolute right-1.5 flex items-center justify-center w-6 h-6 rounded-md text-[#737373] hover:text-[#E46E2E] hover:bg-[#FAF9F5] transition-colors cursor-pointer"
      >
        <Icon name="calendar_month" className="size-4" />
      </button>

      {isOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={popoverRef}
            role="dialog"
            aria-label="Chọn ngày"
            style={{ top: `${popoverCoords.top}px`, left: `${popoverCoords.left}px` }}
            className="fixed z-[90] w-[272px] rounded-xl border border-[#E5E2DA] bg-white p-3 shadow-xl text-[#222222]"
          >
            {/* Month Header */}
            <div className="flex items-center justify-between mb-2.5">
              <button
                type="button"
                onClick={handlePrevMonth}
                aria-label="Tháng trước"
                className="p-1 rounded-lg text-[#5A5A5A] hover:text-[#222222] hover:bg-[#FAF9F5] transition-colors cursor-pointer"
              >
                <Icon name="chevron_left" className="size-4" />
              </button>
              <span className="text-xs font-bold text-[#222222]">
                Tháng {viewMonth + 1}, {viewYear}
              </span>
              <button
                type="button"
                onClick={handleNextMonth}
                aria-label="Tháng sau"
                className="p-1 rounded-lg text-[#5A5A5A] hover:text-[#222222] hover:bg-[#FAF9F5] transition-colors cursor-pointer"
              >
                <Icon name="chevron_right" className="size-4" />
              </button>
            </div>

            {/* Weekday Header */}
            <div className="grid grid-cols-7 gap-1 mb-1">
              {WEEKDAY_LABELS.map((label) => (
                <div
                  key={label}
                  className="text-center text-[10px] font-semibold text-[#737373] py-1"
                >
                  {label}
                </div>
              ))}
            </div>

            {/* Days Grid */}
            <div className="grid grid-cols-7 gap-1">
              {calendarCells.map((cell) => {
                const cellIso = toIsoDate(cell.year, cell.month, cell.day)
                const isSelected = cellIso === selectedIso
                const isToday = cellIso === todayIso
                const disabled = isDateDisabled(cellIso)

                return (
                  <button
                    key={cellIso}
                    type="button"
                    disabled={disabled}
                    onClick={() => handleSelectDate(cellIso)}
                    className={`h-8 w-full rounded-lg text-xs font-medium transition-colors flex items-center justify-center ${
                      disabled
                        ? 'text-neutral-300 cursor-not-allowed'
                        : isSelected
                        ? 'bg-[#E46E2E] text-white font-bold shadow-xs cursor-pointer'
                        : isToday
                        ? 'border border-[#E46E2E] text-[#E46E2E] font-semibold hover:bg-orange-50 cursor-pointer'
                        : cell.inCurrentMonth
                        ? 'text-[#222222] hover:bg-[#FAF9F5] cursor-pointer'
                        : 'text-[#A3A3A3] hover:bg-[#FAF9F5] cursor-pointer'
                    }`}
                  >
                    {cell.day}
                  </button>
                )
              })}
            </div>

            {/* Footer */}
            <div className="mt-2.5 pt-2 border-t border-[#E5E2DA] flex items-center justify-between">
              <button
                type="button"
                disabled={isDateDisabled(todayIso)}
                onClick={() => handleSelectDate(todayIso)}
                className="text-[11px] font-semibold text-[#E46E2E] hover:text-[#c9591d] disabled:text-neutral-300 disabled:cursor-not-allowed cursor-pointer"
              >
                Hôm nay
              </button>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="text-[11px] font-medium text-[#737373] hover:text-[#222222] cursor-pointer"
              >
                Đóng
              </button>
            </div>
          </div>,
          document.body
        )}
    </div>
  )
}
