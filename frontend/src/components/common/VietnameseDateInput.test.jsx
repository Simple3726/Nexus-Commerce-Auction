import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import VietnameseDateInput from './VietnameseDateInput'
import { formatToDDMMYYYY, formatToYYYYMMDD } from '../../utils/date'

describe('VietnameseDateInput Component & Utilities', () => {
  it('formats ISO date to DD/MM/YYYY correctly', () => {
    expect(formatToDDMMYYYY('2026-11-06')).toBe('06/11/2026')
    expect(formatToDDMMYYYY('2026-12-06')).toBe('06/12/2026')
    expect(formatToDDMMYYYY('2026-01-25T15:30:00Z')).toBe('25/01/2026')
    expect(formatToDDMMYYYY('')).toBe('')
  })

  it('converts DD/MM/YYYY to ISO YYYY-MM-DD correctly', () => {
    expect(formatToYYYYMMDD('06/11/2026')).toBe('2026-11-06')
    expect(formatToYYYYMMDD('25/01/2026')).toBe('2026-01-25')
    expect(formatToYYYYMMDD('invalid')).toBe(null)
  })

  it('renders input displaying date in DD/MM/YYYY order', () => {
    render(<VietnameseDateInput value="2026-11-06" onChange={vi.fn()} />)
    const input = screen.getByPlaceholderText('dd/mm/yyyy')
    expect(input.value).toBe('06/11/2026')
  })

  it('auto-formats typing digits into DD/MM/YYYY and triggers onChange on complete date', () => {
    const handleChange = vi.fn()
    render(<VietnameseDateInput value="2026-11-06" onChange={handleChange} />)
    const input = screen.getByPlaceholderText('dd/mm/yyyy')

    fireEvent.change(input, { target: { value: '15112026' } })
    expect(input.value).toBe('15/11/2026')
    expect(handleChange).toHaveBeenCalledWith('2026-11-15')
  })

  it('opens custom calendar popover and updates formatted text display on date click', () => {
    const handleChange = vi.fn()
    render(<VietnameseDateInput value="2026-11-06" onChange={handleChange} />)
    const calendarBtn = screen.getByTitle('Chọn ngày (Ngày/Tháng/Năm)')

    fireEvent.click(calendarBtn)
    fireEvent.click(screen.getByRole('button', { name: 'Tháng sau' }))
    fireEvent.click(screen.getByRole('button', { name: '25' }))

    expect(handleChange).toHaveBeenCalledWith('2026-12-25')
    const input = screen.getByPlaceholderText('dd/mm/yyyy')
    expect(input.value).toBe('25/12/2026')
  })
})
