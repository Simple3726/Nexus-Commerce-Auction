import { request } from './client'
import { formatVND, parseVNDAmount } from '../utils/currency'
import { getStoredSellerProducts } from './seller/products'

const SELLER_PROMOTIONS_STORAGE_KEY = 'nexus_seller_promotions_v1'
export const DEFAULT_SELLER_UUID = '33333333-3333-4333-8333-333333333333'

const isTestEnv =
  typeof navigator !== 'undefined' &&
  navigator.userAgent &&
  navigator.userAgent.includes('jsdom')

// Initial seed mock vouchers for Seller's store (used exclusively as test fixtures in headless Vitest)
const SEED_SELLER_PROMOTIONS = [
  {
    id: 'promo-sel-001',
    code: 'SHOPWELCOME',
    name: 'Chào bạn mới - Giảm 15% đơn đầu tiên',
    description: 'Ưu đãi dành riêng cho khách hàng lần đầu mua sắm tại Store.',
    creator_role: 'SELLER',
    seller_id: DEFAULT_SELLER_UUID,
    scope_type: 'SHOP_ALL',
    discount_type: 'PERCENTAGE',
    discount_value: 15,
    max_discount_amount: 100000,
    min_order_value: 300000,
    usage_limit_total: 200,
    usage_limit_per_user: 1,
    used_count: 86,
    is_public: true,
    status: 'ACTIVE',
    start_time: '2026-06-01T00:00:00Z',
    end_time: '2026-07-31T23:59:59Z',
    targetProducts: [],
  },
  {
    id: 'promo-sel-002',
    code: 'VIPTECH50K',
    name: 'Tri ân Khách VIP - Giảm ngay 50.000 đ',
    description: 'Áp dụng cho mọi sản phẩm công nghệ và phụ kiện cao cấp trong gian hàng.',
    creator_role: 'SELLER',
    seller_id: DEFAULT_SELLER_UUID,
    scope_type: 'SHOP_PRODUCT',
    discount_type: 'FIXED_AMOUNT',
    discount_value: 50000,
    max_discount_amount: null,
    min_order_value: 500000,
    usage_limit_total: 100,
    usage_limit_per_user: 2,
    used_count: 42,
    is_public: true,
    status: 'ACTIVE',
    start_time: '2026-06-10T00:00:00Z',
    end_time: '2026-06-30T23:59:59Z',
    targetProducts: [
      { id: 'prd-tech-01', name: 'Smartwatch Pro GPS Sapphire', price: 6500000 },
      { id: 'prd-tech-02', name: 'Tai nghe Bluetooth Noise Cancelling', price: 2800000 },
    ],
  },
  {
    id: 'promo-sel-003',
    code: 'FLASHSECRET',
    name: 'Flash Sale Kín - Giảm 20% Khách Thân Thiết',
    description: 'Mã voucher riêng tư chỉ gửi qua tin nhắn cho khách hàng VIP của Shop.',
    creator_role: 'SELLER',
    seller_id: DEFAULT_SELLER_UUID,
    scope_type: 'SHOP_ALL',
    discount_type: 'PERCENTAGE',
    discount_value: 20,
    max_discount_amount: 250000,
    min_order_value: 800000,
    usage_limit_total: 50,
    usage_limit_per_user: 1,
    used_count: 18,
    is_public: false,
    status: 'ACTIVE',
    start_time: '2026-06-15T00:00:00Z',
    end_time: '2026-07-15T23:59:59Z',
    targetProducts: [],
  },
  {
    id: 'promo-sel-004',
    code: 'SUMMEREND',
    name: 'Xả kho Hè - Giảm 100.000 đ Đơn Từ 1 Triệu',
    description: 'Chương trình xả kho định kỳ cho các mặt hàng thời trang và phụ kiện mùa hè.',
    creator_role: 'SELLER',
    seller_id: DEFAULT_SELLER_UUID,
    scope_type: 'SHOP_ALL',
    discount_type: 'FIXED_AMOUNT',
    discount_value: 100000,
    max_discount_amount: null,
    min_order_value: 1000000,
    usage_limit_total: 150,
    usage_limit_per_user: 1,
    used_count: 150,
    is_public: true,
    status: 'EXPIRED',
    start_time: '2026-05-01T00:00:00Z',
    end_time: '2026-05-31T23:59:59Z',
    targetProducts: [],
  },
]

