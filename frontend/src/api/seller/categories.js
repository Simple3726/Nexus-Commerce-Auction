import { request } from '../client'
import { getAuthUser } from '../../utils/auth'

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
  return String(str)
    .toLowerCase()
    .replace(/[đĐ]/g, 'd')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s-]/g, '')
    .trim()
    .replace(/[\s_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

const VI_TO_EN_EXACT_MAP = {
  'fashion & luxury apparel (thời trang & may mặc)': 'Fashion & Luxury Apparel',
  'đồ gia dụng & đời sống › trang trí nội thất › nến thơm & tinh dầu':
    'Home & Living › Interior Decor › Scented Candles & Essential Oils',
  'đồ gia dụng & đời sống > trang trí nội thất > nến thơm & tinh dầu':
    'Home & Living > Interior Decor > Scented Candles & Essential Oils',
}

const RESTORE_SELLER_VI_MAP = {
  'organic pomelo essential oil scented candle': 'Nến thơm Organic tinh dầu bưởi',
  'handmade artisan scented candles': 'Nến thơm nghệ thuật Handmade',
  'scented candles & decor studio': 'Tiệm Nến Thơm & Decor',
}

export function restoreSellerOriginalName(str) {
  if (!str || typeof str !== 'string') return str
  const trimmed = str.trim()
  const lower = trimmed.toLowerCase()
  if (RESTORE_SELLER_VI_MAP[lower]) {
    return RESTORE_SELLER_VI_MAP[lower]
  }
  return str
}

export function translateViToEn(str) {
  if (!str || typeof str !== 'string') return str
  const trimmed = str.trim()
  const lower = trimmed.toLowerCase()
  if (VI_TO_EN_EXACT_MAP[lower]) {
    return VI_TO_EN_EXACT_MAP[lower]
  }
  // Handle "Vietnamese (English)" pattern from DB, e.g. "Áo Khoác & Blazer (Jackets & Outerwear)"
  const viPrefixEnParenMatch = trimmed.match(/^([^()]*[\u00C0-\u024F\u1E00-\u1EFF]+[^()]*)\(([^()]+)\)$/)
  if (viPrefixEnParenMatch && !/[\u00C0-\u024F\u1E00-\u1EFF]/.test(viPrefixEnParenMatch[2])) {
    return viPrefixEnParenMatch[2].trim()
  }
  let cleaned = trimmed.replace(/\s*\(Thời Trang & May Mặc\)/gi, '')
  cleaned = cleaned.replace(/\s*\([^)]*[\u00C0-\u024F\u1E00-\u1EFF]+[^)]*\)/g, '').trim()
  if (VI_TO_EN_EXACT_MAP[cleaned.toLowerCase()]) {
    return VI_TO_EN_EXACT_MAP[cleaned.toLowerCase()]
  }
  return cleaned || trimmed
}

export function isCandleText(name, slug = '') {
  const n = (name || '').toLowerCase()
  const s = (slug || '').toLowerCase()
  return (
    n.includes('nến') ||
    n.includes('scented candle') ||
    n.includes('candles & decor') ||
    s.includes('nen-thom') ||
    s.includes('scented-candle')
  )
}

export function normalizeCategoryToEnglish(cat) {
  if (!cat || typeof cat !== 'object') return cat
  const restoredName = restoreSellerOriginalName(cat.name || cat.storeCategoryName || '')
  const translatedGlobal = translateViToEn(cat.globalCategoryName || '')
  const translatedProposed = cat.proposedCategoryPath ? translateViToEn(cat.proposedCategoryPath) : null
  const slug = cat.slug || toSlug(restoredName)
  const suggestedTypes = Array.isArray(cat.suggestedTypes) ? cat.suggestedTypes : []

  return {
    ...cat,
    name: restoredName || cat.name,
    storeCategoryName: restoredName || cat.storeCategoryName || cat.name,
    slug,
    globalCategoryName: translatedGlobal || cat.globalCategoryName,
    ...(translatedProposed ? { proposedCategoryPath: translatedProposed } : {}),
    suggestedTypes,
  }
}

function extractProposedPath(reason) {
  if (!reason || typeof reason !== 'string') return null
  const match = reason.match(/\[(?:CÂY ĐỀ XUẤT|PROPOSED_TREE):\s*([^\]]+)\]/i)
  return match && match[1] ? match[1].trim() : null
}

