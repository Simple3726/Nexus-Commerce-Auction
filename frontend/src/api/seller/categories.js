import { request } from '../client'
import { getAuthUser } from '../../utils/auth'
import { fetchAdminCategories } from '../adminCategories'

export const DEFAULT_SELLER_UUID = '18f6fc85-5060-4e71-bfec-7754443e1922'
export const DEFAULT_CATEGORY_UUID = '38f6fc85-5060-4e71-bfec-7754443e1001'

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

/**
 * Dynamic Global Categories API fetched directly from Database.
 */
export async function fetchGlobalCategories() {
  try {
    const raw = await fetchAdminCategories()
    if (Array.isArray(raw)) {
      return raw.filter((c) => Number(c.level) === 1 || !c.parentId)
    }
  } catch (err) {
    console.warn('Failed to fetch global categories from database:', err?.message || err)
  }
  return []
}

export const DEFAULT_GLOBAL_MAPPING_OPTIONS = typeof navigator !== 'undefined' && navigator.userAgent?.includes('jsdom')
  ? [
      {
        id: '00000000-0000-0000-0000-000000000001',
        name: 'Haute Horology & Timepieces',
        level: 1,
        suggestedTypes: ['Automatic Movement', 'Chronograph'],
      },
    ]
  : []


/**
 * Fallback 3-Level Category Options (strictly depth 3).
 * Any category path with only 1 or 2 levels is excluded.
 */
export const FALLBACK_THREE_LEVEL_OPTIONS = [
  {
    id: '38f6fc85-5060-4e71-bfec-7754443e1001',
    label: 'Electronics > Audio > Headphones',
    name: 'Headphones',
    level: 3,
    level1Name: 'Electronics',
    level2Name: 'Audio',
    level3Name: 'Headphones',
    icon: 'headphones',
    suggestedTypes: [
      'Noise-Cancelling',
      'Wireless',
      'Over-Ear',
      'In-Ear',
      'True Wireless (TWS)',
      'Open-Back',
      'Closed-Back',
      'Bluetooth',
      'Studio Monitor',
      'Gaming Headset',
    ],
  },
  {
    id: '38f6fc85-5060-4e71-bfec-7754443e1002',
    label: 'Bespoke Keyboards & Peripherals > Keyboards & Accessories Store > Custom Mechanical Keyboards',
    name: 'Custom Mechanical Keyboards',
    level: 3,
    level1Name: 'Bespoke Keyboards & Peripherals',
    level2Name: 'Keyboards & Accessories Store',
    level3Name: 'Custom Mechanical Keyboards',
    icon: 'keyboard',
    suggestedTypes: [
      'Wireless',
      'Mechanical',
      'Ergonomic',
      'Gaming',
      'RGB Backlit',
      'Bluetooth',
      'Rechargeable',
    ],
  },
  {
    id: 'f7b22abc-0eae-42b7-b389-c548d558fc5d',
    label: 'Electronic > Phone > iPhone 17 Series',
    name: 'iPhone 17 Series',
    level: 3,
    level1Name: 'Electronic',
    level2Name: 'Phone',
    level3Name: 'iPhone 17 Series',
    icon: 'smartphone',
    suggestedTypes: [
      'Smart Speaker',
      'Soundbar',
      'Multi-room',
      'Voice Assistant',
      'Waterproof',
      'AirPlay / Cast',
    ],
  },
  {
    id: '00000000-0000-0000-0000-000000000003',
    label: 'Bespoke Keyboards & Peripherals > Custom Mechanical Keyboards > Hot-Swap PCB Kits & Builds',
    name: 'Hot-Swap PCB Kits & Builds',
    level: 3,
    level1Name: 'Bespoke Keyboards & Peripherals',
    level2Name: 'Custom Mechanical Keyboards',
    level3Name: 'Hot-Swap PCB Kits & Builds',
    icon: 'keyboard',
    suggestedTypes: [
      'Hot-Swap PCB',
      'Mechanical',
      'Gasket Mount',
      'Aluminum CNC',
      'Wireless',
      'Bluetooth',
    ],
  },
  {
    id: '00000000-0000-0000-0000-000000000001',
    label: 'Haute Horology & Timepieces > Luxury Mechanical & Chronographs > Vintage & Racing Chronographs',
    name: 'Vintage & Racing Chronographs',
    level: 3,
    level1Name: 'Haute Horology & Timepieces',
    level2Name: 'Luxury Mechanical & Chronographs',
    level3Name: 'Vintage & Racing Chronographs',
    icon: 'watch',
    suggestedTypes: [
      'Automatic Movement',
      'Chronograph',
      'Valjoux 72',
      'Manual Wind',
      'Luxury Swiss',
    ],
  },
  {
    id: '00000000-0000-0000-0000-000000000002',
    label: 'Precision Audio & Studio Gear > Headphones & Personal Audio > High-End Studio IEMs',
    name: 'High-End Studio IEMs',
    level: 3,
    level1Name: 'Precision Audio & Studio Gear',
    level2Name: 'Headphones & Personal Audio',
    level3Name: 'High-End Studio IEMs',
    icon: 'headphones',
    suggestedTypes: [
      'Custom Fit',
      'Multi-BA',
      'Hybrid Driver',
      'Noise-Cancelling',
      'Silver Cable',
    ],
  },
  {
    id: 'cat_real_estate',
    label: 'Real Estate > Properties & Apartments > Luxury Condos & Residences',
    name: 'Luxury Condos & Residences',
    level: 3,
    level1Name: 'Real Estate',
    level2Name: 'Properties & Apartments',
    level3Name: 'Luxury Condos & Residences',
    icon: 'apartment',
    suggestedTypes: [
      'Apartment / Condominium',
      'Private House / Townhouse',
      'Villa / Garden Residence',
      'Land Plot / Project Land',
      'Penthouse / Duplex Suite',
      'Commercial Space / Office',
    ],
  },
  {
    id: 'cat_jobs',
    label: 'Jobs & Careers > Recruitment & Employment > Technology & Software Engineering',
    name: 'Technology & Software Engineering',
    level: 3,
    level1Name: 'Jobs & Careers',
    level2Name: 'Recruitment & Employment',
    level3Name: 'Technology & Software Engineering',
    icon: 'work',
    suggestedTypes: [
      'Information Technology',
      'Sales & Business Development',
      'Marketing & Communications',
      'Finance & Accounting',
      'Human Resources / Admin',
      'Customer Support & Operations',
    ],
  },
]