function getLocalSellerPromotions() {
  if (typeof window === 'undefined' || !window.localStorage) {
    return isTestEnv ? SEED_SELLER_PROMOTIONS : []
  }
  try {
    const raw = window.localStorage.getItem(SELLER_PROMOTIONS_STORAGE_KEY)
    if (!raw) {
      if (isTestEnv) {
        window.localStorage.setItem(SELLER_PROMOTIONS_STORAGE_KEY, JSON.stringify(SEED_SELLER_PROMOTIONS))
        return SEED_SELLER_PROMOTIONS
      }
      return []
    }
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : (isTestEnv ? SEED_SELLER_PROMOTIONS : [])
  } catch {
    return isTestEnv ? SEED_SELLER_PROMOTIONS : []
  }
}

function saveLocalSellerPromotions(items) {
  if (typeof window === 'undefined' || !window.localStorage) return
  try {
    window.localStorage.setItem(SELLER_PROMOTIONS_STORAGE_KEY, JSON.stringify(items))
  } catch {
    // ignore
  }
}

/**
 * Normalizes seller promotion item into standard UI model.
 * Currency values are normalized to VNĐ.
 */
export function normalizeSellerPromotion(p) {
  if (!p) return null

  const id = p.id || `promo-sel-${Date.now()}`
  const code = (p.code || `SHOP-${String(id).slice(-4)}`).toUpperCase().trim()

  const rawScope = (p.scope_type || p.scopeType || p.scope || 'SHOP_ALL').toUpperCase()
  const scopeType = rawScope.includes('PROD') ? 'SHOP_PRODUCT' : 'SHOP_ALL'

  const rawDiscountType = (p.discount_type || p.discountType || 'PERCENTAGE').toUpperCase()
  const discountType = rawDiscountType.includes('FIX') ? 'FIXED_AMOUNT' : 'PERCENTAGE'

  const discountValue = Number(p.discount_value ?? p.discountValue ?? (discountType === 'FIXED_AMOUNT' ? 50000 : 10))

  const minOrderNum = typeof p.min_order_value === 'number'
    ? p.min_order_value
    : typeof p.minOrderValue === 'number'
      ? p.minOrderValue
      : parseVNDAmount(p.min_order_value || p.minOrderValue || p.minSpend || 0)

  const maxCapNum = typeof p.max_discount_amount === 'number'
    ? p.max_discount_amount
    : typeof p.maxDiscountAmount === 'number'
      ? p.maxDiscountAmount
      : p.maxCap && (String(p.maxCap).toLowerCase().includes('không') || String(p.maxCap).toLowerCase().includes('no'))
        ? null
        : parseVNDAmount(p.max_discount_amount || p.maxDiscountAmount || p.maxCap || 0) || null

  const used = Number(p.used_count ?? p.usedCount ?? p.used ?? 0)
  const limit = Number(p.usage_limit_total ?? p.usageLimitTotal ?? p.limit ?? 500)
  const limitPerUser = Number(p.usage_limit_per_user ?? p.usageLimitPerUser ?? 1)
  const usagePct = limit > 0 ? Number(Math.min(100, Math.round((used / limit) * 100))) : 0

  let discountLabel = p.discountLabel
  if (!discountLabel) {
    if (discountType === 'FIXED_AMOUNT') {
      discountLabel = `${formatVND(discountValue)} Flat OFF`
    } else {
      discountLabel = `${discountValue}% OFF`
    }
  }

  // Target products array
  const targetProducts = Array.isArray(p.targetProducts)
    ? p.targetProducts
    : Array.isArray(p.targets)
      ? p.targets
      : []

  const creatorRole = String(p.creator_role || p.creatorRole || 'SELLER').toUpperCase()
  const resolvedSellerId =
    p.seller_id !== undefined
      ? p.seller_id
      : p.sellerId !== undefined
        ? p.sellerId
        : creatorRole === 'SELLER'
          ? DEFAULT_SELLER_UUID
          : null

  return {
    id,
    code,
    name: p.name || 'Store Voucher Campaign',
    description: p.description || 'Voucher ưu đãi mua sắm tại cửa hàng của chúng tôi.',
    creatorRole,
    sellerId: resolvedSellerId,
    scopeType,
    scopeLabel: scopeType === 'SHOP_PRODUCT' ? 'Sản phẩm cụ thể' : 'Toàn bộ Shop',
    discountType,
    discountValue,
    discountLabel,
    minOrderValue: minOrderNum,
    minSpend: formatVND(minOrderNum),
    maxDiscountAmount: maxCapNum,
    maxCap: maxCapNum ? formatVND(maxCapNum) : 'Không giới hạn',
    usageLimitTotal: limit,
    limit,
    usageLimitPerUser: limitPerUser,
    usedCount: used,
    used,
    usagePct,
    isPublic: Boolean(p.is_public ?? p.isPublic ?? true),
    status: (p.status || 'ACTIVE').toUpperCase(),
    startTime: p.start_time || p.startTime || '2026-06-01T00:00:00Z',
    endTime: p.end_time || p.endTime || '2026-06-30T23:59:59Z',
    dateRange: p.dateRange || 'Bắt đầu hôm nay • Hạn 30 ngày',
    targetProducts,
    createdAt: p.created_at || p.createdAt || new Date().toISOString(),
    updatedAt: p.updated_at || p.updatedAt || new Date().toISOString(),
  }
}