export const DEFAULT_GLOBAL_MAPPING_OPTIONS = [
  {
    id: '00000000-0000-0000-0000-000000000003',
    name: 'Bespoke Keyboards & Peripherals',
    level: 1,
    parentId: null,
    suggestedTypes: [
      'Wireless',
      'Mechanical',
      'Bluetooth 5.2',
      '2.4GHz Dongle',
      'Hot-Swap PCB',
      'Gasket Mount',
      'Aluminum CNC',
    ],
  },
  {
    id: '30000000-0000-0000-0000-000000000001',
    name: 'Bespoke Keyboards & Peripherals > Custom Keyboards',
    level: 2,
    parentId: '00000000-0000-0000-0000-000000000003',
    suggestedTypes: [
      'Wireless',
      'Mechanical',
      'Hot-Swap PCB',
      'Gasket Mount',
      'Aluminum CNC',
      'Bluetooth',
    ],
  },
  {
    id: '30000000-0000-0000-0000-000000000002',
    name: 'Keyboards > Custom Keyboards > Custom Mechanical Keyboards',
    level: 3,
    parentId: '30000000-0000-0000-0000-000000000001',
    suggestedTypes: [
      'Wireless',
      'Mechanical',
      'Bluetooth 5.2',
      '2.4GHz Dongle',
      'Hot-Swap PCB',
      'Gasket Mount',
      'Aluminum CNC',
    ],
  },
  {
    id: '30000000-0000-0000-0000-000000000004',
    name: 'Keyboards > Custom Keyboards > Hot-Swap DIY Kits',
    level: 3,
    parentId: '30000000-0000-0000-0000-000000000001',
    suggestedTypes: [
      'Hot-Swap PCB',
      'Barebone Kit',
      'Gasket Mount',
      'Plate-Mount',
      'South-Facing RGB',
    ],
  },
  {
    id: '30000000-0000-0000-0000-000000000003',
    name: 'Keyboards > Custom Keyboards > Keycaps & Switches',
    level: 3,
    parentId: '30000000-0000-0000-0000-000000000001',
    suggestedTypes: [
      'Linear Switches',
      'Tactile Switches',
      'PBT Dye-Sub',
      'Artisan Keycaps',
      'Double-Shot ABS',
    ],
  },
  {
    id: '151dd1f5-ed4c-4043-9aac-95ca45084276',
    name: 'Electronic',
    level: 1,
    parentId: null,
    suggestedTypes: ['Smartphone', 'Android', 'Apple', 'Samsung', '5G Flagship'],
  },
  {
    id: '07c88e52-02b6-4bcc-8fd4-97d097a699fe',
    name: 'Electronic > Phone',
    level: 2,
    parentId: '151dd1f5-ed4c-4043-9aac-95ca45084276',
    suggestedTypes: ['5G Flagship', 'Smartphone', 'Android', 'iOS', 'OLED 120Hz'],
  },
  {
    id: '5f82b5cc-6d78-49a3-91ab-16bd63f85e0a',
    name: 'Electronic > Phone > Android',
    level: 3,
    parentId: '07c88e52-02b6-4bcc-8fd4-97d097a699fe',
    suggestedTypes: ['5G Flagship', 'Snapdragon 8', 'OLED 120Hz', 'Fast Charging', 'Foldable'],
  },
  {
    id: 'b4ab4f30-4089-413d-ba99-0a2aee4ec89f',
    name: 'Electronic > Phone > Apple',
    level: 3,
    parentId: '07c88e52-02b6-4bcc-8fd4-97d097a699fe',
    suggestedTypes: ['iPhone Pro', 'iOS', 'A17 Pro', 'Super Retina XDR', 'Titanium Frame'],
  },
  {
    id: '5e7709d8-2624-4fcc-9fe9-88b29fa510d1',
    name: 'Electronic > Phone > Samsung',
    level: 3,
    parentId: '07c88e52-02b6-4bcc-8fd4-97d097a699fe',
    suggestedTypes: ['Galaxy Ultra', 'Dynamic AMOLED', 'S-Pen', 'Periscope Zoom', 'One UI'],
  },
  {
    id: '40000000-0000-0000-0000-000000000001',
    name: 'Electronic > Cameras & Optics',
    level: 2,
    parentId: '151dd1f5-ed4c-4043-9aac-95ca45084276',
    suggestedTypes: ['Mirrorless', 'Full-Frame', 'APS-C', 'Lenses', '4K 120fps', 'Optical Zoom'],
  },
  {
    id: '40000000-0000-0000-0000-000000000002',
    name: 'Electronic > Cameras & Optics > Sony (Alpha / Mirrorless / Lenses)',
    level: 3,
    parentId: '40000000-0000-0000-0000-000000000001',
    suggestedTypes: ['Sony Alpha', 'Mirrorless Full-Frame', 'APS-C', 'E-Mount', 'G Master Lens', 'Cinema Line'],
  },
  {
    id: '40000000-0000-0000-0000-000000000003',
    name: 'Electronic > Cameras & Optics > Canon (EOS R / Cinema EOS)',
    level: 3,
    parentId: '40000000-0000-0000-0000-000000000001',
    suggestedTypes: ['Canon EOS R', 'RF Mount', 'Dual Pixel', 'Full-Frame', 'L-Series Lens'],
  },
  {
    id: '40000000-0000-0000-0000-000000000004',
    name: 'Electronic > Cameras & Optics > Fujifilm & Nikon',
    level: 3,
    parentId: '40000000-0000-0000-0000-000000000001',
    suggestedTypes: ['X-Mount', 'Z-Mount', 'Film Simulation', 'Medium Format', 'Weather-Sealed'],
  },
  {
    id: '00000000-0000-0000-0000-000000000001',
    name: 'Haute Horology & Timepieces',
    level: 1,
    parentId: null,
    suggestedTypes: ['Automatic Movement', 'Chronograph', 'Diver 300m', 'Tourbillon', 'Vintage NOS', 'Luxury Swiss'],
  },
  {
    id: '10000000-0000-0000-0000-000000000001',
    name: 'Haute Horology & Timepieces > Luxury Watches',
    level: 2,
    parentId: '00000000-0000-0000-0000-000000000001',
    suggestedTypes: ['Automatic Movement', 'Chronograph', 'Diver 300m', 'Vintage NOS', 'COSC Certified'],
  },
  {
    id: '10000000-0000-0000-0000-000000000002',
    name: 'Horology > Luxury Watches > Mechanical Chronographs',
    level: 3,
    parentId: '10000000-0000-0000-0000-000000000001',
    suggestedTypes: ['Automatic Movement', 'Chronograph', 'Valjoux 72', 'Manual Wind', 'Vintage NOS'],
  },
  {
    id: '10000000-0000-0000-0000-000000000003',
    name: 'Horology > Luxury Watches > Automatic Timepieces',
    level: 3,
    parentId: '10000000-0000-0000-0000-000000000001',
    suggestedTypes: ['Automatic', 'Swiss Made', 'COSC Certified', 'Sapphire Glass', 'Exhibition Caseback'],
  },
  {
    id: '10000000-0000-0000-0000-000000000004',
    name: 'Horology > Luxury Watches > Diver 300m+',
    level: 3,
    parentId: '10000000-0000-0000-0000-000000000001',
    suggestedTypes: ['Diver 300m', 'Helium Valve', 'Rotating Bezel', 'Super-LumiNova', 'Screw-Down Crown'],
  },
  {
    id: '00000000-0000-0000-0000-000000000002',
    name: 'Precision Audio & Studio Gear',
    level: 1,
    parentId: null,
    suggestedTypes: ['Noise-Cancelling', 'Wireless', 'Over-Ear', 'In-Ear', 'True Wireless (TWS)', 'Open-Back', 'Studio Monitor', 'Audiophile DAC'],
  },
  {
    id: '20000000-0000-0000-0000-000000000001',
    name: 'Precision Audio & Studio Gear > Audio Equipment',
    level: 2,
    parentId: '00000000-0000-0000-0000-000000000002',
    suggestedTypes: ['Headphones', 'Studio Monitors', 'Audiophile DAC', 'Balanced XLR', 'Class D'],
  },
  {
    id: '20000000-0000-0000-0000-000000000002',
    name: 'Audio > Audio Equipment > Headphones & Earphones',
    level: 3,
    parentId: '20000000-0000-0000-0000-000000000001',
    suggestedTypes: ['Planar Magnetic', 'Open-Back', 'Noise-Cancelling', 'In-Ear Monitors (IEM)', 'True Wireless'],
  },
  {
    id: '20000000-0000-0000-0000-000000000003',
    name: 'Audio > Audio Equipment > Studio Monitors',
    level: 3,
    parentId: '20000000-0000-0000-0000-000000000001',
    suggestedTypes: ['Nearfield Monitor', 'Bi-Amped', 'Class D', 'Active Studio Speaker', 'Balanced XLR'],
  },
  {
    id: '20000000-0000-0000-0000-000000000004',
    name: 'Audio > Audio Equipment > DACs & Amplifiers',
    level: 3,
    parentId: '20000000-0000-0000-0000-000000000001',
    suggestedTypes: ['Audiophile DAC', 'Vacuum Tube Amp', 'Balanced XLR', 'MQA / DSD512', 'ES9038Pro'],
  },
  {
    id: '50000000-0000-0000-0000-000000000001',
    name: 'Fashion & Luxury Apparel',
    level: 1,
    parentId: null,
    suggestedTypes: ['Men', 'Women', 'Apparel', 'Clothing', 'Authentic'],
  },
  {
    id: '50000000-0000-0000-0000-000000000002',
    name: "Fashion & Luxury Apparel > Men's Fashion",
    level: 2,
    parentId: '50000000-0000-0000-0000-000000000001',
    suggestedTypes: ['Shirts', 'Jackets', 'Jeans', 'Blazer'],
  },
  {
    id: '50000000-0000-0000-0000-000000000003',
    name: "Fashion > Men's Fashion > Shirts & Polos",
    level: 3,
    parentId: '50000000-0000-0000-0000-000000000002',
    suggestedTypes: ['Oxford Shirt', 'Polo Pique', 'Linen', 'Slim-Fit'],
  },
  {
    id: '50000000-0000-0000-0000-000000000004',
    name: "Fashion > Men's Fashion > Jackets & Outerwear",
    level: 3,
    parentId: '50000000-0000-0000-0000-000000000002',
    suggestedTypes: ['Blazer', 'Trench Coat', 'Bomber', 'Leather Jacket'],
  },
  {
    id: '50000000-0000-0000-0000-000000000005',
    name: "Fashion > Men's Fashion > Pants & Denim",
    level: 3,
    parentId: '50000000-0000-0000-0000-000000000002',
    suggestedTypes: ['Selvedge Denim', 'Trousers', 'Chino Pants', 'Raw Denim'],
  },
  {
    id: '50000000-0000-0000-0000-000000000006',
    name: "Fashion & Luxury Apparel > Women's Fashion",
    level: 2,
    parentId: '50000000-0000-0000-0000-000000000001',
    suggestedTypes: ['Dresses', 'Handbags', 'Blouses', 'Silk'],
  },
  {
    id: '50000000-0000-0000-0000-000000000007',
    name: "Fashion > Women's Fashion > Designer Dresses & Gowns",
    level: 3,
    parentId: '50000000-0000-0000-0000-000000000006',
    suggestedTypes: ['Evening Gown', 'Maxi Dress', 'Silk', 'Patterns'],
  },
  {
    id: '50000000-0000-0000-0000-000000000009',
    name: 'Fashion & Luxury Apparel > Footwear & Sneakers',
    level: 2,
    parentId: '50000000-0000-0000-0000-000000000001',
    suggestedTypes: ['Sneakers', 'Leather Shoes', 'Loafers', 'Boots'],
  },
  {
    id: '50000000-0000-0000-0000-000000000010',
    name: 'Fashion > Footwear & Sneakers > Limited Sneakers',
    level: 3,
    parentId: '50000000-0000-0000-0000-000000000009',
    suggestedTypes: ['Retro High', 'Limited Edition', 'Deadstock', 'Authentic'],
  },
  {
    id: '60000000-0000-0000-0000-000000000001',
    name: 'Home & Living',
    level: 1,
    parentId: null,
    suggestedTypes: ['Soy Wax', 'Woody & Floral', 'Natural Wood Wick', 'Handmade Decor', 'Aromatherapy', 'Interior Decor'],
  },
  {
    id: '60000000-0000-0000-0000-000000000002',
    name: 'Home & Living > Interior Decor',
    level: 2,
    parentId: '60000000-0000-0000-0000-000000000001',
    suggestedTypes: ['Soy Wax', 'Woody & Floral', 'Natural Wood Wick', 'Handmade Decor', 'Aromatherapy', 'Ambient Lighting'],
  },
  {
    id: '60000000-0000-0000-0000-000000000003',
    name: 'Home & Living > Interior Decor > Scented Candles & Essential Oils',
    level: 3,
    parentId: '60000000-0000-0000-0000-000000000002',
    suggestedTypes: ['Soy Wax', 'Woody & Floral', 'Natural Wood Wick', 'Handmade Decor', 'Aromatherapy', 'Essential Oils'],
  },
]

