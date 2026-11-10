/**
 * Auto-generate clean, unique SKU string for variants and products.
 * Format: NX-<PROD_PREFIX>-<VAR_PREFIX>-<RANDOM_CODE>
 *
 * @param {string} productTitle
 * @param {string} variantName
 * @param {number} index
 * @returns {string}
 */
export function generateSku(productTitle = '', variantName = '', index = 0) {
  const clean = (str) =>
    (str || '')
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, '')
  const titlePart = clean(productTitle).slice(0, 6) || 'PROD'
  const varPart = clean(variantName).slice(0, 4) || `V${index + 1}`
  const rand = Math.random().toString(36).substring(2, 6).toUpperCase()
  return `NX-${titlePart}-${varPart}-${rand}`
}