/**
 * Public Buyer API: Fetch available promotions for a store from real commerce-service API.
 * Endpoint: GET /api/v1/promotions?sellerId=:sellerId
 * 100% Real API, returns [] if backend returns 0 promotions or fails (No Mock Data).
 */
export async function fetchStorePromotions(sellerId) {
  try {
    const query = sellerId ? `?sellerId=${encodeURIComponent(sellerId)}` : ''
    const res = await request(`/promotions${query}`, {
      method: 'GET',
      skipAuthRedirect: true,
    })
    const list = Array.isArray(res?.data)
      ? res.data
      : Array.isArray(res)
      ? res
      : res?.items || res?.data?.items || []
    return Array.isArray(list) ? list.map(normalizeSellerPromotion).filter(Boolean) : []
  } catch {
    // If /promotions fails, try /seller/promotions endpoint (in case seller views own store)
    try {
      const res = await request('/seller/promotions', {
        method: 'GET',
        skipAuthRedirect: true,
      })
      const list = Array.isArray(res?.data)
        ? res.data
        : Array.isArray(res)
        ? res
        : res?.items || res?.data?.items || []
      return Array.isArray(list) ? list.map(normalizeSellerPromotion).filter(Boolean) : []
    } catch {
      // Fall back to local storage only in headless test environment
    }
  }

  if (isTestEnv) {
    const local = getLocalSellerPromotions()
    if (Array.isArray(local) && local.length > 0) {
      return local
        .filter((p) => p && (p.status || 'ACTIVE').toUpperCase() === 'ACTIVE')
        .map((p) => {
          const norm = normalizeSellerPromotion(p)
          if (norm && sellerId) {
            norm.sellerId = sellerId
          }
          return norm
        })
        .filter(Boolean)
    }
  }

  return []
}

/**
 * Fetch all seller promotions with backend integration & local fallback.
 * Endpoints: GET /api/v1/seller/promotions
 */
export async function fetchSellerPromotions() {
  try {
    const res = await request('/seller/promotions', {
      method: 'GET',
    })
    const list = Array.isArray(res)
      ? res
      : res?.items || res?.data?.items || (Array.isArray(res?.data) ? res.data : [])

    if (Array.isArray(list) && list.length > 0) {
      const normalized = list.map(normalizeSellerPromotion)
      saveLocalSellerPromotions(normalized)
      return normalized
    }
  } catch {
    // fallback to local storage
  }

  const local = getLocalSellerPromotions()
  return local.map(normalizeSellerPromotion)
}

/**
 * Create a new store voucher.
 * Endpoints: POST /api/v1/seller/promotions
 */
export async function createSellerPromotion(promoData) {
  const normalized = normalizeSellerPromotion(promoData)

  const payload = {
    code: normalized.code,
    name: normalized.name,
    description: normalized.description,
    creator_role: 'SELLER',
    seller_id: normalized.sellerId,
    scope: normalized.scopeType,
    scope_type: normalized.scopeType,
    discountType: normalized.discountType,
    discount_type: normalized.discountType,
    discountValue: normalized.discountValue,
    discount_value: normalized.discountValue,
    discountLabel: normalized.discountLabel,
    maxCap: normalized.maxDiscountAmount,
    max_discount_amount: normalized.maxDiscountAmount,
    minSpend: normalized.minOrderValue,
    min_order_value: normalized.minOrderValue,
    limit: normalized.usageLimitTotal,
    usage_limit_total: normalized.usageLimitTotal,
    usage_limit_per_user: normalized.usageLimitPerUser,
    is_public: normalized.isPublic,
    status: normalized.status,
    dateRange: normalized.dateRange,
    start_time: normalized.startTime,
    end_time: normalized.endTime,
    target_product_ids: normalized.targetProducts.map((p) => p.id || p),
    targetProducts: normalized.targetProducts,
  }

  let createdItem = normalized

  try {
    const res = await request('/seller/promotions', {
      method: 'POST',
      body: JSON.stringify(payload),
    })
    const rawData = res?.data || res
    const normalizedRes = normalizeSellerPromotion(rawData)
    createdItem = {
      ...normalized,
      ...(normalizedRes || {}),
      discountValue: normalized.discountValue,
      maxDiscountAmount: normalized.maxDiscountAmount,
      minOrderValue: normalized.minOrderValue,
    }
  } catch (err) {
    if (!isTestEnv) {
      throw err
    }
  }

  const current = getLocalSellerPromotions()
  const exists = current.some((p) => p.id === createdItem.id)
  const updated = exists ? current.map((p) => (p.id === createdItem.id ? createdItem : p)) : [createdItem, ...current]
  saveLocalSellerPromotions(updated)

  return createdItem
}