/**
 * Fetch live 3-level GLOBAL categories tree directly from Backend catalog-service
 * (GET /api/v1/categories?scope=GLOBAL&parentId={id}&limit=100), merged with full 3-level taxonomy paths.
 */
// In-memory state (no localStorage)
let sellerCategoriesState = []
let globalCategoriesState = []
let globalMappingPromise = null

/**
 * Fetch live 3-level GLOBAL categories tree strictly from Supabase via Backend catalog-service
 * (GET /api/v1/categories?scope=GLOBAL&parentId={id}&limit=100).
 * Only returns categories that exist in Supabase.
 */
export async function getGlobalMappingOptions(forceRefresh = false) {
  if (!forceRefresh && globalCategoriesState.length > 0) {
    return globalCategoriesState
  }
  if (!forceRefresh && globalMappingPromise) {
    return globalMappingPromise
  }

  globalMappingPromise = (async () => {
    try {
      const fetchChildren = async (parentId = null) => {
        const url = parentId
          ? `/categories?scope=GLOBAL&parentId=${parentId}&limit=100`
          : '/categories?scope=GLOBAL&limit=100'
        const res = await request(url, { method: 'GET' })
        return res?.items || res?.data?.items || res?.data || (Array.isArray(res) ? res : [])
      }

      const level1Items = await fetchChildren(null)
      if (Array.isArray(level1Items) && level1Items.length > 0) {
        const resultList = []

        // Fetch sequentially to avoid exhausting catalog-service HikariCP pool (max 3-5 connections)
        for (const l1 of level1Items) {
          const l1Name = translateViToEn(l1.name)
          resultList.push({
            id: l1.id,
            name: l1Name,
            rawName: l1Name,
            level: 1,
            parentId: null,
            suggestedTypes: Array.isArray(l1.suggestedTypes) ? l1.suggestedTypes : [],
          })

          let l2Items = []
          try {
            const children = await fetchChildren(l1.id)
            l2Items = Array.isArray(children) ? children : []
          } catch {
            l2Items = []
          }

          for (const l2 of l2Items) {
            const l2Clean = translateViToEn(l2.name)
            const l2Path = `${l1Name} > ${l2Clean}`
            resultList.push({
              id: l2.id,
              name: l2Path,
              rawName: l2Clean,
              level: 2,
              parentId: l1.id,
              suggestedTypes: Array.isArray(l2.suggestedTypes) ? l2.suggestedTypes : [],
            })

            let l3Items = []
            try {
              const children = await fetchChildren(l2.id)
              l3Items = Array.isArray(children) ? children : []
            } catch {
              l3Items = []
            }

            for (const l3 of l3Items) {
              const l3Clean = translateViToEn(l3.name)
              const l3Path = `${l1Name} > ${l2Clean} > ${l3Clean}`
              resultList.push({
                id: l3.id,
                name: l3Path,
                rawName: l3Clean,
                level: 3,
                parentId: l2.id,
                suggestedTypes: Array.isArray(l3.suggestedTypes) ? l3.suggestedTypes : [],
              })
            }
          }
        }

        globalCategoriesState = resultList
        return resultList
      }
    } catch (err) {
      console.info('Backend global categories API notice:', err?.message || err)
    } finally {
      globalMappingPromise = null
    }
    return globalCategoriesState
  })()

  return globalMappingPromise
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
    return Array.isArray(cats) && cats.length > 0 ? cats : []
  } catch {
    return []
  }
}

