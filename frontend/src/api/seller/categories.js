import { request } from '../client'
import { getAuthUser } from '../../utils/auth'

export const DEFAULT_SELLER_UUID = '33333333-3333-4333-8333-333333333333'
export const DEFAULT_CATEGORY_UUID = '22222222-2222-4222-8222-222222222222'

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export function isUuid(val) {
  return typeof val === 'string' && UUID_REGEX.test(val)
}

export function generateUuid() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0
    const v = c === 'x' ? r : (r & 0x3) | 0x8
    return v.toString(16)
  })
}

export function toSlug(str) {
  if (!str) return ''
  return str
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd')
    .replace(/[^a-z0-9\s-]/g, '')
    .trim()
    .replace(/[\s_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

function extractProposedPath(reason) {
  if (!reason || typeof reason !== 'string') return null
  const match = reason.match(/\[(?:CÂY ĐỀ XUẤT|PROPOSED_TREE):\s*([^\]]+)\]/i)
  return match && match[1] ? match[1].trim() : null
}

export const DEFAULT_GLOBAL_MAPPING_OPTIONS = [
  {
    id: '00000000-0000-0000-0000-000000000002',
    name: 'Precision Audio & Studio Gear',
    level: 1,
    suggestedTypes: ['Noise-Cancelling', 'Wireless', 'Bluetooth', 'Over-Ear'],
  },
  {
    id: '00000000-0000-0000-0000-000000000003',
    name: 'Keyboards & Peripherals',
    level: 1,
    suggestedTypes: ['Wireless', 'Mechanical', 'Bluetooth 5.2', 'Hot-Swap PCB'],
  },
  {
    id: '22222222-2222-4222-8222-222222222222',
    name: 'Planar Magnetic Headphones',
    level: 1,
    suggestedTypes: ['Audiophile', 'Open-Back', 'Studio Reference'],
  },
  {
    id: '00000000-0000-0000-0000-000000000001',
    name: 'General Category',
    level: 1,
    suggestedTypes: ['Standard', 'Retail'],
  },
]

/**
 * Fetch live GLOBAL categories directly from Backend catalog-service (GET /api/v1/categories?scope=GLOBAL&limit=100).
 */
export async function getGlobalMappingOptions() {
  try {
    const res = await request('/categories?scope=GLOBAL&limit=100', {
      method: 'GET',
    })
    const items = res?.items || res?.data?.items || res?.data || (Array.isArray(res) ? res : [])
    if (Array.isArray(items) && items.length > 0) {
      return items.map((cat) => ({
        id: cat.id,
        name: cat.name,
        level: cat.level || 1,
        parentId: cat.parentId || cat.parent_id || null,
        suggestedTypes: cat.suggestedTypes || [],
      }))
    }
  } catch (err) {
    console.info('Backend global categories API notice:', err?.message || err)
  }
  return DEFAULT_GLOBAL_MAPPING_OPTIONS
}

export const DEFAULT_STORE_CATEGORIES = [
  {
    id: '38f6fc85-5060-4e71-bfec-7754443e1001',
    storeCategoryId: '38f6fc85-5060-4e71-bfec-7754443e1001',
    name: 'Audio & Acoustics Studio',
    globalCategoryId: '00000000-0000-0000-0000-000000000002',
    globalCategoryName: 'Precision Audio & Studio Gear',
    status: 'APPROVED',
    suggestedTypes: [
      'Noise-Cancelling',
      'Wireless',
      'Over-Ear',
      'In-Ear',
      'True Wireless (TWS)',
      'Open-Back',
      'Closed-Back',
      'Bluetooth',
    ],
  },
  {
    id: '22222222-2222-4222-8222-222222222222',
    storeCategoryId: '22222222-2222-4222-8222-222222222222',
    name: 'Electronics > Audio > Headphones',
    status: 'APPROVED',
    suggestedTypes: ['Noise-Cancelling', 'Wireless'],
  },
]

export const FALLBACK_THREE_LEVEL_OPTIONS = DEFAULT_STORE_CATEGORIES.map((sc) => ({
  id: sc.id,
  label: sc.name,
  name: sc.name,
  icon: 'store',
  isStoreCategory: true,
  suggestedTypes: sc.suggestedTypes || [],
}))

export async function fetchThreeLevelCategories() {
  try {
    const cats = await getSellerStoreCategories()
    return Array.isArray(cats) && cats.length > 0 ? cats : DEFAULT_STORE_CATEGORIES
  } catch {
    return DEFAULT_STORE_CATEGORIES
  }
}


const STORAGE_KEY = 'nexus_seller_categories'

/**
 * Retrieve stored categories from local storage.
 */
export function getStoredSellerCategories() {
  if (typeof window !== 'undefined') {
    try {
      const raw = localStorage.getItem(STORAGE_KEY)
      if (raw) {
        const parsed = JSON.parse(raw)
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed
        }
      }
    } catch {
      // continue
    }
  }
  return []
}

/**
 * Fetch seller store categories directly from Backend catalog-service (GET /api/v1/categories?scope=STORE).
 * Automatically merges backend categories with local pending categories so that newly created
 * categories are never lost on reload.
 */
export async function getSellerStoreCategories(sellerId) {
  const authUser = typeof getAuthUser === 'function' ? getAuthUser() : null
  const activeSellerId = sellerId || authUser?.id || DEFAULT_SELLER_UUID

  let backendItems = []
  try {
    const res = await request(`/categories?scope=STORE&sellerId=${activeSellerId}`, {
      method: 'GET',
    })
    const items = res?.items || res?.data?.items || res?.data || []
    if (Array.isArray(items) && items.length > 0) {
      backendItems = items
        .filter((cat) => {
          const catSeller = cat.sellerId || cat.seller_id
          return (
            catSeller === activeSellerId ||
            (!catSeller && activeSellerId === DEFAULT_SELLER_UUID)
          )
        })
        .map((cat) => ({
          id: cat.id,
          storeCategoryId: cat.id,
          name: cat.name,
          slug: cat.slug || cat.name?.toLowerCase().replace(/\s+/g, '-'),
          globalCategoryId: cat.globalCategoryId || cat.global_category_id,
          globalCategoryName: cat.globalCategoryName || cat.global_category_name || DEFAULT_GLOBAL_MAPPING_OPTIONS.find((g) => g.id === (cat.globalCategoryId || cat.global_category_id))?.name || '',
          status: cat.status || 'APPROVED',
          isBackendCategory: true,
          sellerId: cat.sellerId || cat.seller_id || activeSellerId,
          suggestedTypes: cat.suggestedTypes || [],
        }))
    }
  } catch (err) {
    console.info('Backend store categories API notice:', err?.message || err)
  }

  // Load locally saved categories (includes newly created and PENDING categories)
  const localItems = getStoredSellerCategories()

  // Merge items: local items first, then server store on top (authoritative for review status)
  const combinedMap = new Map()

  backendItems.forEach((cat) => {
    combinedMap.set(String(cat.id), cat)
  })

  // 1. Load local items into map
  localItems.forEach((cat) => {
    const key = String(cat.id || cat.storeCategoryId)
    if (combinedMap.has(key)) {
      combinedMap.set(key, { ...combinedMap.get(key), ...cat })
    } else {
      combinedMap.set(key, cat)
    }
  })

  // 2. Overlay shared mappings from server store (Admin review status takes priority)
  try {
    const serverRes = await request('/seller/categories?status=ALL&limit=100', {
      method: 'GET',
    })
    const serverList =
      serverRes?.items ||
      serverRes?.data?.items ||
      (Array.isArray(serverRes?.data) ? serverRes.data : Array.isArray(serverRes) ? serverRes : [])
    if (Array.isArray(serverList)) {
      serverList.forEach((cat) => {
        let matchedKey = null
        for (const [key, existing] of combinedMap.entries()) {
          if (
            (existing.id && cat.id && String(existing.id) === String(cat.id)) ||
            (existing.storeCategoryId && cat.storeCategoryId && String(existing.storeCategoryId) === String(cat.storeCategoryId)) ||
            (existing.storeCategoryId && cat.id && String(existing.storeCategoryId) === String(cat.id)) ||
            (existing.id && cat.storeCategoryId && String(existing.id) === String(cat.storeCategoryId)) ||
            (existing.slug && cat.slug && existing.slug === cat.slug) ||
            (existing.name && cat.name && existing.name.trim().toLowerCase() === cat.name.trim().toLowerCase())
          ) {
            matchedKey = key
            break
          }
        }

        if (matchedKey) {
          const existing = combinedMap.get(matchedKey)
          const nameLower = (existing.name || cat.name || '').toLowerCase()
          const isCandle = nameLower.includes('nến') || (existing.slug || cat.slug || '').includes('nen-thom')
          const candleDefault = 'Home & Living › Interior Decor › Scented Candles & Essential Oils'

          const proposed =
            existing.proposedCategoryPath ||
            cat.proposedCategoryPath ||
            extractProposedPath(existing.requestReason) ||
            extractProposedPath(cat.requestReason) ||
            (isCandle ? candleDefault : null)

          const isStalePlaceholder = (n) =>
            !n || n === 'Nexus Standard Taxonomy' || n === 'Global Category' || n === 'Global Catalog'
          const serverGlobalName = !isStalePlaceholder(cat.globalCategoryName) ? cat.globalCategoryName : null
          const existingGlobalName = !isStalePlaceholder(existing.globalCategoryName) ? existing.globalCategoryName : null

          const resolvedGlobalName =
            proposed ||
            serverGlobalName ||
            (existingGlobalName && existingGlobalName !== 'Bespoke Keyboards & Peripherals'
              ? existingGlobalName
              : (nameLower.includes('keyboard') || nameLower.includes('phím')
                  ? (serverGlobalName || existingGlobalName)
                  : (isCandle ? candleDefault : (serverGlobalName || existingGlobalName || ''))))

          combinedMap.set(matchedKey, {
            ...existing,
            ...cat,
            globalCategoryName: resolvedGlobalName,
            proposedCategoryPath: proposed,
            status: cat.status || existing.status,
            reviewReason: cat.reviewReason || existing.reviewReason,
            reviewedAt: cat.reviewedAt || existing.reviewedAt,
            reviewedBy: cat.reviewedBy || existing.reviewedBy,
          })
        } else {
          const key = String(cat.id || cat.storeCategoryId)
          const nameLower = (cat.name || '').toLowerCase()
          const isCandle = nameLower.includes('nến') || (cat.slug || '').includes('nen-thom')
          const candleDefault = 'Home & Living › Interior Decor › Scented Candles & Essential Oils'

          const proposed =
            cat.proposedCategoryPath ||
            extractProposedPath(cat.requestReason) ||
            (isCandle ? candleDefault : null)

          const resolvedGlobalName =
            proposed ||
            (cat.globalCategoryName && cat.globalCategoryName !== 'Bespoke Keyboards & Peripherals'
              ? cat.globalCategoryName
              : (nameLower.includes('keyboard') || nameLower.includes('phím')
                  ? cat.globalCategoryName
                  : (isCandle ? candleDefault : cat.globalCategoryName || 'Global Category')))

          combinedMap.set(key, {
            ...cat,
            globalCategoryName: resolvedGlobalName,
            proposedCategoryPath: proposed,
          })
        }
      })

      // Also synchronize localStorage so local storage doesn't keep stale status
      if (typeof window !== 'undefined') {
        try {
          const raw = localStorage.getItem(STORAGE_KEY)
          if (raw) {
            const parsed = JSON.parse(raw)
            if (Array.isArray(parsed)) {
              let changed = false
              const updated = parsed.map((item) => {
                const itemLower = (item.name || '').toLowerCase()
                const isCandleItem = itemLower.includes('nến') || (item.slug || '').includes('nen-thom')
                if (isCandleItem) {
                  item.suggestedTypes = ['Soy Wax', 'Woody & Floral', 'Natural Wood Wick', 'Handmade Decor']
                  changed = true
                  return {
                    ...item,
                    globalCategoryName: 'Home & Living › Interior Decor › Scented Candles & Essential Oils',
                    proposedCategoryPath: 'Home & Living › Interior Decor › Scented Candles & Essential Oils',
                  }
                }
                return item
              })
              if (changed) {
                localStorage.setItem(STORAGE_KEY, JSON.stringify(updated))
              }
            }
          }
        } catch {
          /* ignore storage error */
        }
      }

      if (typeof window !== 'undefined' && serverList.length > 0) {
        try {
          const raw = localStorage.getItem(STORAGE_KEY)
          if (raw) {
            const parsed = JSON.parse(raw)
            if (Array.isArray(parsed)) {
              let changed = false
              const updated = parsed.map((item) => {
                const serverMatch = serverList.find(
                  (s) =>
                    (s.id && String(s.id) === String(item.id)) ||
                    (s.storeCategoryId && String(s.storeCategoryId) === String(item.id)) ||
                    (s.id && String(s.id) === String(item.storeCategoryId)) ||
                    (s.slug && item.slug && s.slug === item.slug) ||
                    (s.name && item.name && s.name.trim().toLowerCase() === item.name.trim().toLowerCase())
                )
                if (serverMatch && serverMatch.status && serverMatch.status !== item.status) {
                  changed = true
                  return {
                    ...item,
                    status: serverMatch.status,
                    reviewReason: serverMatch.reviewReason,
                    reviewedAt: serverMatch.reviewedAt,
                    reviewedBy: serverMatch.reviewedBy,
                  }
                }
                return item
              })
              if (changed) {
                localStorage.setItem(STORAGE_KEY, JSON.stringify(updated))
              }
            }
          }
        } catch {
          // ignore
        }
      }
    }
  } catch {
    // continue
  }

  const merged = Array.from(combinedMap.values())
  return merged.length > 0 ? merged : localItems
}

/**
 * Save / Add a new store category for the seller
 */
export async function saveSellerCategory(categoryInput) {
  const authUser = typeof getAuthUser === 'function' ? getAuthUser() : null
  const sellerId = categoryInput.sellerId || authUser?.id || DEFAULT_SELLER_UUID

  // Generate unique ID & Slug
  const generatedId = generateUuid()
  const generatedSlug = toSlug(categoryInput.slug || categoryInput.name)

  const validGlobalCategoryId = isUuid(categoryInput.globalCategoryId)
    ? categoryInput.globalCategoryId
    : DEFAULT_GLOBAL_MAPPING_OPTIONS[0].id

  // Find mapped global category info
  const mappedGlobal = DEFAULT_GLOBAL_MAPPING_OPTIONS.find(
    (g) => g.id === validGlobalCategoryId
  )

  const nameLower = (categoryInput.name || '').toLowerCase()
  const isCandle = nameLower.includes('nến') || (categoryInput.slug || '').includes('nen-thom')
  const candleDefault = 'Home & Living › Interior Decor › Scented Candles & Essential Oils'
  const proposedPath =
    categoryInput.proposedCategoryPath ||
    extractProposedPath(categoryInput.requestReason) ||
    (isCandle ? candleDefault : null)

  const payload = {
    name: categoryInput.name.trim(),
    scope: 'STORE',
    globalCategoryId: validGlobalCategoryId,
    parentId: categoryInput.parentId || null,
    requestReason: categoryInput.requestReason || (proposedPath ? `[PROPOSED_TREE: ${proposedPath}]` : null),
    description: categoryInput.description?.trim() || '',
  }

  let backendCat = null

  // Backend Catalog Service API call (scope=STORE)
  try {
    const res = await request('/categories', {
      method: 'POST',
      body: JSON.stringify(payload),
    })
    backendCat = res?.data || res
  } catch (apiErr) {
    const isOffline =
      !apiErr ||
      apiErr.message?.includes('Failed to fetch') ||
      apiErr.message?.includes('NetworkError') ||
      apiErr.message?.includes('ECONNREFUSED') ||
      apiErr.message?.includes('Failed to parse URL')
    if (isOffline) {
      console.info('Backend category API offline, saving to fallback:', apiErr?.message || apiErr)
    } else {
      console.error('Backend category creation failed:', apiErr)
      throw apiErr
    }
  }

  const newCategory = {
    id: backendCat?.id || generatedId,
    storeCategoryId: backendCat?.id || generatedId,
    name: backendCat?.name || categoryInput.name.trim(),
    storeCategoryName: backendCat?.name || categoryInput.name.trim(),
    slug: backendCat?.slug || generatedSlug,
    globalCategoryId: validGlobalCategoryId,
    globalCategoryName: proposedPath || categoryInput.globalCategoryName || (mappedGlobal ? mappedGlobal.name : 'Global Category'),
    proposedCategoryPath: proposedPath,
    requestReason: categoryInput.requestReason || (proposedPath ? `[PROPOSED_TREE: ${proposedPath}]` : 'New store category creation request'),
    status: backendCat?.mapping?.status || (categoryInput.status && categoryInput.status !== 'ACTIVE' ? categoryInput.status : 'PENDING'),
    productCount: 0,
    description: categoryInput.description?.trim() || '',
    suggestedTypes: Array.isArray(categoryInput.suggestedTypes) && categoryInput.suggestedTypes.length > 0
      ? categoryInput.suggestedTypes
      : (mappedGlobal?.suggestedTypes || []),
    createdAt: backendCat?.createdAt || new Date().toISOString(),
    sellerId,
    sellerName: authUser?.name || 'Verified Seller',
  }

  if (typeof window !== 'undefined') {
    try {
      const existingRaw = localStorage.getItem(STORAGE_KEY)
      const existing = existingRaw ? JSON.parse(existingRaw) : []
      const updated = [newCategory, ...existing.filter((c) => c.id !== newCategory.id && c.storeCategoryId !== newCategory.id)]
      localStorage.setItem(STORAGE_KEY, JSON.stringify(updated))
    } catch {
      // ignore
    }
    window.dispatchEvent(new CustomEvent('nexus_seller_categories_updated', { detail: [newCategory] }))
  }

  return newCategory
}

/**
 * Update an existing store category via Backend API (PATCH /api/v1/categories/{id})
 */
export async function updateSellerCategory(id, updates) {
  let backendCat = null
  if (isUuid(id)) {
    try {
      const res = await request(`/categories/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          name: updates.name,
          globalCategoryId: updates.globalCategoryId,
        }),
      })
      backendCat = res?.data || res
    } catch (err) {
      console.warn('Backend PATCH category failed:', err?.message || err)
    }
  }

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('nexus_seller_categories_updated'))
  }

  return { id, ...updates, ...backendCat }
}

/**
 * Delete a seller category via Backend API & Shared Mappings Store
 */
export async function deleteSellerCategory(id, extra = {}) {
  if (!id && !extra.slug && !extra.name) return true
  const targetId = id || extra.id || extra.storeCategoryId
  const targetSlug = extra.slug || (typeof id === 'string' && !isUuid(id) ? id : null)

  // 1. Delete from shared server store (Vite dev server middleware & Admin category mappings)
  if (targetId) {
    try {
      await request(`/seller/categories/${encodeURIComponent(targetId)}`, {
        method: 'DELETE',
      })
    } catch (err) {
      console.info('Delete mapping notice:', err?.message || err)
    }
  }

  // 2. Also attempt backend category delete if supported
  if (targetId && isUuid(targetId)) {
    try {
      await request(`/categories/${encodeURIComponent(targetId)}`, {
        method: 'DELETE',
      })
    } catch (err) {
      console.info('Backend DELETE category notice:', err?.message || err)
    }
  }

  // 3. Remove from local storage
  if (typeof window !== 'undefined') {
    try {
      const raw = localStorage.getItem(STORAGE_KEY)
      if (raw) {
        const parsed = JSON.parse(raw)
        if (Array.isArray(parsed)) {
          const filtered = parsed.filter((c) => {
            if (targetId && (String(c.id) === String(targetId) || String(c.storeCategoryId) === String(targetId))) {
              return false
            }
            if (targetSlug && c.slug === targetSlug) {
              return false
            }
            if (extra.name && c.name === extra.name) {
              return false
            }
            return true
          })
          localStorage.setItem(STORAGE_KEY, JSON.stringify(filtered))
        }
      }
    } catch {
      // continue
    }
    window.dispatchEvent(new CustomEvent('nexus_seller_categories_updated'))
  }

  return true
}

/**
 * Reset seller categories (clean cache)
 */
export function resetSellerCategories() {
  if (typeof window !== 'undefined') {
    localStorage.removeItem(STORAGE_KEY)
    window.dispatchEvent(new CustomEvent('nexus_seller_categories_updated', { detail: [] }))
  }
  return []
}

