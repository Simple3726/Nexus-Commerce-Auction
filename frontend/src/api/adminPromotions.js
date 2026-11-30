import { request } from './client'
import { formatVND, parseVNDAmount } from '../utils/currency'

/**
 * Normalizes promotion object from backend format into standard UI shape.
 * All financial numbers are formatted in Vietnamese Dong (VND).
 */
export function normalizeAdminPromotion(p) {
  if (!p) return null

  const id = p.id || `promo-${Date.now()}`
  const code = (p.code || `PROMO-${String(id).slice(-4)}`).toUpperCase().trim()

  const rawScope = (p.scope || p.scope_type || 'GLOBAL').toUpperCase()
  let scope = 'GLOBAL'
  if (rawScope === 'SHIPPING' || rawScope === 'LOGISTICS') {
    scope = 'SHIPPING'
  } else if (rawScope === 'CATEGORY') {
    scope = 'CATEGORY'
  }

  const rawType = (p.discountType || p.discount_type || 'PERCENTAGE').toUpperCase()
  let discountType
  if (rawType.includes('SHIP')) {
    discountType = 'FREE_SHIPPING'
  } else if (rawType.includes('FIX')) {
    discountType = 'FIXED'
  } else {
    discountType = 'PERCENTAGE'
  }

  const discountValue = Number(
    p.discountValue ?? p.discount_value ?? (discountType === 'FREE_SHIPPING' ? 100 : discountType === 'FIXED' ? 50000 : 10)
  )

  let discountLabel = p.discountLabel
  if (!discountLabel) {
    if (discountType === 'FREE_SHIPPING') {
      discountLabel = p.shippingOptions?.freeShipType === 'PARTIAL_FIXED'
        ? `Giảm ${formatVND(discountValue)} tiền ship`
        : p.shippingOptions?.freeShipType === 'PARTIAL_PERCENT'
          ? `Giảm ${discountValue}% phí ship`
          : 'Miễn phí vận chuyển (Free Ship)'
    } else if (discountType === 'FIXED') {
      discountLabel = `${formatVND(discountValue)} Flat OFF`
    } else {
      discountLabel = `${discountValue}% OFF`
    }
  }

  const minSpendNum = typeof p.minSpend === 'number'
    ? p.minSpend
    : typeof p.min_spend === 'number'
      ? p.min_spend
      : parseVNDAmount(p.minSpend || p.min_spend || 0)

  const maxCapNum = typeof p.maxCap === 'number'
    ? p.maxCap
    : typeof p.max_cap === 'number'
      ? p.max_cap
      : p.maxCap && (String(p.maxCap).toLowerCase().includes('không') || String(p.maxCap).toLowerCase().includes('no'))
        ? null
        : parseVNDAmount(p.maxCap || p.max_cap || 0) || null

  const used = Number(p.used ?? p.used_count ?? 0)
  const limit = Number(p.limit ?? p.total_limit ?? 500)
  const usagePct = limit > 0 ? Number(Math.min(100, Math.round((used / limit) * 100))) : 0

  return {
    id,
    code,
    name: p.name || 'Chiến dịch Khuyến mãi',
    description: p.description || 'Voucher ưu đãi dành cho khách hàng xác thực.',
    scope,
    discountType,
    discountValue,
    discountLabel,
    minSpend: formatVND(minSpendNum),
    minSpendValue: minSpendNum,
    maxCap: maxCapNum ? formatVND(maxCapNum) : 'Không giới hạn',
    maxCapValue: maxCapNum,
    used,
    limit,
    usagePct,
    status: (p.status || 'ACTIVE').toUpperCase(),
    dateRange: p.dateRange || 'Bắt đầu hôm nay • Hạn 30 ngày',
    startDate: p.startDate || p.start_time || '2026-06-01',
    endDate: p.endDate || p.end_time || '2026-06-30',
    timeStatus: p.status === 'PAUSED' ? 'Đang tạm dừng' : 'Đang hoạt động',
    timeColor: p.status === 'PAUSED' ? 'text-amber-700 font-medium' : 'text-emerald-700 font-medium',

    // Category targets
    categoryTargets: {
      categoryIds: Array.isArray(p.categoryTargets?.categoryIds)
        ? p.categoryTargets.categoryIds
        : Array.isArray(p.categoryIds)
          ? p.categoryIds
          : [],
      categoryNames: Array.isArray(p.categoryTargets?.categoryNames)
        ? p.categoryTargets.categoryNames
        : Array.isArray(p.categoryNames)
          ? p.categoryNames
          : Array.isArray(p.categories) && p.categories[0] !== 'All Global Categories'
            ? p.categories
            : [],
    },
    categories: Array.isArray(p.categories) ? p.categories : ['Tất cả Danh mục Toàn sàn'],

    // Shipping options
    shippingOptions: {
      carrier: p.shippingOptions?.carrier || p.carrier || 'ALL',
      freeShipType: p.shippingOptions?.freeShipType || p.freeShipType || 'FULL',
      maxShippingDiscount: Number(p.shippingOptions?.maxShippingDiscount || p.maxShippingDiscount || 30000),
    },

    targetAudience: p.targetAudience || p.audience || 'Tất cả khách hàng xác thực',
    audience: p.audience || 'all',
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

  return list.map(normalizeAdminPromotion).filter(Boolean)
}

/**
 * Create a new promotion campaign.
 * Endpoints: POST /api/v1/admin/promotions
 */
export async function createAdminPromotion(promoData) {
  const normalized = normalizeAdminPromotion(promoData)

  const payload = {
    code: normalized.code,
    name: normalized.name,
    description: normalized.description,
    discountType: normalized.discountType,
    discountValue: normalized.discountValue,
    discountLabel: normalized.discountLabel,
    minSpend: normalized.minSpend,
    maxCap: normalized.maxCap,
    limit: normalized.limit,
    status: normalized.status,
    dateRange: normalized.dateRange,
    scope: normalized.scope,
    categories: normalized.categories,
    categoryIds: normalized.categoryTargets.categoryIds,
    categoryNames: normalized.categoryTargets.categoryNames,
    shippingOptions: normalized.shippingOptions,
    targetAudience: normalized.targetAudience,
    audience: normalized.audience,
  }

  const res = await request('/admin/promotions', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
  const rawData = res?.data || res
  return normalizeAdminPromotion(rawData) || normalized
}

/**
 * Update an existing promotion campaign.
 * Endpoints: PUT /api/v1/admin/promotions/:id
 */
export async function updateAdminPromotion(id, promoData) {
  const normalized = normalizeAdminPromotion({ ...promoData, id })

  const res = await request(`/admin/promotions/${id}`, {
    method: 'PUT',
    body: JSON.stringify(normalized),
  })

  const rawData = res?.data && typeof res.data === 'object' ? res.data : null
  return rawData ? normalizeAdminPromotion({ ...normalized, ...rawData, id }) : normalized
}

/**
 * Delete / deactivate a promotion campaign.
 * Endpoints: DELETE /api/v1/admin/promotions/:id
 */
export async function deleteAdminPromotion(id) {
  await request(`/admin/promotions/${id}`, {
    method: 'DELETE',
  })

  return { success: true, id }
}

/**
 * Toggle promotion status (ACTIVE <-> PAUSED).
 * Endpoints: PATCH /api/v1/admin/promotions/:id/status
 */
export async function toggleAdminPromotionStatus(id, newStatus) {
  await request(`/admin/promotions/${id}/status`, {
    method: 'PATCH',
    body: JSON.stringify({ status: newStatus }),
  })

  return { success: true, id, status: newStatus }
}