const LEGACY_STORAGE_KEY = 'nexus_seller_categories'

function hydrateSellerCategoriesFromLegacy() {
  if (sellerCategoriesState.length > 0) {
    return sellerCategoriesState
  }
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      const raw = window.localStorage.getItem(LEGACY_STORAGE_KEY)
      if (raw) {
        const parsed = JSON.parse(raw)
        if (Array.isArray(parsed) && parsed.length > 0) {
          sellerCategoriesState = parsed.map((c) => normalizeCategoryToEnglish(c))
        }
      }
    } catch {
      // ignore
    }
  }
  return sellerCategoriesState
}

/**
 * Retrieve categories from in-memory state.
 */
export function getStoredSellerCategories() {
  hydrateSellerCategoriesFromLegacy()
  return sellerCategoriesState.map((c) => normalizeCategoryToEnglish(c))
}

function readUserIdFromStoredJwt() {
  if (typeof window === 'undefined') return null
  try {
    const token =
      window.sessionStorage?.getItem('nexus_access_token') ||
      window.localStorage?.getItem('nexus_access_token')
    if (!token) return null
    const parts = token.split('.')
    if (parts.length < 2) return null
    let base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/')
    while (base64.length % 4 !== 0) base64 += '='
    const payload = JSON.parse(window.atob(base64))
    const sub = payload.userId || payload.user_id || payload.sub || payload.id
    return isUuid(sub) ? String(sub) : null
  } catch {
    return null
  }
}

