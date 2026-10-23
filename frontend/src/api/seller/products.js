import { request } from '../client'
import { INITIAL_SELLER_PRODUCTS } from './products.mock'
import { getAuthUser } from '../../utils/auth'
import { getStoredSellerCategories } from './categories'

const STORAGE_KEY = 'nexus_seller_products'
export const DEFAULT_CATEGORY_UUID = '22222222-2222-4222-8222-222222222222'
export const DEFAULT_SELLER_UUID = '33333333-3333-4333-8333-333333333333'

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export function isUuid(val) {
  return typeof val === 'string' && UUID_REGEX.test(val)
}

const FAKE_MOCK_CATEGORY_IDS = new Set([
  'c1a2b3c4-d5e6-7f8a-9b0c-1d2e3f4a5b6c',
  'c2b3c4d5-e6f7-8a9b-0c1d-2e3f4a5b6c7d',
  'c3c4d5e6-f7a8-9b0c-1d2e-3f4a5b6c7d8e',
  'cat_real_estate',
  'cat_jobs',
  'cat_fashion_watches',
])

/**
 * Resolves a valid category UUID existing in the database.
 * If rawCategoryId is a valid UUID and not in mock list:
 * - If it's DEFAULT_CATEGORY_UUID but the active seller is not DEFAULT_SELLER_UUID,
 *   looks up an owned store category to avoid STORE_CATEGORY_OWNER_MISMATCH.
 * If rawCategoryId is mock, resolves to the seller's store category or DEFAULT_CATEGORY_UUID.
 */
export function resolveCategoryId(rawCategoryId, sellerId) {
  const activeSellerId = sellerId || getActiveSellerId()

  if (rawCategoryId && isUuid(rawCategoryId) && !FAKE_MOCK_CATEGORY_IDS.has(rawCategoryId)) {
    if (rawCategoryId === DEFAULT_CATEGORY_UUID) {
      if (!activeSellerId || activeSellerId === DEFAULT_SELLER_UUID) {
        return DEFAULT_CATEGORY_UUID
      }
      try {
        const stored = typeof getStoredSellerCategories === 'function' ? getStoredSellerCategories() : []
        const ownCat = stored.find(
          (c) => (c.sellerId === activeSellerId || c.seller_id === activeSellerId) && isUuid(c.id)
        )
        if (ownCat) {
          return ownCat.id
        }
      } catch {
        // continue
      }
    }
    return rawCategoryId
  }

  // If active seller is NOT the default seed seller, prioritize their own store category
  if (activeSellerId && activeSellerId !== DEFAULT_SELLER_UUID) {
    try {
      const stored = typeof getStoredSellerCategories === 'function' ? getStoredSellerCategories() : []
      const ownCat = stored.find(
        (c) => (c.sellerId === activeSellerId || c.seller_id === activeSellerId) && isUuid(c.id)
      )
      if (ownCat) {
        return ownCat.id
      }
    } catch {
      // continue
    }
  }

  return DEFAULT_CATEGORY_UUID
}

/**
 * Resolves current seller ID from authenticated user session or JWT token.
 * Aligns with backend ProductController.resolveTargetSeller() which verifies:
 * actorId.equals(requestedSellerId) for SELLER role.
 */
export function getActiveSellerId(overrideSellerId) {
  // 1. Try getAuthUser() from auth utility
  try {
    const authUser = typeof getAuthUser === 'function' ? getAuthUser() : null
    if (authUser?.id && isUuid(authUser.id)) {
      return authUser.id
    }
  } catch {
    // continue
  }

  // 2. Decode sub claim directly from access_token cookie
  if (typeof document !== 'undefined') {
    try {
      const match = document.cookie.match(new RegExp('(^| )access_token=([^;]+)'))
      const token = match ? decodeURIComponent(match[2]) : null
      if (token) {
        const parts = token.split('.')
        if (parts.length >= 2) {
          const base64Url = parts[1]
          const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/')
          const payload = JSON.parse(
            decodeURIComponent(
              window
                .atob(base64)
                .split('')
                .map((c) => '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2))
                .join('')
            )
          )
          if (payload?.sub && isUuid(payload.sub)) {
            return payload.sub
          }
        }
      }
    } catch {
      // continue
    }
  }

  // 3. Try nexus_user in localStorage
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      const savedUser = JSON.parse(window.localStorage.getItem('nexus_user') || '{}')
      if (savedUser?.id && isUuid(savedUser.id)) {
        return savedUser.id
      }
    } catch {
      // continue
    }
  }

  // 4. Explicit override UUID if passed
  if (isUuid(overrideSellerId)) {
    return overrideSellerId
  }

  // 5. Default dev fallback
  return DEFAULT_SELLER_UUID
}