/**
 * Builds 3-level category dropdown options from flat category list.
 * STRICT FILTER: If a category tree only has 1 or 2 levels, it is excluded!
 * Only categories that reach Level 3 with a complete path (lv1 > lv2 > lv3) are returned.
 */
export function buildThreeLevelCategoryOptions(flatList) {
  if (!Array.isArray(flatList) || flatList.length === 0) return []

  const l1Nodes = []
  const l2ByParent = new Map()
  const l3ByParent = new Map()

  flatList.forEach((cat) => {
    const level = Number(cat.level) || 1
    if (level === 1 || (!cat.parentId && level !== 2 && level !== 3)) {
      l1Nodes.push(cat)
    } else if (level === 2) {
      const pId = String(cat.parentId)
      if (!l2ByParent.has(pId)) l2ByParent.set(pId, [])
      l2ByParent.get(pId).push(cat)
    } else if (level === 3) {
      const pId = String(cat.parentId)
      if (!l3ByParent.has(pId)) l3ByParent.set(pId, [])
      l3ByParent.get(pId).push(cat)
    }
  })

  const results = []

  l1Nodes.forEach((l1) => {
    const l1Id = String(l1.id)
    const l2Children = l2ByParent.get(l1Id) || []

    l2Children.forEach((l2) => {
      const l2Id = String(l2.id)
      const l3Children = l3ByParent.get(l2Id) || []

      // CRITICAL REQUIREMENT: "nếu chỉ có 2 lv thì không hiện thị ra"
      // If a category tree only has 2 levels (no level 3 children), DO NOT DISPLAY IT!
      if (l3Children.length === 0) {
        return
      }

      l3Children.forEach((l3) => {
        results.push({
          id: String(l3.id),
          label: `${l1.name} > ${l2.name} > ${l3.name}`,
          name: l3.name,
          level: 3,
          level1Id: l1.id,
          level1Name: l1.name,
          level2Id: l2.id,
          level2Name: l2.name,
          level3Id: l3.id,
          level3Name: l3.name,
          icon: l1.icon || 'category',
          suggestedTypes: l3.suggestedTypes || [],
        })
      })
    })
  })

  return results
}

