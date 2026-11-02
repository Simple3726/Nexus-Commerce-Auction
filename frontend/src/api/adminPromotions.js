import { request } from './client'

/**
 * Normalizes promotion object from backend/mock format into standard UI shape.
 */
export function normalizeAdminPromotion(p) {
  if (!p) return null

  const id = p.id || `promo-${Date.now()}`
  const code = (p.code || `PROMO-${String(id).slice(-4)}`).toUpperCase()

  return {
    id,
    code,
    name: p.name || 'Promotion Campaign',
    discountType: p.discountType || (p.discount_type || 'PERCENTAGE').toUpperCase(),
    discountValue: Number(p.discountValue ?? p.discount_value ?? 10),
    discountLabel: p.discountLabel || `${p.discountValue ?? p.discount_value ?? 10}% OFF`,
    minSpend: p.minSpend || (p.min_spend ? `$${Number(p.min_spend).toFixed(2)}` : '$0.00'),
    maxCap: p.maxCap || (p.max_cap ? `$${Number(p.max_cap).toFixed(2)}` : 'No Cap'),
    used: Number(p.used ?? p.used_count ?? 0),
    limit: Number(p.limit ?? p.total_limit ?? 500),
    usagePct: Number(p.usagePct ?? Math.min(100, Math.round(((p.used || 0) / (p.limit || 500)) * 100))),
    status: (p.status || 'ACTIVE').toUpperCase(),
    dateRange: p.dateRange || 'Starts Today • Ends in 30 Days',
    scope: p.scope || 'GLOBAL',
    categories: Array.isArray(p.categories) ? p.categories : ['All Global Categories'],
    targetAudience: p.targetAudience || 'All Verified Customers',
    createdAt: p.createdAt || p.created_at || new Date().toISOString(),
    updatedAt: p.updatedAt || p.updated_at || new Date().toISOString(),
  }
}

/**
 * Fetch all admin promotions from backend.
 * Endpoints: GET /api/v1/admin/promotions
 */
export async function fetchAdminPromotions() {
  const res = await request('/admin/promotions', {
    method: 'GET',
  })

  const list = Array.isArray(res)
    ? res
    : res?.items || res?.data?.items || (Array.isArray(res?.data) ? res.data : [])

  if (!Array.isArray(list)) {
    return []
  }

  return list.map(normalizeAdminPromotion)
}

/**
 * Create a new promotion campaign.
 * Endpoints: POST /api/v1/admin/promotions
 */
export async function createAdminPromotion(promoData) {
  const payload = {
    code: (promoData.code || '').toUpperCase().trim(),
    name: (promoData.name || '').trim(),
    discountType: promoData.discountType || 'PERCENTAGE',
    discountValue: Number(promoData.discountValue || 10),
    discountLabel: promoData.discountLabel || `${promoData.discountValue || 10}% OFF`,
    minSpend: promoData.minSpend || '$0.00',
    maxCap: promoData.maxCap || '$100.00',
    limit: Number(promoData.limit || 500),
    status: promoData.status || 'ACTIVE',
    dateRange: promoData.dateRange || 'Starts Today • Ends in 30 Days',
    scope: promoData.scope || 'GLOBAL',
    categories: Array.isArray(promoData.categories) ? promoData.categories : ['All Global Categories'],
    targetAudience: promoData.targetAudience || 'All Verified Customers',
  }

  const res = await request('/admin/promotions', {
    method: 'POST',
    body: JSON.stringify(payload),
  })

  const rawData = res?.data || res
  return normalizeAdminPromotion(rawData)
}