function resolveValidSellerUuid(sellerId) {
  if (isUuid(sellerId)) return sellerId
  const authUser = typeof getAuthUser === 'function' ? getAuthUser() : null
  const authCandidate = authUser?.id || authUser?.userId || authUser?.user_id
  if (isUuid(authCandidate)) return String(authCandidate)
  return readUserIdFromStoredJwt()
}

/**
 * Fetch seller store categories directly from Supabase via Backend catalog-service
 * (GET /api/v1/seller/categories and GET /api/v1/categories?scope=STORE).
 * Stores results in in-memory state.
 */
export async function getSellerStoreCategories(sellerId) {
  hydrateSellerCategoriesFromLegacy()
  const activeSellerId = resolveValidSellerUuid(sellerId)

  if (globalCategoriesState.length === 0) {
    try {
      await getGlobalMappingOptions()
    } catch {
      // continue
    }
  }

  const combinedMap = new Map()

  // Seed combinedMap with current in-memory state strictly for categories matching activeSellerId
  sellerCategoriesState.forEach((cat) => {
    const key = String(cat.id || cat.storeCategoryId)
    const catSeller = cat.sellerId || cat.seller_id
    if (key && (!activeSellerId || !catSeller || String(catSeller).toLowerCase() === String(activeSellerId).toLowerCase())) {
      combinedMap.set(key, normalizeCategoryToEnglish(cat))
    }
  })

  let backendFetched = false

  // 1. Fetch from /categories?scope=STORE&sellerId=... when seller UUID is resolved
  if (activeSellerId) {
    try {
      const res = await request(`/categories?scope=STORE&sellerId=${activeSellerId}`, {
        method: 'GET',
        skipAuthRedirect: true,
      })
      const items = res?.items || res?.data?.items || res?.data || []
      if (Array.isArray(items)) {
        backendFetched = true
        items
          .filter((cat) => {
            const catSeller = cat.sellerId || cat.seller_id
            return !catSeller || String(catSeller).toLowerCase() === String(activeSellerId).toLowerCase()
          })
          .forEach((cat) => {
            const key = String(cat.id)
            const existing = combinedMap.get(key) || {}
            const gId = cat.globalCategoryId || cat.global_category_id || existing.globalCategoryId
            const matchedGlobal = globalCategoriesState.find((g) => g.id === gId)
            combinedMap.set(key, {
              ...existing,
              id: cat.id,
              storeCategoryId: cat.id,
              name: cat.name || existing.name,
              slug: cat.slug || existing.slug || toSlug(cat.name),
              globalCategoryId: gId,
              globalCategoryName:
                cat.globalCategoryName ||
                cat.global_category_name ||
                matchedGlobal?.name ||
                existing.globalCategoryName ||
                '',
              status: cat.status || existing.status || 'APPROVED',
              isBackendCategory: true,
              sellerId: cat.sellerId || cat.seller_id || activeSellerId,
              suggestedTypes:
                Array.isArray(cat.suggestedTypes) && cat.suggestedTypes.length > 0
                  ? cat.suggestedTypes
                  : existing.suggestedTypes || [],
            })
          })
      }
    } catch (err) {
      console.info('Backend store categories API notice:', err?.message || err)
    }
  }

  // 2. Fetch from /seller/categories?status=ALL&limit=100 (authoritative Supabase mapping & status)
  try {
    const serverRes = await request('/seller/categories?status=ALL&limit=100', {
      method: 'GET',
      skipAuthRedirect: true,
    })
    const serverList =
      serverRes?.items ||
      serverRes?.data?.items ||
      (Array.isArray(serverRes?.data) ? serverRes.data : Array.isArray(serverRes) ? serverRes : [])
    if (Array.isArray(serverList)) {
      backendFetched = true
      serverList.forEach((cat) => {
        let matchedKey = null
        for (const [key, existing] of combinedMap.entries()) {
          if (
            (existing.id && cat.id && String(existing.id) === String(cat.id)) ||
            (existing.storeCategoryId && cat.storeCategoryId && String(existing.storeCategoryId) === String(cat.storeCategoryId)) ||
            (existing.storeCategoryId && cat.id && String(existing.storeCategoryId) === String(cat.id)) ||
            (existing.id && cat.storeCategoryId && String(existing.id) === String(cat.storeCategoryId)) ||
            (existing.slug && cat.slug && existing.slug === cat.slug) ||
            (existing.name && cat.name && translateViToEn(existing.name).toLowerCase() === translateViToEn(cat.name).toLowerCase())
          ) {
            matchedKey = key
            break
          }
        }

        const gId = cat.globalCategoryId || cat.global_category_id || cat.globalCategory?.id
        const matchedGlobal = globalCategoriesState.find((g) => g.id === gId)
        const serverGlobalName =
          matchedGlobal?.name ||
          cat.globalCategory?.name ||
          cat.globalCategoryName ||
          cat.global_category_name ||
          ''

        const proposed =
          cat.proposedCategoryPath ||
          extractProposedPath(cat.requestReason) ||
          null

        if (matchedKey) {
          const existing = combinedMap.get(matchedKey)
          combinedMap.set(matchedKey, {
            ...existing,
            ...cat,
            sellerId: cat.sellerId || cat.seller_id || activeSellerId,
            globalCategoryId: gId || existing.globalCategoryId,
            globalCategoryName: proposed || serverGlobalName || existing.globalCategoryName || '',
            proposedCategoryPath: proposed || existing.proposedCategoryPath || null,
            status: cat.status || cat.mappingStatus || existing.status,
            reviewReason: cat.reviewReason || existing.reviewReason,
            reviewedAt: cat.reviewedAt || existing.reviewedAt,
            reviewedBy: cat.reviewedBy || existing.reviewedBy,
            suggestedTypes:
              Array.isArray(cat.suggestedTypes) && cat.suggestedTypes.length > 0
                ? cat.suggestedTypes
                : existing.suggestedTypes || [],
          })
        } else {
          const key = String(cat.id || cat.storeCategoryId)
          combinedMap.set(key, {
            ...cat,
            id: cat.id || cat.storeCategoryId,
            storeCategoryId: cat.storeCategoryId || cat.id,
            sellerId: cat.sellerId || cat.seller_id || activeSellerId,
            slug: cat.slug || toSlug(cat.name),
            globalCategoryId: gId,
            globalCategoryName: proposed || serverGlobalName,
            proposedCategoryPath: proposed,
            status: cat.status || cat.mappingStatus || 'PENDING',
          })
        }
      })
    }
  } catch {
    // continue
  }

  // Filter strictly by activeSellerId if known
  const filteredList = Array.from(combinedMap.values()).filter((c) => {
    if (!activeSellerId) return true
    const catSeller = c.sellerId || c.seller_id
    return !catSeller || String(catSeller).toLowerCase() === String(activeSellerId).toLowerCase()
  })

  const merged = filteredList.map((c) => {
    const norm = normalizeCategoryToEnglish(c)

    // Align globalCategoryId with real Supabase globalCategoriesState if matched by name
    if (globalCategoriesState.length > 0) {
      const hasExactId = globalCategoriesState.some((g) => g.id === norm.globalCategoryId)
      if (!hasExactId && norm.globalCategoryName) {
        const cleanTarget = norm.globalCategoryName.replace(/›/g, '>').trim().toLowerCase()
        const byName = globalCategoriesState.find(
          (g) =>
            g.name.toLowerCase() === cleanTarget ||
            (g.rawName && g.rawName.toLowerCase() === cleanTarget) ||
            cleanTarget.startsWith(g.name.toLowerCase() + ' >')
        )
        if (byName) {
          norm.globalCategoryId = byName.id
        }
      }
    }

    return norm
  })

  if (backendFetched || merged.length > 0) {
    sellerCategoriesState = merged
  }

  return merged
}

