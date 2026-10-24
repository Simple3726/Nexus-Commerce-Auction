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
    id: '22222222-2222-4222-8222-222222222222',
    name: 'Electronics > Audio > Headphones',
    level: 3,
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
    id: 'c2b3c4d5-e6f7-8a9b-0c1d-2e3f4a5b6c7d',
    name: 'Electronics > Computers > Peripherals',
    level: 3,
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
    id: 'c3c4d5e6-f7a8-9b0c-1d2e-3f4a5b6c7d8e',
    name: 'Home > Smart Tech > Audio',
    level: 3,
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
    id: 'cat_real_estate',
    name: 'Real Estate > Properties & Apartments',
    level: 2,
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
    name: 'Jobs & Careers > Recruitment & Employment',
    level: 2,
    suggestedTypes: [
      'Information Technology',
      'Sales & Business Development',
      'Marketing & Communications',
      'Finance & Accounting',
      'Human Resources / Admin',
      'Customer Support & Operations',
    ],
  },
  {
    id: 'cat_fashion_watches',
    name: 'Luxury & Collectibles > Horology > Luxury Watches',
    level: 3,
    suggestedTypes: [
      'Automatic Movement',
      'Chronograph',
      'Diver 300m',
      'Tourbillon',
      'Vintage NOS',
    ],
  },
]

export const DEFAULT_STORE_CATEGORIES = [
  {
    id: '22222222-2222-4222-8222-222222222222',
    name: 'Studio Reference Headphones',
    slug: 'studio-reference-headphones',
    globalCategoryId: '22222222-2222-4222-8222-222222222222',
    globalCategoryName: 'Electronics > Audio > Headphones',
    status: 'APPROVED',
    productCount: 14,
    description: 'High-fidelity planar and dynamic driver headphones for audiophiles and producers.',
    suggestedTypes: ['Noise-Cancelling', 'Wireless', 'Over-Ear', 'Studio Monitor'],
    createdAt: '2026-09-15T08:30:00Z',
    sellerId: DEFAULT_SELLER_UUID,
  },
  {
    id: '44444444-4444-4444-8444-111111111111',
    name: 'Custom Mechanical Keyboards',
    slug: 'custom-mechanical-keyboards',
    globalCategoryId: 'c2b3c4d5-e6f7-8a9b-0c1d-2e3f4a5b6c7d',
    globalCategoryName: 'Electronics > Computers > Peripherals',
    status: 'APPROVED',
    productCount: 8,
    description: 'Enthusiast aluminum keyboards, hot-swap PCB kits, and premium tactile switches.',
    suggestedTypes: ['Mechanical', 'Wireless', 'RGB Backlit', 'Ergonomic'],
    createdAt: '2026-09-18T10:15:00Z',
  },
  {
    id: '44444444-4444-4444-8444-222222222222',
    name: 'Audiophile DAC & Amplifiers',
    slug: 'audiophile-dac-amplifiers',
    globalCategoryId: 'c3c4d5e6-f7a8-9b0c-1d2e-3f4a5b6c7d8e',
    globalCategoryName: 'Home > Smart Tech > Audio',
    status: 'APPROVED',
    productCount: 5,
    description: 'Desktop DACs, balanced tube amps, and portable headphone amplifier stacks.',
    suggestedTypes: ['Soundbar', 'Multi-room', 'High-Res Audio'],
    createdAt: '2026-09-22T14:45:00Z',
  },
  {
    id: '44444444-4444-4444-8444-333333333333',
    name: 'Luxury Condos & Penthouses',
    slug: 'luxury-condos-penthouses',
    globalCategoryId: 'cat_real_estate',
    globalCategoryName: 'Real Estate > Properties & Apartments',
    status: 'APPROVED',
    productCount: 3,
    description: 'Prime waterfront condominiums and luxury duplexes in central metropolitan districts.',
    suggestedTypes: ['Penthouse / Duplex Suite', 'Apartment / Condominium', 'Villa / Garden Residence'],
    createdAt: '2026-10-01T09:20:00Z',
  },
  {
    id: '44444444-4444-4444-8444-444444444444',
    name: 'High-Tech Engineering Careers',
    slug: 'high-tech-engineering-careers',
    globalCategoryId: 'cat_jobs',
    globalCategoryName: 'Jobs & Careers > Recruitment & Employment',
    status: 'PENDING',
    productCount: 2,
    description: 'Senior software engineering, system architecture, and AI research opportunities.',
    suggestedTypes: ['Information Technology', 'Operations & Architecture'],
    createdAt: '2026-10-12T16:00:00Z',
  },
]

