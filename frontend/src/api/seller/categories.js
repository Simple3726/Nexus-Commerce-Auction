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

export const DEFAULT_GLOBAL_MAPPING_OPTIONS = [
  {
    id: '00000000-0000-0000-0000-000000000001',
    name: 'Haute Horology & Timepieces',
    level: 1,
    suggestedTypes: [
      'Automatic Movement',
      'Chronograph',
      'Diver 300m',
      'Tourbillon',
      'Vintage NOS',
      'Luxury Swiss',
    ],
  },
  {
    id: '10000000-0000-0000-0000-000000000001',
    name: 'Horology > Luxury Watches',
    level: 2,
    suggestedTypes: ['Automatic Movement', 'Chronograph', 'Diver 300m'],
  },
  {
    id: '10000000-0000-0000-0000-000000000002',
    name: 'Horology > Luxury Watches > Mechanical Chronographs',
    level: 3,
    suggestedTypes: ['Chronograph', 'Valjoux 72', 'Manual Wind'],
  },
  {
    id: '00000000-0000-0000-0000-000000000002',
    name: 'Precision Audio & Studio Gear',
    level: 1,
    suggestedTypes: [
      'Noise-Cancelling',
      'Wireless',
      'Over-Ear',
      'In-Ear',
      'True Wireless (TWS)',
      'Open-Back',
      'Studio Monitor',
      'Audiophile DAC',
    ],
  },
  {
    id: '20000000-0000-0000-0000-000000000001',
    name: 'Audio > Audio Equipment',
    level: 2,
    suggestedTypes: ['Headphones', 'Studio Monitor', 'DAC / Amp'],
  },
  {
    id: '20000000-0000-0000-0000-000000000002',
    name: 'Audio > Headphones & Earphones',
    level: 3,
    suggestedTypes: ['Noise-Cancelling', 'Wireless', 'Over-Ear', 'In-Ear', 'Planar Magnetic'],
  },
  {
    id: '00000000-0000-0000-0000-000000000003',
    name: 'Bespoke Keyboards & Peripherals',
    level: 1,
    suggestedTypes: [
      'Wireless',
      'Mechanical',
      'Ergonomic',
      'Gaming',
      'RGB Backlit',
      'Bluetooth',
      'Hot-Swap PCB',
    ],
  },
  {
    id: '30000000-0000-0000-0000-000000000001',
    name: 'Keyboards > Custom Keyboards',
    level: 2,
    suggestedTypes: ['Mechanical', 'Hot-Swap PCB', 'Wireless', 'Gasket Mount'],
  },
  {
    id: '30000000-0000-0000-0000-000000000002',
    name: 'Keyboards > Custom Mechanical Keyboards',
    level: 3,
    suggestedTypes: ['Mechanical', 'Hot-Swap PCB', 'Wireless', 'Gasket Mount'],
  },
  {
    id: '151dd1f5-ed4c-4043-9aac-95ca45084276',
    name: 'Electronic',
    level: 1,
    suggestedTypes: ['Smartphone', 'Laptop', 'Tablet', 'Smartwatch'],
  },
  {
    id: '07c88e52-02b6-4bcc-8fd4-97d097a699fe',
    name: 'Electronic > Phone',
    level: 2,
    suggestedTypes: ['iOS', 'Android', 'Smartphone'],
  },
  {
    id: 'b4ab4f30-4089-413d-ba99-0a2aee4ec89f',
    name: 'Electronic > Phone > Apple',
    level: 3,
    suggestedTypes: ['iPhone', 'iOS', 'Smartphone'],
  },
  {
    id: '5e7709d8-2624-4fcc-9fe9-88b29fa510d1',
    name: 'Electronic > Phone > Samsung',
    level: 3,
    suggestedTypes: ['Galaxy', 'Android', 'Smartphone'],
  },
  {
    id: '5f82b5cc-6d78-49a3-91ab-16bd63f85e0a',
    name: 'Electronic > Phone > Android',
    level: 3,
    suggestedTypes: ['Android', 'Smartphone', 'OLED'],
  },
  {
    id: '40000000-0000-0000-0000-000000000001',
    name: 'Electronic > Cameras & Optics',
    level: 2,
    suggestedTypes: ['Mirrorless', 'Full-Frame', 'Cinema EOS', 'Prime Lens'],
  },
  {
    id: '50000000-0000-0000-0000-000000000001',
    name: 'Fashion & Luxury Apparel',
    level: 1,
    suggestedTypes: ['Men', 'Women', 'Apparel', 'Accessories', 'Footwear'],
  },
  {
    id: '50000000-0000-0000-0000-000000000002',
    name: "Fashion > Men's Fashion",
    level: 2,
    suggestedTypes: ['Shirts', 'Polos', 'Jackets', 'Pants'],
  },
  {
    id: '50000000-0000-0000-0000-000000000003',
    name: "Fashion > Men's Fashion > Áo Sơ Mi & Polo",
    level: 3,
    suggestedTypes: ['Cotton', 'Silk', 'Polo', 'Oxford'],
  },
]