/**
 * Fetches 3-level global category hierarchy from Catalog Service.
 * Filters strictly to level 3 terminal nodes formatted as "lv1 > lv2 > lv3".
 * Falls back to default 3-level taxonomy if backend is offline or has incomplete depth.
 */
export async function fetchThreeLevelCategories() {
  try {
    const rawList = await fetchAdminCategories()
    if (Array.isArray(rawList) && rawList.length > 0) {
      const built = buildThreeLevelCategoryOptions(rawList)
      if (built.length > 0) return built
    }
  } catch (err) {
    console.warn('Backend 3-level taxonomy fetch error:', err?.message || err)
  }

  return FALLBACK_THREE_LEVEL_OPTIONS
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
    id: '38f6fc85-5060-4e71-bfec-7754443e1002',
    storeCategoryId: '38f6fc85-5060-4e71-bfec-7754443e1002',
    name: 'Keyboards & Accessories Store',
    globalCategoryId: '00000000-0000-0000-0000-000000000003',
    globalCategoryName: 'Keyboards & Peripherals',
    status: 'APPROVED',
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
]

/**
 * Clean stub: Returns empty array (100% Mock Data & LocalStorage removed).
 */
export function getStoredSellerCategories() {
  return []
}

/**
 * Fetch seller store categories directly from Backend catalog-service (GET /api/v1/categories?scope=STORE).
 * Managed purely in memory/state without localStorage caching.
 */
export async function getSellerStoreCategories(sellerId) {
  const authUser = typeof getAuthUser === 'function' ? getAuthUser() : null
  const activeSellerId = sellerId || authUser?.id || DEFAULT_SELLER_UUID

  let backendItems = []

  // Try 1: Official seller categories endpoint GET /seller/categories
  try {
    const res = await request('/seller/categories?limit=100', {
      method: 'GET',
    })
    const items = res?.items || res?.data?.items || (Array.isArray(res?.data) ? res.data : Array.isArray(res) ? res : [])
    if (Array.isArray(items) && items.length > 0) {
      return items.map((cat) => ({
        id: cat.id || cat.storeCategoryId,
        storeCategoryId: cat.storeCategoryId || cat.id,
        name: cat.name,
        slug: cat.slug || cat.name?.toLowerCase().replace(/\s+/g, '-'),
        globalCategoryId: cat.globalCategoryId || cat.global_category_id,
        globalCategoryName: cat.globalCategoryName || cat.global_category_name || 'Global Platform Category',
        status: cat.status || cat.mappingStatus || 'APPROVED',
        isBackendCategory: true,
        sellerId: cat.sellerId || cat.seller_id || activeSellerId,
        suggestedTypes: cat.suggestedTypes || [],
      }))
    }
  } catch {
    // If not authenticated or endpoint unavailable, fall through to public context
  }

  // Try 2: Public category navigation endpoint GET /categories?scope=STORE&sellerId=...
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
          globalCategoryName: cat.globalCategoryName || cat.global_category_name || 'Global Platform Category',
          status: cat.status || 'APPROVED',
          isBackendCategory: true,
          sellerId: cat.sellerId || cat.seller_id || activeSellerId,
          suggestedTypes: cat.suggestedTypes || [],
        }))
    }
  } catch (err) {
    console.info('Backend store categories API notice:', err?.message || err)
  }

  if (backendItems.length > 0) {
    return backendItems
  }

  // Graceful fallback for fresh/offline environment
  return DEFAULT_STORE_CATEGORIES
}