const STORAGE_KEY = 'nexus_seller_categories'

/**
 * Retrieve all seller store categories from localStorage (with fallback seed)
 */
export function getStoredSellerCategories() {
  if (typeof window === 'undefined') return DEFAULT_STORE_CATEGORIES
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(DEFAULT_STORE_CATEGORIES))
      return DEFAULT_STORE_CATEGORIES
    }
    const parsed = JSON.parse(raw)
    if (Array.isArray(parsed) && parsed.length > 0) {
      let modified = false
      const normalized = parsed.map((cat, idx) => {
        if (!isUuid(cat.id)) {
          modified = true
          return {
            ...cat,
            id: DEFAULT_STORE_CATEGORIES[idx]?.id || generateUuid(),
          }
        }
        return cat
      })
      if (modified) {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(normalized))
      }
      return normalized
    }
    return DEFAULT_STORE_CATEGORIES
  } catch (err) {
    console.error('Failed to parse seller categories from localStorage:', err)
    return DEFAULT_STORE_CATEGORIES
  }
}

/**
 * Fetch seller store categories directly from Backend catalog-service (GET /api/v1/categories?scope=STORE).
 * Merges with local storage cache for seamless offline/dev operation.
 */
export async function getSellerStoreCategories(sellerId) {
  const authUser = typeof getAuthUser === 'function' ? getAuthUser() : null
  const activeSellerId = sellerId || authUser?.id || DEFAULT_SELLER_UUID
  const storedList = getStoredSellerCategories()

  try {
    const res = await request(`/categories?scope=STORE&sellerId=${activeSellerId}`, {
      method: 'GET',
    })
    const items = res?.items || res?.data?.items || res?.data || []
    if (Array.isArray(items)) {
      const backendCats = items
        .filter((cat) => {
          const catSeller = cat.sellerId || cat.seller_id
          // Only include if owned by current seller, or if current seller is seed seller and category has no sellerId
          return (
            catSeller === activeSellerId ||
            (!catSeller && activeSellerId === DEFAULT_SELLER_UUID)
          )
        })
        .map((cat) => ({
          id: cat.id,
          name: cat.name,
          slug: cat.slug || cat.name?.toLowerCase().replace(/\s+/g, '-'),
          globalCategoryId: cat.globalCategoryId || cat.global_category_id,
          status: cat.status || 'APPROVED',
          isBackendCategory: true,
          sellerId: cat.sellerId || cat.seller_id || activeSellerId,
          suggestedTypes: cat.suggestedTypes || [],
        }))

      // For seed seller in mock/dev, merge with stored categories; for real sellers, return purely their backend categories
      if (activeSellerId === DEFAULT_SELLER_UUID) {
        const backendIds = new Set(backendCats.map((b) => b.id))
        const extraLocal = storedList.filter((l) => !backendIds.has(l.id))
        return [...backendCats, ...extraLocal]
      }

      return backendCats
    }
  } catch (err) {
    console.info('Backend store categories API offline or empty:', err?.message || err)
  }

  // Fallback: If seed seller, return storedList; otherwise return only categories owned by activeSellerId
  if (activeSellerId === DEFAULT_SELLER_UUID) {
    return storedList
  }
  return storedList.filter(
    (c) => c.sellerId === activeSellerId || c.seller_id === activeSellerId
  )
}

/**
 * Save / Add a new store category for the seller
 */
