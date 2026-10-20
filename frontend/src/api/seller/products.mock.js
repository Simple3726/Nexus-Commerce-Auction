/**
 * Mock data for Seller Product Management Hub
 * Aligns with NEXUS Catalog & Seller schema
 */

export const INITIAL_SELLER_PRODUCTS = [
  {
    id: 'prod-001',
    name: 'Vintage Chrono Mechanical Watch 1970s',
    sku: 'NX-WATCH-70S',
    category: 'Haute Horology',
    condition: 'USED',
    displayPrice: 3500000,
    compareAtPrice: 4200000,
    stock: 7,
    lowStockThreshold: 5,
    status: 'ACTIVE',
    isAuctionEnabled: true,
    currentBid: 3850000,
    bidCount: 14,
    thumbnail: 'https://images.unsplash.com/photo-1524805444758-089113d48a6d?auto=format&fit=crop&w=400&q=80',
    salesCount: 18,
    createdAt: '2026-09-15T08:30:00Z',
    rating: 4.9,
  },
  {
    id: 'prod-002',
    name: 'Sony WH-1000XM5 Wireless Headphones',
    sku: 'NX-WHXM5-BLK',
    category: 'Audio & Acoustics',
    condition: 'NEW',
    displayPrice: 8490000,
    compareAtPrice: 9990000,
    stock: 4,
    lowStockThreshold: 10,
    status: 'ACTIVE',
    isAuctionEnabled: false,
    currentBid: null,
    bidCount: 0,
    thumbnail: 'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?auto=format&fit=crop&w=400&q=80',
    salesCount: 48,
    createdAt: '2026-09-18T10:15:00Z',
    rating: 4.9,
  },
  {
    id: 'prod-003',
    name: 'MacBook Air M4 (16GB RAM / 512GB SSD)',
    sku: 'NX-MBA-M4-SLV',
    category: 'Computers',
    condition: 'NEW',
    displayPrice: 28990000,
    compareAtPrice: 31990000,
    stock: 18,
    lowStockThreshold: 5,
    status: 'ACTIVE',
    isAuctionEnabled: false,
    currentBid: null,
    bidCount: 0,
    thumbnail: 'https://images.unsplash.com/photo-1517336714731-489689fd1ca8?auto=format&fit=crop&w=400&q=80',
    salesCount: 24,
    createdAt: '2026-09-20T14:00:00Z',
    rating: 5.0,
  },
  {
    id: 'prod-004',
    name: 'Custom Artisan Keycaps - Koi Pond Special Edition',
    sku: 'NX-KEYCAP-KOI',
    category: 'Mechanical Keyboards',
    condition: 'NEW',
    displayPrice: 1250000,
    compareAtPrice: 1500000,
    stock: 12,
    lowStockThreshold: 5,
    status: 'ACTIVE',
    isAuctionEnabled: true,
    currentBid: 1450000,
    bidCount: 9,
    thumbnail: 'https://images.unsplash.com/photo-1587829741301-dc798b83add3?auto=format&fit=crop&w=400&q=80',
    salesCount: 31,
    createdAt: '2026-09-22T09:45:00Z',
    rating: 4.8,
  },
  {
    id: 'prod-005',
    name: 'Leica M11 Rangefinder Camera Body - Silver Chrome',
    sku: 'NX-LEICA-M11',
    category: 'Cameras & Optics',
    condition: 'USED',
    displayPrice: 195000000,
    compareAtPrice: 210000000,
    stock: 2,
    lowStockThreshold: 3,
    status: 'ACTIVE',
    isAuctionEnabled: true,
    currentBid: 205000000,
    bidCount: 28,
    thumbnail: 'https://images.unsplash.com/photo-1516035069371-29a1b244cc32?auto=format&fit=crop&w=400&q=80',
    salesCount: 3,
    createdAt: '2026-09-25T11:20:00Z',
    rating: 5.0,
  },
  {
    id: 'prod-006',
    name: 'Canon EOS R50 Mirrorless Creator Kit',
    sku: 'NX-EOS-R50-KIT',
    category: 'Cameras & Optics',
    condition: 'NEW',
    displayPrice: 18500000,
    compareAtPrice: 20000000,
    stock: 9,
    lowStockThreshold: 4,
    status: 'ACTIVE',
    isAuctionEnabled: false,
    currentBid: null,
    bidCount: 0,
    thumbnail: 'https://images.unsplash.com/photo-1502920917128-1aa500764cbd?auto=format&fit=crop&w=400&q=80',
    salesCount: 16,
    createdAt: '2026-09-28T16:10:00Z',
    rating: 4.8,
  },
  {
    id: 'prod-007',
    name: 'Nike Air Max 90 Retro Collector Edition',
    sku: 'NX-AM90-OG-09',
    category: 'Apparel & Footwear',
    condition: 'NEW',
    displayPrice: 3850000,
    compareAtPrice: 4500000,
    stock: 2,
    lowStockThreshold: 6,
    status: 'ACTIVE',
    isAuctionEnabled: false,
    currentBid: null,
    bidCount: 0,
    thumbnail: 'https://images.unsplash.com/photo-1542291026-7eec264c27ff?auto=format&fit=crop&w=400&q=80',
    salesCount: 35,
    createdAt: '2026-10-01T13:00:00Z',
    rating: 4.7,
  },
  {
    id: 'prod-008',
    name: 'Logitech MX Master 3S Ergonomic Mouse',
    sku: 'NX-MXM3S-GRPH',
    category: 'Computers',
    condition: 'NEW',
    displayPrice: 2450000,
    compareAtPrice: 2800000,
    stock: 22,
    lowStockThreshold: 8,
    status: 'ACTIVE',
    isAuctionEnabled: false,
    currentBid: null,
    bidCount: 0,
    thumbnail: 'https://images.unsplash.com/photo-1615663245857-ac93bb7c39e7?auto=format&fit=crop&w=400&q=80',
    salesCount: 52,
    createdAt: '2026-10-03T10:00:00Z',
    rating: 4.9,
  },
  {
    id: 'prod-009',
    name: 'Keychron Q1 Pro Custom Wireless Keyboard',
    sku: 'NX-Q1PRO-WHT',
    category: 'Mechanical Keyboards',
    condition: 'NEW',
    displayPrice: 4290000,
    compareAtPrice: 4800000,
    stock: 0,
    lowStockThreshold: 5,
    status: 'ACTIVE',
    isAuctionEnabled: false,
    currentBid: null,
    bidCount: 0,
    thumbnail: 'https://images.unsplash.com/photo-1595225476474-87563907a212?auto=format&fit=crop&w=400&q=80',
    salesCount: 29,
    createdAt: '2026-10-05T08:00:00Z',
    rating: 4.9,
  },
  {
    id: 'prod-010',
    name: 'Vintage Leather Camera Strap Artisan Edition',
    sku: 'LCS-BRN-01',
    category: 'Cameras & Optics',
    condition: 'NEW',
    displayPrice: 850000,
    compareAtPrice: 1100000,
    stock: 0,
    lowStockThreshold: 5,
    status: 'DRAFT',
    isAuctionEnabled: false,
    currentBid: null,
    bidCount: 0,
    thumbnail: 'https://images.unsplash.com/photo-1526170375885-4d8ecf77b99f?auto=format&fit=crop&w=400&q=80',
    salesCount: 0,
    createdAt: '2026-10-08T15:30:00Z',
    rating: 0,
  },
  {
    id: 'prod-011',
    name: 'Mechanical Keyboard Linear Switches Box (90x)',
    sku: 'NX-SWITCH-L90',
    category: 'Mechanical Keyboards',
    condition: 'NEW',
    displayPrice: 690000,
    compareAtPrice: 850000,
    stock: 35,
    lowStockThreshold: 10,
    status: 'ACTIVE',
    isAuctionEnabled: false,
    currentBid: null,
    bidCount: 0,
    thumbnail: 'https://images.unsplash.com/photo-1618384887929-16ec33fab9ef?auto=format&fit=crop&w=400&q=80',
    salesCount: 44,
    createdAt: '2026-10-10T09:00:00Z',
    rating: 4.8,
  },
  {
    id: 'prod-012',
    name: 'Rolex Submariner Date Ref. 126610LN',
    sku: 'NX-SUB-126610',
    category: 'Haute Horology',
    condition: 'USED',
    displayPrice: 345000000,
    compareAtPrice: 360000000,
    stock: 1,
    lowStockThreshold: 2,
    status: 'ACTIVE',
    isAuctionEnabled: true,
    currentBid: 358000000,
    bidCount: 32,
    thumbnail: 'https://images.unsplash.com/photo-1522335789203-aabd1fc54bc9?auto=format&fit=crop&w=400&q=80',
    salesCount: 1,
    createdAt: '2026-10-12T17:00:00Z',
    rating: 5.0,
  },
]

export const PRODUCT_CATEGORIES = [
  'All Categories',
  'Haute Horology',
  'Audio & Acoustics',
  'Computers',
  'Mechanical Keyboards',
  'Cameras & Optics',
  'Apparel & Footwear',
]

const STORAGE_KEY = 'nexus_seller_products'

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

export function saveSellerProduct(product) {
  const current = getStoredSellerProducts()
  const newProduct = {
    ...product,
    id: product.id || `prod-${Date.now()}`,
    createdAt: product.createdAt || new Date().toISOString(),
  }
  const updated = [newProduct, ...current]
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(updated))
    } catch {
      // storage full or disabled
    }
  }
  return updated
}

export function updateStoredSellerProduct(id, updates) {
  const current = getStoredSellerProducts()
  const updated = current.map((p) => (p.id === id ? { ...p, ...updates } : p))
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(updated))
    } catch {
      // storage full or disabled
    }
  }
  return updated
}

export function deleteStoredSellerProduct(idOrIds) {
  const current = getStoredSellerProducts()
  const ids = Array.isArray(idOrIds) ? idOrIds : [idOrIds]
  const updated = current.filter((p) => !ids.includes(p.id))
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(updated))
    } catch {
      // storage full or disabled
    }
  }
  return updated
}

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