/**
 * Get stored seller products from localStorage or default mocks.
 */
export function getStoredSellerProducts() {
  if (typeof window === 'undefined' || !window.localStorage) {
    return [...INITIAL_SELLER_PRODUCTS]
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return [...INITIAL_SELLER_PRODUCTS]
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : [...INITIAL_SELLER_PRODUCTS]
  } catch {
    return [...INITIAL_SELLER_PRODUCTS]
  }
}

/**
 * Fetch seller products directly from Backend catalog-service (GET /api/v1/products).
 * Merges with local storage cache for smooth offline/dev operation.
 */
export async function getSellerProducts(params = {}) {
  const localList = getStoredSellerProducts()
  try {
    const queryParams = new URLSearchParams()
    queryParams.append('page', params.page || 1)
    queryParams.append('limit', params.limit || 50)
    queryParams.append('sort', params.sort || 'newest')

    const res = await request(`/products?${queryParams.toString()}`, {
      method: 'GET',
    })

    const items = res?.items || res?.data?.items
    if (Array.isArray(items) && items.length > 0) {
      const mapped = items.map((p) => ({
        id: p.id,
        name: p.name,
        sku: p.sku || `NX-${p.id.slice(0, 8).toUpperCase()}`,
        category: p.category?.name || 'Electronics',
        condition: p.condition || 'NEW',
        displayPrice: p.display_price ?? p.displayPrice ?? 0,
        compareAtPrice: p.original_price ?? p.compareAtPrice ?? null,
        stock: p.stock ?? 10,
        lowStockThreshold: 5,
        status: p.status || 'ACTIVE',
        isAuctionEnabled: Boolean(p.is_auction_enabled ?? p.isAuctionEnabled),
        currentBid: p.current_bid ?? null,
        bidCount: p.bid_count ?? 0,
        thumbnail:
          p.thumbnail ||
          'https://images.unsplash.com/photo-1524805444758-089113d48a6d?auto=format&fit=crop&w=400&q=80',
        salesCount: p.sales_count ?? 0,
        createdAt: p.created_at || new Date().toISOString(),
        rating: p.rating ?? 5.0,
      }))

      // Merge: backend products + any extra local-only products
      const backendIds = new Set(mapped.map((m) => m.id))
      const extraLocal = localList.filter((l) => !backendIds.has(l.id))
      const merged = [...extraLocal, ...mapped]

      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(merged))
      }
      return merged
    }
  } catch (err) {
    console.info('Backend product list API offline, using local store:', err?.message || err)
  }

  return getStoredSellerProducts()
}

/**
 * Create a new product.
 * Calls Backend: POST /api/v1/products
 * If status is ACTIVE, transitions from DRAFT to ACTIVE via PATCH /api/v1/products/{id}.
 */
/**
 * Check if the backend error is due to catalog-service being offline/unreachable
 * (e.g. Vite proxy returning 502 Bad Gateway, 503, 504, 500 ECONNREFUSED, or network error 0).
 */
export function isBackendOffline(err) {
  if (!err) return true
  // Network connection failed
  if (err.status === 0 || err.code === 'NETWORK_ERROR') return true
  // Vite proxy / Gateway errors when port 8082 is not running
  if (err.status === 502 || err.status === 503 || err.status === 504) return true
  // Proxy ECONNREFUSED returns 500 or standard error message
  if (err.status === 500) {
    const msg = (err.message || '').toLowerCase()
    if (
      msg.includes('econnrefused') ||
      msg.includes('gateway') ||
      msg.includes('an error occurred') ||
      msg.includes('failed to fetch')
    ) {
      return true
    }
  }
  return false
}