/**
 * Save / Add a new store category for the seller (persisted to Backend API & in-memory state)
 */
export async function saveSellerCategory(categoryInput) {
  const authUser = typeof getAuthUser === 'function' ? getAuthUser() : null
  const sellerId = resolveValidSellerUuid(categoryInput?.sellerId) || null

  const generatedId = generateUuid()
  const generatedSlug = toSlug(categoryInput.slug || categoryInput.name)

  const validGlobalCategoryId = isUuid(categoryInput.globalCategoryId)
    ? categoryInput.globalCategoryId
    : (globalCategoriesState[0]?.id || DEFAULT_GLOBAL_MAPPING_OPTIONS[0].id)

  const mappedGlobal =
    globalCategoriesState.find((g) => g.id === validGlobalCategoryId) ||
    DEFAULT_GLOBAL_MAPPING_OPTIONS.find((g) => g.id === validGlobalCategoryId)

  const proposedPath =
    categoryInput.proposedCategoryPath ||
    extractProposedPath(categoryInput.requestReason) ||
    null

  const payload = {
    name: categoryInput.name.trim(),
    scope: 'STORE',
    globalCategoryId: validGlobalCategoryId,
    parentId: categoryInput.parentId || null,
    requestReason: categoryInput.requestReason || (proposedPath ? `[PROPOSED_TREE: ${proposedPath}]` : null),
    description: categoryInput.description?.trim() || '',
  }

  let backendCat = null

  try {
    const res = await request('/categories', {
      method: 'POST',
      body: JSON.stringify(payload),
    })
    backendCat = res?.data || res
  } catch (apiErr) {
    const isOffline =
      !apiErr ||
      apiErr.status === 0 ||
      apiErr.status === 502 ||
      apiErr.status === 503 ||
      apiErr.status === 504 ||
      apiErr.status === 404 ||
      apiErr.code === 'NETWORK_ERROR' ||
      apiErr.code === 'HTTP_ERROR' ||
      (apiErr.status === 500 && (
        apiErr.message?.toLowerCase().includes('an error occurred') ||
        apiErr.message?.toLowerCase().includes('gateway') ||
        apiErr.message?.toLowerCase().includes('econnrefused')
      )) ||
      apiErr.message?.includes('Failed to fetch') ||
      apiErr.message?.includes('NetworkError') ||
      apiErr.message?.includes('ECONNREFUSED') ||
      apiErr.message?.includes('Failed to parse URL') ||
      apiErr.message?.includes('An error occurred') ||
      apiErr.message?.includes('Bad Gateway')
    if (isOffline) {
      console.info('Backend category API offline, saving to in-memory state:', apiErr?.message || apiErr)
    } else {
      console.error('Backend category creation failed:', apiErr)
      throw apiErr
    }
  }

  const newCategory = normalizeCategoryToEnglish({
    id: backendCat?.id || generatedId,
    storeCategoryId: backendCat?.id || generatedId,
    name: backendCat?.name || categoryInput.name.trim(),
    storeCategoryName: backendCat?.name || categoryInput.name.trim(),
    slug: backendCat?.slug || generatedSlug,
    globalCategoryId: validGlobalCategoryId,
    globalCategoryName:
      proposedPath ||
      categoryInput.globalCategoryName ||
      mappedGlobal?.name ||
      '',
    proposedCategoryPath: proposedPath,
    requestReason:
      categoryInput.requestReason ||
      (proposedPath ? `[PROPOSED_TREE: ${proposedPath}]` : 'New store category creation request'),
    status:
      backendCat?.mapping?.status ||
      (categoryInput.status && categoryInput.status !== 'ACTIVE' ? categoryInput.status : 'PENDING'),
    productCount: 0,
    description: categoryInput.description?.trim() || '',
    suggestedTypes:
      Array.isArray(categoryInput.suggestedTypes) && categoryInput.suggestedTypes.length > 0
        ? categoryInput.suggestedTypes
        : (mappedGlobal?.suggestedTypes || []),
    createdAt: backendCat?.createdAt || new Date().toISOString(),
    sellerId,
    sellerName: authUser?.name || 'Verified Seller',
  })

  sellerCategoriesState = [
    newCategory,
    ...sellerCategoriesState.filter(
      (c) => c.id !== newCategory.id && c.storeCategoryId !== newCategory.id
    ),
  ]

  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(LEGACY_STORAGE_KEY, JSON.stringify(sellerCategoriesState))
    } catch {
      // ignore
    }
    window.dispatchEvent(
      new CustomEvent('nexus_seller_categories_updated', { detail: [...sellerCategoriesState] })
    )
  }

  return newCategory
}

