/**
 * Date formatting utilities for Vietnamese locale (DD/MM/YYYY)
 */

/**
 * Format ISO string (YYYY-MM-DD or full ISO) to "DD/MM/YYYY" (Ngày/Tháng/Năm)
 */
export function formatToDDMMYYYY(isoStr) {
  if (!isoStr) return ''
  const clean = String(isoStr).slice(0, 10)
  const parts = clean.split('-')
  if (parts.length === 3 && parts[0].length === 4) {
    return `${parts[2]}/${parts[1]}/${parts[0]}`
  }
  return String(isoStr)
}

/**
 * Convert "DD/MM/YYYY" string to ISO "YYYY-MM-DD"
 */
export function formatToYYYYMMDD(ddmmyyyy) {
  if (!ddmmyyyy) return ''
  const parts = String(ddmmyyyy).trim().split('/')
  if (parts.length === 3 && parts[0].length === 2 && parts[1].length === 2 && parts[2].length === 4) {
    return `${parts[2]}-${parts[1]}-${parts[0]}`
  }
  return null
}

