/**
 * Currency utilities for NEXUS
 * Supports: VND, USD, EUR, GBP
 * - VND: Dots (.) as thousand separators, no decimals, ₫ symbol
 * - USD/EUR/GBP: Standard international decimals (.) and thousand commas (,), symbols $, €, £
 */

export const CURRENCY_OPTIONS = ['USD', 'EUR', 'GBP', 'VND']

export const CURRENCY_SYMBOLS = {
  USD: '$',
  EUR: '€',
  GBP: '£',
  VND: '₫',
}

/**
 * Robustly parses a Vietnamese Dong amount from various possible formats:
 * - number: 200000 -> 200000
 * - string with dots: "200.000" -> 200000
 * - string with commas: "200,000" -> 200000
 * - formatted string: "200.000 đ", "200.000 ₫", "200.000 VND" -> 200000
 * - SQL decimal representation: "200000.00" -> 200000
 */
export function parseVNDAmount(value) {
  if (value === null || value === undefined || value === '') return 0
  if (typeof value === 'number') return isNaN(value) ? 0 : Math.round(value)

  let str = String(value).trim()
  if (!str) return 0

  // Remove currency symbols, units, and spaces ($ or ₫ or đ or VND)
  str = str.replace(/[$₫đĐ\s]|vnd/gi, '')

  // If string has a standard decimal point with 1 or 2 digits at the end (e.g. "80000.00" or "$100.00")
  if (/^\d+\.\d{1,2}$/.test(str)) {
    return Math.round(parseFloat(str)) || 0
  }

  // Strip all non-digit characters. In VNĐ, dots and commas are thousand separators.
  const digits = str.replace(/\D/g, '')
  if (!digits) return 0
  const n = parseInt(digits, 10)
  return isNaN(n) ? 0 : n
}

/**
 * Format a numeric amount to Vietnamese dong string.
 * e.g. 24680000  → "24.680.000 đ"
 * e.g. 12340     → "12.340 đ"
 * e.g. "200.000" → "200.000 đ"
 */
export function formatVND(amount) {
  if (amount === null || amount === undefined || amount === '') return ''
  const n = typeof amount === 'number' ? amount : parseVNDAmount(amount)
  if (isNaN(n)) return ''
  return new Intl.NumberFormat('vi-VN').format(n) + ' đ'
}

/**
 * Convert a USD string like "$12,340.00" or "$860" to VND display string.
 * Uses a rough exchange rate of 25,000 VND per 1 USD (mock data only).
 * e.g. "$12,340" → "308.500.000 đ"
 */
const USD_TO_VND = 25_000

export function usdToVND(usdStr) {
  if (!usdStr) return ''
  const num = parseFloat(String(usdStr).replace(/[^0-9.]/g, ''))
  if (isNaN(num)) return usdStr
  return formatVND(Math.round(num * USD_TO_VND))
}

/**
 * A simpler raw formatter – just adds dots + đ suffix to a plain number string.
 * e.g. "24680000" → "24.680.000 đ"
 */
export function addVNDSuffix(str) {
  if (!str) return ''
  return String(str).trim().endsWith('đ') ? str : str + ' đ'
}

/**
 * Format a numeric value or string for display in a price input field based on currency.
 * - VND: dots for thousands, no decimals. e.g. 350000 -> "350.000"
 * - USD/EUR/GBP: 2 decimal places with dot (.), e.g. 349 -> "349.00", 1250 -> "1,250.00"
 */
export function formatPriceInput(value, currency = 'USD') {
  if (value === null || value === undefined || value === '') return ''

  if (currency === 'VND') {
    const num = typeof value === 'number' ? value : parseFloat(String(value).replace(/,/g, ''))
    if (isNaN(num)) return ''
    if (num === 0) return '0'
    const rounded = Math.round(num)
    const raw = String(rounded)
    return raw.replace(/\B(?=(\d{3})+(?!\d))/g, '.')
  }

  // USD, EUR, GBP
  const n = typeof value === 'number' ? value : parseFloat(String(value).replace(/,/g, ''))
  if (isNaN(n)) return ''
  return n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

/**
 * Handle real-time user typing inside price inputs.
 * Returns { displayStr: string, numericValue: number | '' }
 * - For VND: automatically adds dot (.) every 3 digits as user types.
 * - For USD/EUR/GBP: allows digits and one decimal dot (.).
 */
export function parsePriceTyping(rawInput, currency = 'USD') {
  if (!rawInput || !String(rawInput).trim()) {
    return { displayStr: '', numericValue: '' }
  }

  const str = String(rawInput)

  if (currency === 'VND') {
    // Only digits are kept
    const digits = str.replace(/\D/g, '')
    if (!digits) {
      return { displayStr: '', numericValue: '' }
    }
    const cleanedDigits = digits.replace(/^0+(?=\d)/, '')
    const formatted = cleanedDigits.replace(/\B(?=(\d{3})+(?!\d))/g, '.')
    const num = parseInt(cleanedDigits, 10)
    return {
      displayStr: formatted,
      numericValue: isNaN(num) ? '' : num,
    }
  }

  // USD / EUR / GBP
  // Allow digits and at most one decimal dot (.)
  let cleaned = str.replace(/[^0-9.]/g, '')
  const parts = cleaned.split('.')
  if (parts.length > 2) {
    cleaned = parts[0] + '.' + parts.slice(1).join('')
  }
  // Limit to at most 2 decimal digits
  if (parts.length === 2 && parts[1].length > 2) {
    cleaned = parts[0] + '.' + parts[1].slice(0, 2)
  }

  const num = parseFloat(cleaned)
  return {
    displayStr: cleaned,
    numericValue: isNaN(num) ? '' : num,
  }
}

/**
 * Format profit amount with appropriate currency symbol and dot separator
 * - VND: +₫139.000 or -₫50.000
 * - USD: +$139.00 or -$50.00
 */
export function formatProfitDisplay(profit, currency = 'USD') {
  if (profit === null || profit === undefined || isNaN(profit)) return null
  const symbol = CURRENCY_SYMBOLS[currency] || '$'
  const isNegative = profit < 0
  const absFormatted = formatPriceInput(Math.abs(profit), currency)
  const sign = isNegative ? '-' : '+'
  return `${sign}${symbol}${absFormatted}`
}