export async function createSellerProduct(product) {
  let backendResponse = null
  const price = parseFloat(product.displayPrice || product.display_price) || 0

  const sellerId = getActiveSellerId(product.sellerId)
  const categoryId = resolveCategoryId(product.categoryId || product.category_id, sellerId)

  const payload = {
    categoryId,
    sellerId,
    name: (product.name || '').trim(),
    description: product.description || '',
    condition: product.condition || 'NEW',
    displayPrice: price,
    currency: 'VND',
    isAuctionEnabled: Boolean(product.isAuctionEnabled ?? product.is_auction_enabled),
  }

  try {
    backendResponse = await request('/products', {
      method: 'POST',
      body: JSON.stringify(payload),
    })

    // If requested status is ACTIVE, transition DRAFT -> ACTIVE
    if (backendResponse?.id && product.status === 'ACTIVE') {
      try {
        await request(`/products/${backendResponse.id}`, {
          method: 'PATCH',
          body: JSON.stringify({ status: 'ACTIVE' }),
        })
        backendResponse.status = 'ACTIVE'
      } catch (patchErr) {
        console.warn('Failed to activate newly created product:', patchErr?.message || patchErr)
      }
    }
  } catch (apiErr) {
    console.warn('Backend create product API error:', apiErr?.message || apiErr)

    // Check if error is category ownership / mapping conflict
    const errMsg = (apiErr?.message || '').toLowerCase()
    const isCategoryPolicyError =
      errMsg.includes('seller does not own the store category') ||
      errMsg.includes('store_category_owner_mismatch') ||
      errMsg.includes('category must have an approved global mapping') ||
      errMsg.includes('products cannot be directly assigned to global categories') ||
      errMsg.includes('category_hierarchy_invalid')

    if (isCategoryPolicyError) {
      if (product.status === 'DRAFT') {
        // Preserving draft locally so seller work is never lost
        console.info('Category owner mismatch or mapping unapproved in backend; preserving draft in local storage.')
      } else {
        const error = new Error(
          'Không thể đăng bán: Danh mục đã chọn không thuộc quyền sở hữu của gian hàng bạn hoặc chưa được Admin phê duyệt (STORE Category Approved). Vui lòng chọn hoặc tạo Danh mục Cửa hàng của bạn!'
        )
        error.status = apiErr.status || 400
        error.code = 'STORE_CATEGORY_OWNER_MISMATCH'
        throw error
      }
    } else if (apiErr?.status && !isBackendOffline(apiErr)) {
      throw apiErr
    } else {
      // For 502 Bad Gateway / offline dev server / proxy error, save seamlessly to local store
      console.info('Catalog backend unreachable on port 8082, saving locally:', apiErr?.message || apiErr)
    }
  }

  const current = getStoredSellerProducts()
  const newProduct = {
    ...product,
    id: backendResponse?.id || product.id || `prod-${Date.now()}`,
    status: backendResponse?.status || product.status || 'DRAFT',
    sellerId,
    categoryId,
    createdAt: product.createdAt || new Date().toISOString(),
  }

  const updated = [newProduct, ...current]
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(updated))
      window.dispatchEvent(new CustomEvent('nexus_seller_products_updated', { detail: updated }))
    } catch {
      // ignore
    }
  }

  return newProduct
}

/**
 * Update product (supports partial update & status toggle DRAFT <-> ACTIVE).
 * Calls Backend: PATCH /api/v1/products/{id}
 */
export async function updateSellerProduct(id, updates) {
  if (isUuid(id)) {
    try {
      const payload = {}
      if (updates.name) payload.name = updates.name.trim()
      if (updates.description !== undefined) payload.description = updates.description
      if (updates.condition) payload.condition = updates.condition
      if (updates.displayPrice !== undefined || updates.display_price !== undefined) {
        payload.displayPrice = parseFloat(updates.displayPrice || updates.display_price)
      }
      if (updates.isAuctionEnabled !== undefined || updates.is_auction_enabled !== undefined) {
        payload.isAuctionEnabled = Boolean(updates.isAuctionEnabled ?? updates.is_auction_enabled)
      }
      if (updates.status) payload.status = updates.status

      await request(`/products/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      })
    } catch (err) {
      console.info('Backend update product API offline, updating locally:', err?.message || err)
    }
  }

  const current = getStoredSellerProducts()
  const updated = current.map((p) => (p.id === id ? { ...p, ...updates } : p))
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(updated))
      window.dispatchEvent(new CustomEvent('nexus_seller_products_updated', { detail: updated }))
    } catch {
      // ignore
    }
  }
  return updated
}

/**
 * Soft delete product.
 * Calls Backend: DELETE /api/v1/products/{id}
 */
export async function deleteSellerProduct(idOrIds) {
  const ids = Array.isArray(idOrIds) ? idOrIds : [idOrIds]

  for (const id of ids) {
    if (isUuid(id)) {
      try {
        await request(`/products/${id}`, {
          method: 'DELETE',
        })
      } catch (err) {
        console.info('Backend delete product API offline, deleting locally:', err?.message || err)
      }
    }
  }

  const current = getStoredSellerProducts()
  const updated = current.filter((p) => !ids.includes(p.id))
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(updated))
      window.dispatchEvent(new CustomEvent('nexus_seller_products_updated', { detail: updated }))
    } catch {
      // ignore
    }
  }
  return updated
}

/**
 * Compatibility aliases for existing callers
 */
export const saveSellerProduct = createSellerProduct
export const updateStoredSellerProduct = updateSellerProduct
export const deleteStoredSellerProduct = deleteSellerProduct
export function resetStoredSellerProducts() {
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      window.localStorage.removeItem(STORAGE_KEY)
    } catch {
      // ignore
    }
  }
  return [...INITIAL_SELLER_PRODUCTS]
}