export const DEFAULT_STORE_CATEGORIES = []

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
 * Fetch seller store categories directly from Backend catalog-service.
 * Prioritizes GET /api/v1/seller/categories (returns mapping status & product count).
 */
export async function getSellerStoreCategories(sellerId) {
  const authUser = typeof getAuthUser === 'function' ? getAuthUser() : null
  const activeSellerId = sellerId || authUser?.id || DEFAULT_SELLER_UUID

  let backendItems = []

  // 1. Try primary seller categories endpoint (returns real mapping status)
  try {
    const res = await request('/seller/categories?status=ALL&limit=100', {
      method: 'GET',
    })
    const list = res?.items || res?.data?.items || res?.data || []
    if (Array.isArray(list) && list.length > 0) {
      backendItems = list.map((cat) => ({
        id: cat.id || cat.storeCategoryId,
        storeCategoryId: cat.storeCategoryId || cat.id,
        name: cat.name,
        slug: cat.slug || cat.name?.toLowerCase().replace(/\s+/g, '-'),
        globalCategoryId: cat.globalCategoryId,
        globalCategoryName:
          cat.globalCategoryName ||
          DEFAULT_GLOBAL_MAPPING_OPTIONS.find((g) => g.id === cat.globalCategoryId)?.name ||
          'Nexus Taxonomy',
        status: cat.mappingStatus || cat.status || 'PENDING',
        isBackendCategory: true,
        sellerId: cat.sellerId || activeSellerId,
        suggestedTypes: cat.suggestedTypes || [],
        productCount: cat.productCount || 0,
        description: cat.description || '',
        reviewReason: cat.reviewReason || '',
        reviewedAt: cat.reviewedAt || null,
        reviewedBy: cat.reviewedBy || null,
      }))
    }
  } catch {
    // 2. Fallback to public store categories navigation query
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
            globalCategoryName:
              cat.globalCategoryName ||
              cat.global_category_name ||
              DEFAULT_GLOBAL_MAPPING_OPTIONS.find(
                (g) => g.id === (cat.globalCategoryId || cat.global_category_id)
              )?.name ||
              'Nexus Taxonomy',
            status: cat.status || 'APPROVED',
            isBackendCategory: true,
            sellerId: cat.sellerId || cat.seller_id || activeSellerId,
            suggestedTypes: cat.suggestedTypes || [],
          }))
      }
    } catch (err) {
      console.info('Backend store categories API notice:', err?.message || err)
    }
  }

  // Load locally saved categories (includes newly created and PENDING categories)
  const localItems = getStoredSellerCategories()

  // Merge items: local items first, then server store on top (authoritative for review status)
  const combinedMap = new Map()

  backendItems.forEach((cat) => {
    combinedMap.set(String(cat.id), cat)
  })

  // 1. Overlay local items into map (only preserve extra properties or non-synced items)
  localItems.forEach((cat) => {
    const key = String(cat.id || cat.storeCategoryId)
    if (combinedMap.has(key)) {
      const backendCat = combinedMap.get(key)
      combinedMap.set(key, {
        ...cat,
        ...backendCat,
        suggestedTypes:
          backendCat.suggestedTypes && backendCat.suggestedTypes.length > 0
            ? backendCat.suggestedTypes
            : cat.suggestedTypes || [],
      })
    } else {
      combinedMap.set(key, cat)
    }
  })

  const merged = Array.from(combinedMap.values())

  // Synchronize localStorage so offline cache has the latest backend status
  if (typeof window !== 'undefined' && backendItems.length > 0) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(merged))
    } catch {
      // ignore
    }
  }

  return merged.length > 0 ? merged : localItems
}