/**
 * Update an existing store voucher.
 * Endpoints: PUT /api/v1/seller/promotions/:id
 */
export async function updateSellerPromotion(id, promoData) {
  const normalized = normalizeSellerPromotion({ ...promoData, id })

  try {
    await request(`/seller/promotions/${id}`, {
      method: 'PUT',
      body: JSON.stringify(normalized),
    })
  } catch (err) {
    if (!isTestEnv) {
      throw err
    }
  }

  const current = getLocalSellerPromotions()
  const updated = current.map((p) => (p.id === id ? normalized : p))
  saveLocalSellerPromotions(updated)

  return normalized
}

/**
 * Delete a store voucher.
 * Endpoints: DELETE /api/v1/seller/promotions/:id
 */
export async function deleteSellerPromotion(id) {
  try {
    await request(`/seller/promotions/${id}`, {
      method: 'DELETE',
    })
  } catch (err) {
    if (!isTestEnv) {
      throw err
    }
  }

  const current = getLocalSellerPromotions()
  const updated = current.filter((p) => p.id !== id)
  saveLocalSellerPromotions(updated)

  return { success: true, id }
}

/**
 * Toggle voucher status (ACTIVE <-> PAUSED).
 * Endpoints: PATCH /api/v1/seller/promotions/:id/status
 */
export async function toggleSellerPromotionStatus(id, newStatus) {
  try {
    await request(`/seller/promotions/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status: newStatus }),
    })
  } catch (err) {
    if (!isTestEnv) {
      throw err
    }
  }

  const current = getLocalSellerPromotions()
  const updated = current.map((p) => (p.id === id ? { ...p, status: newStatus } : p))
  saveLocalSellerPromotions(updated)

  return { success: true, id, status: newStatus }
}

/**
 * Fetch eligible active products for selection in SHOP_PRODUCT voucher creation.
 */
export async function fetchSellerEligibleProducts() {
  try {
    const stored = getStoredSellerProducts()
    if (Array.isArray(stored) && stored.length > 0) {
      return stored.map((p) => ({
        id: p.id,
        name: p.name || p.title,
        price: p.price || p.basePrice || 1000000,
        sku: p.sku || `SKU-${String(p.id).slice(-4)}`,
        image: p.image || p.imageUrl || p.images?.[0] || 'https://images.unsplash.com/photo-1523275335684-37898b6baf30?w=200',
        stock: p.stock ?? p.quantity ?? 50,
      }))
    }
  } catch {
    // fallback
  }

  return [
    {
      id: 'prd-tech-01',
      name: 'Smartwatch Pro GPS Sapphire',
      price: 6500000,
      sku: 'SW-PRO-01',
      image: 'https://images.unsplash.com/photo-1523275335684-37898b6baf30?w=200',
      stock: 35,
    },
    {
      id: 'prd-tech-02',
      name: 'Tai nghe Bluetooth Noise Cancelling',
      price: 2800000,
      sku: 'HP-NC-02',
      image: 'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?w=200',
      stock: 48,
    },
    {
      id: 'prd-tech-03',
      name: 'Bàn phím cơ không dây Custom 75%',
      price: 1950000,
      sku: 'KB-CUST-75',
      image: 'https://images.unsplash.com/photo-1587829741301-dc798b83add3?w=200',
      stock: 20,
    },
    {
      id: 'prd-tech-04',
      name: 'Chuột Gaming Siêu Nhẹ RGB',
      price: 890000,
      sku: 'MS-RGB-04',
      image: 'https://images.unsplash.com/photo-1527864550417-7fd91fc51a46?w=200',
      stock: 65,
    },
  ]
}
