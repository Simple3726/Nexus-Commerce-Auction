import { useState, useRef } from 'react'
import Icon from './Icon'
import { formatToDDMMYYYY, formatToYYYYMMDD } from '../../utils/date'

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
  const hiddenDateRef = useRef(null)

  if (prevValue !== value) {
    setPrevValue(value)
    setDisplayText(formatToDDMMYYYY(value))
  }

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

  const handleNativeDateChange = (e) => {
    const nextIso = e.target.value
    if (nextIso) {
      onChange(nextIso)
      setDisplayText(formatToDDMMYYYY(nextIso))
    }
  }

  return (
    <div className="relative w-full flex items-center">
      <input
        type="text"
        required={required}
        placeholder={placeholder}
        maxLength={10}
        value={displayText}
        onChange={handleTextChange}
        className={`w-full px-3 py-2 pr-9 text-xs bg-white border border-[#E5E2DA] rounded-lg focus:outline-none focus:border-[#E46E2E] text-[#222222] font-medium tracking-wide ${className}`}
      />
      <div className="absolute right-2 flex items-center justify-center w-6 h-6">
        <Icon name="calendar_month" className="size-4 text-[#737373] pointer-events-none" />
        <input
          ref={hiddenDateRef}
          type="date"
          min={min}
          max={max}
          value={value || ''}
          onChange={handleNativeDateChange}
          tabIndex={-1}
          className="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
          title="Chọn ngày (Ngày/Tháng/Năm)"
        />
      </div>
    </div>
  )
}