/**
 * Save / Add a new store category for the seller
 */
export async function saveSellerCategory(categoryInput) {
  const authUser = typeof getAuthUser === 'function' ? getAuthUser() : null
  const sellerId = categoryInput.sellerId || authUser?.id || DEFAULT_SELLER_UUID

  // Generate unique Slug
  const generatedSlug = (categoryInput.slug || categoryInput.name)
    .toLowerCase()
    .trim()
    .replace(/[^\w\s-]/g, '')
    .replace(/[\s_-]+/g, '-')
    .replace(/^-+|-+$/g, '')

  const validGlobalCategoryId = isUuid(categoryInput.globalCategoryId)
    ? categoryInput.globalCategoryId
    : DEFAULT_GLOBAL_MAPPING_OPTIONS[0].id

  // Find mapped global category info
  const mappedGlobal = DEFAULT_GLOBAL_MAPPING_OPTIONS.find(
    (g) => g.id === validGlobalCategoryId
  )

  const payload = {
    name: categoryInput.name.trim(),
    scope: 'STORE',
    globalCategoryId: validGlobalCategoryId,
    parentId: categoryInput.parentId || null,
  }

  let backendCat

  // Backend Catalog Service API call (scope=STORE)
  try {
    const res = await request('/seller/categories', {
      method: 'POST',
      body: JSON.stringify({
        name: categoryInput.name.trim(),
        parentId: categoryInput.parentId || null,
        globalCategoryId: validGlobalCategoryId,
        description: categoryInput.description?.trim() || null,
        requestReason: categoryInput.requestReason || 'Store category creation request',
      }),
    })
    backendCat = res?.data || res
  } catch (sellerApiErr) {
    if (sellerApiErr?.status === 404 || sellerApiErr?.status === 405) {
      const res = await request('/categories', {
        method: 'POST',
        body: JSON.stringify(payload),
      })
      backendCat = res?.data || res
    } else {
      throw sellerApiErr
    }
  }

  const realId = backendCat?.id || backendCat?.storeCategoryId
  if (!realId) {
    throw new Error('Hệ thống không trả về ID danh mục hợp lệ từ Backend.')
  }

  const newCategory = {
    id: realId,
    storeCategoryId: realId,
    name: backendCat?.name || categoryInput.name.trim(),
    storeCategoryName: backendCat?.name || categoryInput.name.trim(),
    slug: backendCat?.slug || generatedSlug,
    globalCategoryId: validGlobalCategoryId,
    globalCategoryName: mappedGlobal
      ? mappedGlobal.name
      : categoryInput.globalCategoryName || 'Global Category',
    status:
      backendCat?.mapping?.status ||
      backendCat?.mappingStatus ||
      backendCat?.status ||
      'PENDING',
    productCount: 0,
    description: categoryInput.description?.trim() || '',
    suggestedTypes:
      Array.isArray(categoryInput.suggestedTypes) && categoryInput.suggestedTypes.length > 0
        ? categoryInput.suggestedTypes
        : mappedGlobal?.suggestedTypes || [],
    createdAt: backendCat?.createdAt || new Date().toISOString(),
    sellerId,
    sellerName: authUser?.name || 'Verified Seller',
  }

  if (typeof window !== 'undefined') {
    try {
      const existingRaw = localStorage.getItem(STORAGE_KEY)
      const existing = existingRaw ? JSON.parse(existingRaw) : []
      const updated = [
        newCategory,
        ...existing.filter((c) => c.id !== newCategory.id && c.storeCategoryId !== newCategory.id),
      ]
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

  // 1. Delete from backend seller categories API if supported
  if (targetId && isUuid(targetId)) {
    try {
      await request(`/seller/categories/${encodeURIComponent(targetId)}`, {
        method: 'DELETE',
      })
    } catch (err) {
      console.info('Backend DELETE seller category notice:', err?.message || err)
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
            if (
              targetId &&
              (String(c.id) === String(targetId) || String(c.storeCategoryId) === String(targetId))
            ) {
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
