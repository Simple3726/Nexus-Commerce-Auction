/**
 * Currency utilities for NEXUS – Vietnamese Dong (VND)
 * Format: xxx.xxx.xxx đ  (dots as thousand separators, đ suffix)
 */

/**
 * Format a numeric amount to Vietnamese dong string.
 * e.g. 24680000  → "24.680.000 đ"
 * e.g. 12340     → "12.340 đ"
 */
export function formatVND(amount) {
  if (amount === null || amount === undefined) return ''
  const n = typeof amount === 'string' ? Number(amount.replace(/[^0-9.-]/g, '')) : amount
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