/**
 * Update an existing store category via Backend API (PATCH /api/v1/seller/categories/{id})
 */
export async function updateSellerCategory(id, updates) {
  let backendCat = null
  if (isUuid(id)) {
    try {
      const res = await request(`/seller/categories/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          name: updates.name,
          globalCategoryId: updates.globalCategoryId,
          description: updates.description,
          requestReason: updates.requestReason,
        }),
      })
      backendCat = res?.data || res
    } catch (err) {
      console.warn('Backend PATCH category failed:', err?.message || err)
    }
  }

  sellerCategoriesState = sellerCategoriesState.map((c) =>
    String(c.id || c.storeCategoryId) === String(id)
      ? normalizeCategoryToEnglish({ ...c, ...updates, ...backendCat })
      : c
  )

  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(LEGACY_STORAGE_KEY, JSON.stringify(sellerCategoriesState))
    } catch {
      // ignore
    }
    window.dispatchEvent(
      new CustomEvent('nexus_seller_categories_updated', { detail: [...sellerCategoriesState] })
    )
  }

  return { id, ...updates, ...backendCat }
}

/**
 * Delete a seller category via Backend API & update in-memory state
 */
export async function deleteSellerCategory(id, extra = {}) {
  if (!id && !extra.slug && !extra.name) return true
  const targetId = id || extra.id || extra.storeCategoryId
  const targetSlug = extra.slug || (typeof id === 'string' && !isUuid(id) ? id : null)

  if (targetId) {
    try {
      await request(`/seller/categories/${encodeURIComponent(targetId)}`, {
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

  sellerCategoriesState = sellerCategoriesState.filter((c) => {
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

  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(LEGACY_STORAGE_KEY, JSON.stringify(sellerCategoriesState))
    } catch {
      // ignore
    }
    window.dispatchEvent(
      new CustomEvent('nexus_seller_categories_updated', { detail: [...sellerCategoriesState] })
    )
  }

  return true
}

/**
 * Reset seller categories in-memory state
 */
export function resetSellerCategories() {
  sellerCategoriesState = []
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('nexus_seller_categories_updated', { detail: [] }))
  }
  return []
}
