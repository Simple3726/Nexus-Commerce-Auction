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

const VI_TO_EN_EXACT_MAP = {
  'nến thơm nghệ thuật handmade': 'Handmade Artisan Scented Candles',
  'tiệm nến thơm & decor': 'Scented Candles & Decor Studio',
  'đồng hồ chronograph cổ điển': 'Vintage Chronograph Watches',
  'bàn phím cơ custom': 'Custom Mechanical Keyboards',
  'nến thơm organic tinh dầu bưởi': 'Organic Pomelo Essential Oil Scented Candle',
  'nến thơm & tinh dầu': 'Scented Candles & Essential Oils',
  'nến thơm': 'Scented Candles',
  'tinh dầu': 'Essential Oils',
  'máy ảnh mirrorless sony': 'Sony Mirrorless Cameras',
  'thời trang nam cao cấp': "Luxury Men's Fashion",
  'tai nghe audiophile': 'Audiophile Headphones',
  'fashion & luxury apparel (thời trang & may mặc)': 'Fashion & Luxury Apparel',
  'đồ gia dụng & đời sống › trang trí nội thất › nến thơm & tinh dầu':
    'Home & Living › Interior Decor › Scented Candles & Essential Oils',
  'đồ gia dụng & đời sống > trang trí nội thất > nến thơm & tinh dầu':
    'Home & Living > Interior Decor > Scented Candles & Essential Oils',
  'sáp đậu nành': 'Soy Wax',
  'hương gỗ & hoa': 'Woody & Floral',
  'bấc gỗ tự nhiên': 'Natural Wood Wick',
  'decor': 'Home Decor',
}

export function translateViToEn(str) {
  if (!str || typeof str !== 'string') return str
  const trimmed = str.trim()
  const lower = trimmed.toLowerCase()
  if (VI_TO_EN_EXACT_MAP[lower]) {
    return VI_TO_EN_EXACT_MAP[lower]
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
  const translatedName = translateViToEn(cat.name || cat.storeCategoryName || '')
  const translatedGlobal = translateViToEn(cat.globalCategoryName || '')
  const translatedProposed = cat.proposedCategoryPath ? translateViToEn(cat.proposedCategoryPath) : null
  const nameChanged = Boolean(cat.name && translatedName && cat.name !== translatedName)
  const slug = nameChanged || !cat.slug ? toSlug(translatedName) : cat.slug
  const suggestedTypes = Array.isArray(cat.suggestedTypes)
    ? cat.suggestedTypes.map((t) => translateViToEn(t))
    : []

  return {
    ...cat,
    name: translatedName || cat.name,
    storeCategoryName: translatedName || cat.storeCategoryName || cat.name,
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
export async function getGlobalMappingOptions() {
  const defaultById = new Map(DEFAULT_GLOBAL_MAPPING_OPTIONS.map((opt) => [opt.id, opt]))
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
      const resultMap = new Map()

      const level2Groups = await Promise.all(
        level1Items.map(async (l1) => {
          try {
            const children = await fetchChildren(l1.id)
            return { l1, children: Array.isArray(children) ? children : [] }
          } catch {
            return { l1, children: [] }
          }
        })
      )

      for (const { l1, children: l2Items } of level2Groups) {
        const defL1 = defaultById.get(l1.id)
        const l1Name = translateViToEn(l1.name || defL1?.name)
        resultMap.set(l1.id, {
          id: l1.id,
          name: l1Name,
          rawName: l1Name,
          level: 1,
          parentId: null,
          suggestedTypes: l1.suggestedTypes?.length ? l1.suggestedTypes : (defL1?.suggestedTypes || []),
        })

        const level3Groups = await Promise.all(
          l2Items.map(async (l2) => {
            try {
              const children = await fetchChildren(l2.id)
              return { l2, children: Array.isArray(children) ? children : [] }
            } catch {
              return { l2, children: [] }
            }
          })
        )

        for (const { l2, children: l3Items } of level3Groups) {
          const defL2 = defaultById.get(l2.id)
          const l2Clean = translateViToEn(l2.name)
          const l2Path = translateViToEn(defL2?.name || `${l1Name} > ${l2Clean}`)
          resultMap.set(l2.id, {
            id: l2.id,
            name: l2Path,
            rawName: l2Clean,
            level: 2,
            parentId: l1.id,
            suggestedTypes: l2.suggestedTypes?.length ? l2.suggestedTypes : (defL2?.suggestedTypes || []),
          })

          for (const l3 of l3Items) {
            const defL3 = defaultById.get(l3.id)
            const l3Clean = translateViToEn(l3.name)
            const l3Path = translateViToEn(defL3?.name || `${l1Name} > ${l2Clean} > ${l3Clean}`)
            resultMap.set(l3.id, {
              id: l3.id,
              name: l3Path,
              rawName: l3Clean,
              level: 3,
              parentId: l2.id,
              suggestedTypes: l3.suggestedTypes?.length ? l3.suggestedTypes : (defL3?.suggestedTypes || []),
            })
          }
        }

        // Also include any standard 3-level subcategories under this L1 if the DB only seeded L1
        for (const opt of DEFAULT_GLOBAL_MAPPING_OPTIONS) {
          if (opt.parentId === l1.id && !resultMap.has(opt.id)) {
            resultMap.set(opt.id, opt)
            for (const subOpt of DEFAULT_GLOBAL_MAPPING_OPTIONS) {
              if (subOpt.parentId === opt.id && !resultMap.has(subOpt.id)) {
                resultMap.set(subOpt.id, subOpt)
              }
            }
          }
        }
      }

      // Include remaining standard taxonomy trees (e.g., Home & Living) so all 3-level mappings are available
      for (const opt of DEFAULT_GLOBAL_MAPPING_OPTIONS) {
        if (!resultMap.has(opt.id)) {
          resultMap.set(opt.id, opt)
        }
      }

      return Array.from(resultMap.values())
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
          return parsed.map((c) => normalizeCategoryToEnglish(c))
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
            (existing.name && cat.name && translateViToEn(existing.name).toLowerCase() === translateViToEn(cat.name).toLowerCase())
          ) {
            matchedKey = key
            break
          }
        }

        if (matchedKey) {
          const existing = combinedMap.get(matchedKey)
          const nameLower = (existing.name || cat.name || '').toLowerCase()
          const isCandle = isCandleText(existing.name || cat.name, existing.slug || cat.slug)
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
          const isCandle = isCandleText(cat.name, cat.slug)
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
                const isCandleItem = isCandleText(item.name, item.slug)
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

  const merged = Array.from(combinedMap.values()).map((c) => {
    const rawName = c.name
    const norm = normalizeCategoryToEnglish(c)
    if (rawName && norm.name && rawName !== norm.name && isUuid(norm.id)) {
      request(`/seller/categories/${norm.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          name: norm.name,
          globalCategoryId: norm.globalCategoryId,
          description: norm.description || '',
        }),
      }).catch(() => {})
    }
    return norm
  })

  if (typeof window !== 'undefined' && merged.length > 0) {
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

