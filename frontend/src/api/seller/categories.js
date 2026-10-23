import { request } from '../client'

export const DEFAULT_GLOBAL_MAPPING_OPTIONS = [
  {
    id: 'c1a2b3c4-d5e6-7f8a-9b0c-1d2e3f4a5b6c',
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
    id: 'sc-001',
    name: 'Studio Reference Headphones',
    slug: 'studio-reference-headphones',
    globalCategoryId: 'c1a2b3c4-d5e6-7f8a-9b0c-1d2e3f4a5b6c',
    globalCategoryName: 'Electronics > Audio > Headphones',
    status: 'APPROVED',
    productCount: 14,
    description: 'High-fidelity planar and dynamic driver headphones for audiophiles and producers.',
    suggestedTypes: ['Noise-Cancelling', 'Wireless', 'Over-Ear', 'Studio Monitor'],
    createdAt: '2026-09-15T08:30:00Z',
  },
  {
    id: 'sc-002',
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
    id: 'sc-003',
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
    id: 'sc-004',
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
    id: 'sc-005',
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
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : DEFAULT_STORE_CATEGORIES
  } catch (err) {
    console.error('Failed to parse seller categories from localStorage:', err)
    return DEFAULT_STORE_CATEGORIES
  }
}

/**
 * Save / Add a new store category for the seller
 */
export async function saveSellerCategory(categoryInput) {
  const current = getStoredSellerCategories()

  // Generate unique ID & Slug
  const generatedId = `sc-${Date.now()}`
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

  const newCategory = {
    id: generatedId,
    name: categoryInput.name.trim(),
    slug: generatedSlug,
    globalCategoryId: categoryInput.globalCategoryId || 'c1a2b3c4-d5e6-7f8a-9b0c-1d2e3f4a5b6c',
    globalCategoryName: mappedGlobal ? mappedGlobal.name : (categoryInput.globalCategoryName || 'Global Unclassified'),
    status: categoryInput.status || 'APPROVED',
    productCount: 0,
    description: categoryInput.description?.trim() || '',
    suggestedTypes: Array.isArray(categoryInput.suggestedTypes)
      ? categoryInput.suggestedTypes
      : (mappedGlobal?.suggestedTypes || []),
    createdAt: new Date().toISOString(),
  }

  // Attempt backend Catalog Service API call (scope=STORE)
  try {
    await request('/categories', {
      method: 'POST',
      body: JSON.stringify({
        name: newCategory.name,
        scope: 'STORE',
        globalCategoryId: newCategory.globalCategoryId,
        parentId: categoryInput.parentId || null,
      }),
    })
  } catch (apiErr) {
    console.info('Backend category API offline, saving store category locally:', apiErr?.message || apiErr)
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
