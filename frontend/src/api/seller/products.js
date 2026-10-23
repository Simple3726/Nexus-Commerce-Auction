import { request } from '../client'
import { INITIAL_SELLER_PRODUCTS } from './products.mock'

const STORAGE_KEY = 'nexus_seller_products'
const DEFAULT_CATEGORY_UUID = '22222222-2222-4222-8222-222222222222'
const DEFAULT_SELLER_UUID = '33333333-3333-4333-8333-333333333333'

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

function isUuid(val) {
  return typeof val === 'string' && UUID_REGEX.test(val)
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

  return localList
}

/**
 * Create a new product.
 * Calls Backend: POST /api/v1/products
 * If status is ACTIVE, transitions from DRAFT to ACTIVE via PATCH /api/v1/products/{id}.
 */
export async function createSellerProduct(product) {
  let backendResponse = null
  const price = parseFloat(product.displayPrice || product.display_price) || 0

  const payload = {
    categoryId: isUuid(product.categoryId)
      ? product.categoryId
      : isUuid(product.category_id)
      ? product.category_id
      : DEFAULT_CATEGORY_UUID,
    sellerId: isUuid(product.sellerId) ? product.sellerId : DEFAULT_SELLER_UUID,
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
    console.info('Backend create product API offline, saving locally:', apiErr?.message || apiErr)
  }

  const current = getStoredSellerProducts()
  const newProduct = {
    ...product,
    id: backendResponse?.id || product.id || `prod-${Date.now()}`,
    status: backendResponse?.status || product.status || 'DRAFT',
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