export async function saveSellerCategory(categoryInput) {
  const current = getStoredSellerCategories()
  const authUser = typeof getAuthUser === 'function' ? getAuthUser() : null
  const sellerId = categoryInput.sellerId || authUser?.id || DEFAULT_SELLER_UUID

  // Generate unique ID & Slug
  const generatedId = generateUuid()
  const generatedSlug = (categoryInput.slug || categoryInput.name)
    .toLowerCase()
    .trim()
    .replace(/[^\w\s-]/g, '')
    .replace(/[\s_-]+/g, '-')
    .replace(/^-+|-+$/g, '')

  // Find mapped global category info
  const mappedGlobal = DEFAULT_GLOBAL_MAPPING_OPTIONS.find(
    (g) => g.id === categoryInput.globalCategoryId
  )

  const payload = {
    name: categoryInput.name.trim(),
    scope: 'STORE',
    globalCategoryId: categoryInput.globalCategoryId,
    parentId: categoryInput.parentId || null,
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
    if (
      !apiErr ||
      apiErr.status === 0 ||
      apiErr.code === 'NETWORK_ERROR' ||
      (apiErr.message || '').includes('Failed to parse URL')
    ) {
      console.info('Backend category API offline in current environment:', apiErr?.message || apiErr)
    } else {
      console.error('Backend category API error:', apiErr)
      throw apiErr
    }
  }

  const newCategory = {
    id: backendCat?.id || generatedId,
    name: backendCat?.name || categoryInput.name.trim(),
    slug: backendCat?.slug || generatedSlug,
    globalCategoryId: categoryInput.globalCategoryId || DEFAULT_GLOBAL_MAPPING_OPTIONS[0].id,
    globalCategoryName: mappedGlobal ? mappedGlobal.name : (categoryInput.globalCategoryName || 'Global Category'),
    status: backendCat?.status || categoryInput.status || 'APPROVED',
    productCount: 0,
    description: categoryInput.description?.trim() || '',
    suggestedTypes: Array.isArray(categoryInput.suggestedTypes)
      ? categoryInput.suggestedTypes
      : (mappedGlobal?.suggestedTypes || []),
    createdAt: backendCat?.createdAt || new Date().toISOString(),
    sellerId,
  }

  const updatedList = [newCategory, ...current]
  if (typeof window !== 'undefined') {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(updatedList))
    window.dispatchEvent(new CustomEvent('nexus_seller_categories_updated', { detail: updatedList }))
  }

  return newCategory
}

/**
 * Update an existing store category
 */
export async function updateSellerCategory(id, updates) {
  const current = getStoredSellerCategories()
  const updatedList = current.map((cat) => {
    if (cat.id === id) {
      const mappedGlobal = updates.globalCategoryId
        ? DEFAULT_GLOBAL_MAPPING_OPTIONS.find((g) => g.id === updates.globalCategoryId)
        : null

      return {
        ...cat,
        ...updates,
        globalCategoryName: mappedGlobal ? mappedGlobal.name : (updates.globalCategoryName || cat.globalCategoryName),
        suggestedTypes: updates.suggestedTypes || cat.suggestedTypes,
      }
    }
    return cat
  })

  if (typeof window !== 'undefined') {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(updatedList))
    window.dispatchEvent(new CustomEvent('nexus_seller_categories_updated', { detail: updatedList }))
  }

  return updatedList.find((c) => c.id === id)
}

/**
 * Delete a seller category
 */
export async function deleteSellerCategory(id) {
  const current = getStoredSellerCategories()
  const filtered = current.filter((c) => c.id !== id)

  if (typeof window !== 'undefined') {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(filtered))
    window.dispatchEvent(new CustomEvent('nexus_seller_categories_updated', { detail: filtered }))
  }

  return true
}

/**
 * Reset seller categories to clean defaults
 */
export function resetSellerCategories() {
  if (typeof window !== 'undefined') {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(DEFAULT_STORE_CATEGORIES))
    window.dispatchEvent(new CustomEvent('nexus_seller_categories_updated', { detail: DEFAULT_STORE_CATEGORIES }))
  }
  return DEFAULT_STORE_CATEGORIES
}