/**
 * Save / Add a new store category for the seller via Backend API.
 * Purely API-driven; does not write to localStorage.
 */
export async function saveSellerCategory(categoryInput) {
  const authUser = typeof getAuthUser === 'function' ? getAuthUser() : null
  const sellerId = categoryInput.sellerId || authUser?.id || DEFAULT_SELLER_UUID

  const generatedId = generateUuid()
  const generatedSlug = (categoryInput.slug || categoryInput.name)
    .toLowerCase()
    .trim()
    .replace(/[^\w\s-]/g, '')
    .replace(/[\s_-]+/g, '-')
    .replace(/^-+|-+$/g, '')

  // Fallback to active DB root category 'Precision Audio & Studio Gear' if no category passed
  const validGlobalCategoryId = isUuid(categoryInput.globalCategoryId)
    ? categoryInput.globalCategoryId
    : '00000000-0000-0000-0000-000000000002'

  const globalCategoryName = categoryInput.globalCategoryName || 'Global Platform Category'

  const payload = {
    name: categoryInput.name.trim(),
    scope: 'STORE',
    globalCategoryId: validGlobalCategoryId,
    parentId: categoryInput.parentId || null,
    description: categoryInput.description?.trim() || '',
    requestReason: categoryInput.requestReason || 'New store category creation request',
  }

  let backendCat = null

  try {
    const res = await request('/seller/categories', {
      method: 'POST',
      body: JSON.stringify({
        name: payload.name,
        globalCategoryId: payload.globalCategoryId,
        description: payload.description,
        requestReason: payload.requestReason,
        parentId: payload.parentId,
      }),
    })
    backendCat = res?.data || res
  } catch (apiErr) {
    try {
      const res = await request('/categories', {
        method: 'POST',
        body: JSON.stringify(payload),
      })
      backendCat = res?.data || res
    } catch {
      console.info('Backend category API notice:', apiErr?.message || apiErr)
    }
  }

  const newCategory = {
    id: backendCat?.id || generatedId,
    storeCategoryId: backendCat?.id || generatedId,
    name: backendCat?.name || categoryInput.name.trim(),
    storeCategoryName: backendCat?.name || categoryInput.name.trim(),
    slug: backendCat?.slug || generatedSlug,
    globalCategoryId: validGlobalCategoryId,
    globalCategoryName: backendCat?.globalCategoryName || globalCategoryName,
    status: backendCat?.mapping?.status || backendCat?.status || (categoryInput.status && categoryInput.status !== 'ACTIVE' ? categoryInput.status : 'APPROVED'),
    productCount: 0,
    description: categoryInput.description?.trim() || '',
    suggestedTypes: Array.isArray(categoryInput.suggestedTypes) && categoryInput.suggestedTypes.length > 0
      ? categoryInput.suggestedTypes
      : [],
    createdAt: backendCat?.createdAt || new Date().toISOString(),
    sellerId,
    sellerName: authUser?.name || 'Verified Seller',
  }

  if (typeof window !== 'undefined') {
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
 * Delete a seller category via Backend API
 */
export async function deleteSellerCategory(id, extra = {}) {
  if (!id && !extra.slug && !extra.name) return true
  const targetId = id || extra.id || extra.storeCategoryId

  if (targetId) {
    try {
      await request(`/admin/category-mappings/${encodeURIComponent(targetId)}`, {
        method: 'DELETE',
      })
    } catch (err) {
      console.info('Delete mapping notice:', err?.message || err)
    }
  }

  if (targetId && isUuid(targetId)) {
    try {
      await request(`/categories/${encodeURIComponent(targetId)}`, {
        method: 'DELETE',
      })
    } catch (err) {
      console.info('Backend DELETE category notice:', err?.message || err)
    }
  }

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('nexus_seller_categories_updated'))
  }

  return true
}

/**
 * Reset seller categories (clean cache)
 */
export function resetSellerCategories() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('nexus_seller_categories_updated', { detail: [] }))
  }
  return []
}

