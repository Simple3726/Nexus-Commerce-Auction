import { request, getAccessToken } from '../client'
import { getAuthUser } from '../../utils/auth'
import { getStoredSellerCategories, translateViToEn, restoreSellerOriginalName } from './categories'
import { getSellerInventory, adjustInventoryStock, fetchAllSellerInventoryPages } from './inventory'

/**
 * Local cache for seller product pricing & extra metadata
 * Ensures optional seller fields (compare_at_price, cost_per_item) are preserved.
 */
const productPricingState = new Map()

export function getProductPricingCache(productId) {
  if (!productId) return null
  const key = String(productId)
  const mem = productPricingState.get(key)
  let stored = null
  if (typeof window !== 'undefined') {
    try {
      const raw = window.localStorage?.getItem(`nexus_product_pricing_${key}`)
      if (raw) stored = JSON.parse(raw)
    } catch {
      // ignore
    }
  }
  if (!mem && !stored) return null
  return { ...(stored || {}), ...(mem || {}) }
}

export function saveProductPricingCache(productId, pricingData) {
  if (!productId || !pricingData || typeof pricingData !== 'object') return
  const key = String(productId)
  const existing = getProductPricingCache(key) || {}
  const cleaned = {}
  for (const [k, v] of Object.entries(pricingData)) {
    if (v !== undefined) {
      cleaned[k] = v
    }
  }
  const merged = {
    ...existing,
    ...cleaned,
    updatedAt: Date.now(),
  }
  productPricingState.set(key, merged)
  if (typeof window !== 'undefined') {
    try {
      window.localStorage?.setItem(`nexus_product_pricing_${key}`, JSON.stringify(merged))
    } catch {
      // ignore
    }
  }
}

export const KNOWN_ATTRIBUTE_MAP = {
  'a3333333-4444-5555-6666-777777777777': { code: 'color', name: 'Color' },
  'b3333333-4444-5555-6666-777777777777': { code: 'color', name: 'Color' },
  'a4444444-4444-5555-6666-777777777777': { code: 'size', name: 'Size' },
  'b4444444-4444-5555-6666-777777777777': { code: 'size', name: 'Size' },
  'a5555555-4444-5555-6666-777777777777': { code: 'capacity', name: 'Capacity / Storage' },
  'b5555555-4444-5555-6666-777777777777': { code: 'capacity', name: 'Capacity / Storage' },
  'a6666666-4444-5555-6666-777777777777': { code: 'ram', name: 'RAM' },
  'b6666666-4444-5555-6666-777777777777': { code: 'ram', name: 'RAM' },
  'a7777777-4444-5555-6666-777777777777': { code: 'material', name: 'Material' },
  'b7777777-4444-5555-6666-777777777777': { code: 'material', name: 'Material' },
  'a8888888-4444-5555-6666-777777777777': { code: 'edition', name: 'Edition' },
  'b8888888-4444-5555-6666-777777777777': { code: 'edition', name: 'Edition' },
  'a9999999-4444-5555-6666-777777777777': { code: 'custom', name: 'Custom Attribute' },
  'b9999999-4444-5555-6666-777777777777': { code: 'custom', name: 'Custom Attribute' },
}

export function getVariantImagesCache(productId) {
  if (!productId || typeof window === 'undefined') return {}
  try {
    const raw = window.localStorage?.getItem(`nexus_variant_images_${productId}`)
    return raw ? JSON.parse(raw) : {}
  } catch {
    return {}
  }
}

export function saveVariantImagesCache(productId, variants) {
  if (!productId || !Array.isArray(variants) || typeof window === 'undefined') return
  try {
    const existing = getVariantImagesCache(productId)
    const updated = { ...existing }
    for (const v of variants) {
      if (!v) continue
      const imgs = (
        Array.isArray(v.images) && v.images.length > 0
          ? v.images
          : v.image_url
            ? [v.image_url]
            : []
      )
        .filter((u) => typeof u === 'string' && !u.startsWith('blob:'))
        .map((u) => u.split('#')[0])
      if (imgs.length > 0) {
        if (v.id) updated[String(v.id)] = imgs
        if (v.sku) updated[String(v.sku).trim().toUpperCase()] = imgs
      }
    }
    window.localStorage?.setItem(`nexus_variant_images_${productId}`, JSON.stringify(updated))
  } catch {
    // ignore
  }
}

export function getVariantAttributesCache(productId) {
  if (!productId || typeof window === 'undefined') return {}
  try {
    const raw = window.localStorage?.getItem(`nexus_variant_attrs_${productId}`)
    return raw ? JSON.parse(raw) : {}
  } catch {
    return {}
  }
}

export function saveVariantAttributesCache(productId, variants) {
  if (!productId || !Array.isArray(variants) || typeof window === 'undefined') return
  try {
    const existing = getVariantAttributesCache(productId)
    const updated = { ...existing }
    for (const v of variants) {
      if (!v || !Array.isArray(v.attributes)) continue
      const cleanedAttrs = v.attributes
        .filter(
          (a) =>
            a &&
            a.value !== undefined &&
            a.value !== null &&
            String(a.value).trim() !== '' &&
            String(a.value).trim().toLowerCase() !== 'none'
        )
        .map((a) => {
          const attrId = a.attributeId || a.attribute_id
          const known = attrId ? KNOWN_ATTRIBUTE_MAP[attrId] : null
          return {
            attribute_id: attrId,
            attributeId: attrId,
            code: a.code || known?.code || '',
            name: a.name || known?.name || '',
            value: String(a.value).trim(),
          }
        })
      if (v.id) updated[String(v.id)] = cleanedAttrs
      if (v.sku) updated[String(v.sku).trim().toUpperCase()] = cleanedAttrs
    }
    window.localStorage?.setItem(`nexus_variant_attrs_${productId}`, JSON.stringify(updated))
  } catch {
    // ignore
  }
}

export function extractVariantImagesFromProductImages(productImages = []) {
  const variantMap = {}
  const stockMap = {}
  const variantAttrsMap = {}
  const mainImages = []
  let pricingMeta = null
  for (const img of productImages || []) {
    const urlStr = typeof img === 'string' ? img : (img?.imageUrl || img?.image_url || img?.url || '')
    if (!urlStr) continue
    const hashIdx = urlStr.indexOf('#variant=')
    if (hashIdx >= 0) {
      const cleanUrl = urlStr.slice(0, hashIdx)
      const frag = urlStr.slice(hashIdx + '#variant='.length)
      const [rawSkuPart, ...restParts] = frag.split('&')
      const skuKey = decodeURIComponent(rawSkuPart || '').trim().toUpperCase()
      for (const p of restParts) {
        if (p.startsWith('stock=')) {
          const stNum = parseInt(p.slice('stock='.length), 10)
          if (!isNaN(stNum) && skuKey) stockMap[skuKey] = Math.max(0, stNum)
        } else if (p.startsWith('attrs=') && skuKey) {
          try {
            const parsedAttrs = JSON.parse(decodeURIComponent(p.slice('attrs='.length)))
            if (Array.isArray(parsedAttrs) && parsedAttrs.length > 0) {
              variantAttrsMap[skuKey] = parsedAttrs
            }
          } catch {
            // ignore
          }
        }
      }
      if (skuKey && cleanUrl) {
        if (!variantMap[skuKey]) variantMap[skuKey] = []
        if (!variantMap[skuKey].includes(cleanUrl)) {
          variantMap[skuKey].push(cleanUrl)
        }
      }
    } else {
      const metaIdx = urlStr.indexOf('#meta=')
      if (metaIdx >= 0) {
        const cleanUrl = urlStr.slice(0, metaIdx)
        const metaRaw = urlStr.slice(metaIdx + '#meta='.length)
        const cpMatch = metaRaw.match(/cp:([0-9.]+)/)
        const costMatch = metaRaw.match(/cost:([0-9.]+)/)
        const wMatch = metaRaw.match(/(?:^|,)w:([0-9.]+)/)
        const lMatch = metaRaw.match(/(?:^|,)l:([0-9.]+)/)
        const wiMatch = metaRaw.match(/(?:^|,)wi:([0-9.]+)/)
        const hMatch = metaRaw.match(/(?:^|,)h:([0-9.]+)/)
        const stocksMatch = metaRaw.match(/stocks:([^,]+)/)
        const pattrsMatch = metaRaw.match(/pattrs:([^,]+)/)
        const vattrsMatch = metaRaw.match(/vattrs:([^,]+)/)
        if (stocksMatch && stocksMatch[1]) {
          for (const pair of stocksMatch[1].split(';')) {
            const [sKey, sVal] = pair.split('=')
            if (sKey && sVal !== undefined) {
              const stNum = parseInt(sVal, 10)
              if (!isNaN(stNum)) stockMap[decodeURIComponent(sKey).trim().toUpperCase()] = Math.max(0, stNum)
            }
          }
        }
        let parsedProductAttrs = null
        if (pattrsMatch && pattrsMatch[1]) {
          try {
            const arr = JSON.parse(decodeURIComponent(pattrsMatch[1]))
            if (Array.isArray(arr)) parsedProductAttrs = arr
          } catch {
            // ignore
          }
        }
        if (vattrsMatch && vattrsMatch[1]) {
          try {
            const vMap = JSON.parse(decodeURIComponent(vattrsMatch[1]))
            if (vMap && typeof vMap === 'object') {
              for (const [k, v] of Object.entries(vMap)) {
                if (Array.isArray(v) && v.length > 0) {
                  variantAttrsMap[k.trim().toUpperCase()] = v
                }
              }
            }
          } catch {
            // ignore
          }
        }
        pricingMeta = {
          compare_at_price: cpMatch ? Number(cpMatch[1]) : null,
          compareAtPrice: cpMatch ? Number(cpMatch[1]) : null,
          cost_per_item: costMatch ? Number(costMatch[1]) : null,
          costPerItem: costMatch ? Number(costMatch[1]) : null,
          weight_grams: wMatch ? Number(wMatch[1]) : null,
          weightGrams: wMatch ? Number(wMatch[1]) : null,
          length_cm: lMatch ? Number(lMatch[1]) : null,
          lengthCm: lMatch ? Number(lMatch[1]) : null,
          width_cm: wiMatch ? Number(wiMatch[1]) : null,
          widthCm: wiMatch ? Number(wiMatch[1]) : null,
          height_cm: hMatch ? Number(hMatch[1]) : null,
          heightCm: hMatch ? Number(hMatch[1]) : null,
          ...(parsedProductAttrs ? { attributes: parsedProductAttrs } : {}),
        }
        if (typeof img === 'string') {
          mainImages.push(cleanUrl)
        } else {
          mainImages.push({
            ...img,
            imageUrl: cleanUrl,
            image_url: cleanUrl,
            url: cleanUrl,
          })
        }
      } else {
        mainImages.push(img)
      }
    }
  }
  return { mainImages, variantMap, pricingMeta, stockMap, variantAttrsMap }
}

export function buildProductImagesWithVariants(rawImages = [], rawVariants = [], pricingMeta = null) {
  const {
    mainImages,
    pricingMeta: existingMeta,
    stockMap: existingStockMap,
    variantAttrsMap: existingVariantAttrsMap,
  } = extractVariantImagesFromProductImages(rawImages)
  const baseImages = mainImages
    .filter((img) => img && (typeof img === 'string' || img.image_url || img.imageUrl || img.url))
    .map((img) => {
      const urlStr = typeof img === 'string' ? img : (img.imageUrl || img.image_url || img.url || '')
      return {
        imageUrl: urlStr.split('#')[0],
        isPrimary: Boolean(img.is_primary ?? img.isPrimary),
      }
    })
    .filter((img) => Boolean(img.imageUrl))

  if (baseImages.length > 0) {
    const primaryIdx = baseImages.findIndex((i) => i.isPrimary)
    const targetPrimaryIdx = primaryIdx >= 0 ? primaryIdx : 0
    baseImages.forEach((item, idx) => {
      item.isPrimary = idx === targetPrimaryIdx
    })
  }

  const mergedStocks = { ...(existingStockMap || {}) }
  const mergedVariantAttrs = { ...(existingVariantAttrsMap || {}) }
  for (const v of rawVariants || []) {
    if (!v || !v.sku) continue
    const skuKey = String(v.sku).trim().toUpperCase()
    const rawSt = v.initialStock ?? v.stock ?? v.quantity
    if (skuKey && rawSt !== undefined && rawSt !== null && rawSt !== '') {
      mergedStocks[skuKey] = Math.max(0, parseInt(rawSt, 10) || 0)
    }
    if (skuKey && Array.isArray(v.attributes)) {
      const cleaned = v.attributes
        .filter(
          (a) =>
            a &&
            a.value !== undefined &&
            a.value !== null &&
            String(a.value).trim() !== '' &&
            String(a.value).trim().toLowerCase() !== 'none'
        )
        .map((a) => {
          const attrId = a.attributeId || a.attribute_id
          const known = attrId ? KNOWN_ATTRIBUTE_MAP[attrId] : null
          return {
            attribute_id: attrId,
            attributeId: attrId,
            code: a.code || known?.code || '',
            name: a.name || known?.name || '',
            value: String(a.value).trim(),
          }
        })
      if (cleaned.length > 0) {
        mergedVariantAttrs[skuKey] = cleaned
      } else {
        delete mergedVariantAttrs[skuKey]
      }
    }
  }

  const cpVal = pricingMeta?.compareAtPrice ?? pricingMeta?.compare_at_price ?? existingMeta?.compareAtPrice
  const costVal = pricingMeta?.costPerItem ?? pricingMeta?.cost_per_item ?? existingMeta?.costPerItem
  const wVal = pricingMeta?.weightGrams ?? pricingMeta?.weight_grams ?? existingMeta?.weightGrams
  const lVal = pricingMeta?.lengthCm ?? pricingMeta?.length_cm ?? existingMeta?.lengthCm
  const wiVal = pricingMeta?.widthCm ?? pricingMeta?.width_cm ?? existingMeta?.widthCm
  const hVal = pricingMeta?.heightCm ?? pricingMeta?.height_cm ?? existingMeta?.heightCm
  const rawProdAttrs = pricingMeta?.attributes ?? existingMeta?.attributes
  const cleanedProdAttrs = Array.isArray(rawProdAttrs)
    ? rawProdAttrs
      .filter((a) => a && (a.attribute_id || a.attributeId) && a.value && String(a.value).trim() !== '')
      .map((a) => ({
        attribute_id: a.attribute_id || a.attributeId,
        value: String(a.value).trim(),
      }))
    : []
  const stockEntries = Object.entries(mergedStocks)
  const vattrsEntries = Object.entries(mergedVariantAttrs)
  if (
    baseImages.length > 0 &&
    (Number(cpVal) > 0 ||
      Number(costVal) > 0 ||
      Number(wVal) > 0 ||
      Number(lVal) > 0 ||
      Number(wiVal) > 0 ||
      Number(hVal) > 0 ||
      stockEntries.length > 0 ||
      cleanedProdAttrs.length > 0 ||
      vattrsEntries.length > 0)
  ) {
    const parts = []
    if (Number(cpVal) > 0) parts.push(`cp:${Number(cpVal)}`)
    if (Number(costVal) > 0) parts.push(`cost:${Number(costVal)}`)
    if (Number(wVal) > 0) parts.push(`w:${Number(wVal)}`)
    if (Number(lVal) > 0) parts.push(`l:${Number(lVal)}`)
    if (Number(wiVal) > 0) parts.push(`wi:${Number(wiVal)}`)
    if (Number(hVal) > 0) parts.push(`h:${Number(hVal)}`)
    if (stockEntries.length > 0) {
      parts.push(
        `stocks:${stockEntries.map(([k, val]) => `${encodeURIComponent(k)}=${val}`).join(';')}`
      )
    }
    if (cleanedProdAttrs.length > 0) {
      parts.push(`pattrs:${encodeURIComponent(JSON.stringify(cleanedProdAttrs))}`)
    }
    if (vattrsEntries.length > 0) {
      parts.push(`vattrs:${encodeURIComponent(JSON.stringify(mergedVariantAttrs))}`)
    }
    if (parts.length > 0) {
      baseImages[0].imageUrl = `${baseImages[0].imageUrl}#meta=${parts.join(',')}`
    }
  }

  const variantTaggedImages = []
  for (const v of rawVariants || []) {
    if (!v || !v.sku) continue
    const skuKey = String(v.sku).trim().toUpperCase()
    if (!skuKey) continue
    const rawSt = v.initialStock ?? v.stock ?? v.quantity
    const stSuffix =
      rawSt !== undefined && rawSt !== null && rawSt !== ''
        ? `&stock=${Math.max(0, parseInt(rawSt, 10) || 0)}`
        : ''
    const vImgs =
      Array.isArray(v.images) && v.images.length > 0
        ? v.images
        : v.image_url
          ? [v.image_url]
          : []
    for (const vUrl of vImgs) {
      if (typeof vUrl === 'string' && /^https?:\/\//i.test(vUrl)) {
        const cleanUrl = vUrl.split('#')[0]
        variantTaggedImages.push({
          imageUrl: `${cleanUrl}#variant=${encodeURIComponent(skuKey)}${stSuffix}`,
          isPrimary: false,
        })
      }
    }
  }

  const combined = [...baseImages, ...variantTaggedImages].slice(0, 8)
  const hasAnyPrimary = combined.some((item) => Boolean(item.isPrimary))
  return combined.map((item, idx) => ({
    imageUrl: item.imageUrl,
    isPrimary: hasAnyPrimary ? Boolean(item.isPrimary) : idx === 0,
    sortOrder: idx,
  }))
}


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
 * Resolves a valid category UUID existing in the database for the current seller.
 * Returns null if no real category UUID can be resolved (never falls back to hardcoded mock UUIDs).
 */
export function resolveCategoryId(rawCategoryId, sellerId) {
  const activeSellerId = sellerId || getActiveSellerId()

  if (rawCategoryId && isUuid(rawCategoryId) && !FAKE_MOCK_CATEGORY_IDS.has(rawCategoryId)) {
    return rawCategoryId
  }

  if (activeSellerId) {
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

  return null
}

/**
 * Resolves current seller ID from authenticated user session or JWT token.
 * Aligns with backend ProductController.resolveTargetSeller() which verifies:
 * actorId.equals(requestedSellerId) for SELLER role.
 */
export function getActiveSellerId(overrideSellerId) {
  // 1. Explicit override UUID if passed
  if (isUuid(overrideSellerId)) {
    return overrideSellerId
  }

  // 2. Decode sub claim directly from active access token (sessionStorage, cookie, or client)
  try {
    const token = typeof getAccessToken === 'function' ? getAccessToken() : null
    if (token && typeof token === 'string') {
      const parts = token.split('.')
      if (parts.length >= 2) {
        let base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/')
        const pad = base64.length % 4
        if (pad) base64 += '='.repeat(4 - pad)
        const atobFn = typeof window !== 'undefined' && window.atob
          ? window.atob
          : (b) => (typeof globalThis !== 'undefined' && globalThis.Buffer ? globalThis.Buffer.from(b, 'base64').toString('binary') : '')
        const payload = JSON.parse(
          decodeURIComponent(
            atobFn(base64)
              .split('')
              .map((c) => '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2))
              .join('')
          )
        )
        if (payload?.sub && isUuid(payload.sub)) {
          return payload.sub
        }
        if (payload?.userId && isUuid(payload.userId)) {
          return payload.userId
        }
        if (payload?.id && isUuid(payload.id)) {
          return payload.id
        }
      }
    }
  } catch {
    // continue
  }

  // 3. Try getAuthUser() from auth utility
  try {
    const authUser = typeof getAuthUser === 'function' ? getAuthUser() : null
    if (authUser?.id && isUuid(authUser.id)) {
      return authUser.id
    }
  } catch {
    // continue
  }

  // 4. Try nexus_user in sessionStorage or localStorage
  if (typeof window !== 'undefined') {
    try {
      const savedUser = JSON.parse(
        window.sessionStorage?.getItem('nexus_user') ||
        window.localStorage?.getItem('nexus_user') ||
        '{}'
      )
      if (savedUser?.id && isUuid(savedUser.id)) {
        return savedUser.id
      }
    } catch {
      // continue
    }
  }

  // 5. No authenticated seller found
  return null
}

let sellerProductsState = []
const liveVariantStockMap = new Map()

/**
 * Returns seller products held in in-memory state (no localStorage).
 */
export function getStoredSellerProducts() {
  return sellerProductsState
}

/**
 * Fetch seller products directly from Backend (GET /api/v1/seller/products or GET /api/v1/products?sellerId=...).
 * Stores results in in-memory state (no localStorage).
 */
export async function getSellerProducts(params = {}) {
  const activeSellerId = getActiveSellerId(params.sellerId)

  const queryParams = new URLSearchParams()
  queryParams.append('page', params.page || 1)
  queryParams.append('limit', params.limit || 50)
  if (params.sort) queryParams.append('sort', params.sort)
  if (params.status && params.status !== 'ALL') queryParams.append('status', params.status)

  let res

  // Try endpoint 1: /seller/products (Task BE-1)
  try {
    res = await request(`/seller/products?${queryParams.toString()}`, {
      method: 'GET',
    })
  } catch {
    // Fallback to /products?sellerId=...
    try {
      const fallbackParams = new URLSearchParams(queryParams)
      if (activeSellerId) fallbackParams.append('sellerId', activeSellerId)
      res = await request(`/products?${fallbackParams.toString()}`, {
        method: 'GET',
      })
    } catch {
      // Final fallback to public /products if JWT expired
      try {
        const publicParams = new URLSearchParams()
        publicParams.append('page', params.page || 1)
        publicParams.append('limit', params.limit || 50)
        res = await request(`/products?${publicParams.toString()}`, {
          method: 'GET',
        })
      } catch (finalErr) {
        console.warn('Backend product list API error:', finalErr?.message || finalErr)
        return sellerProductsState
      }
    }
  }

  const items = res?.data?.items || res?.items || res?.data || []
  if (!Array.isArray(items)) {
    return sellerProductsState
  }

  const rawPagination = res?.data?.pagination || res?.pagination || null
  const currentPageNum = Number(rawPagination?.page ?? params.page ?? 1)
  const currentLimitNum = Number(rawPagination?.limit ?? params.limit ?? 50)
  let allRawItems = items
  const totalPages = Number(
    rawPagination?.totalPages ?? rawPagination?.total_pages ?? 1
  )
  const totalCount = Number(
    rawPagination?.total ??
    rawPagination?.totalElements ??
    rawPagination?.total_elements ??
    items.length
  )
  if (params.page === undefined && totalPages > 1) {
    const pageLimit = params.limit || 50
    const restPromises = []
    for (let p = 2; p <= totalPages; p += 1) {
      const nextParams = new URLSearchParams(queryParams)
      nextParams.set('page', String(p))
      nextParams.set('limit', String(pageLimit))
      restPromises.push(
        request(`/seller/products?${nextParams.toString()}`, { method: 'GET' })
          .then((r) => r?.data?.items || r?.items || r?.data || [])
          .catch(() => [])
      )
    }
    const restPages = await Promise.all(restPromises)
    allRawItems = [
      ...items,
      ...restPages.flatMap((pageItems) => (Array.isArray(pageItems) ? pageItems : [])),
    ]
  }

  const mapped = allRawItems.map((p) => {
    const displayPriceNum = Number(p.display_price ?? p.displayPrice ?? p.price ?? 0)
    const cached = typeof window !== 'undefined' ? getProductPricingCache(p.id) : null
    const { pricingMeta: imgPricingMeta } = extractVariantImagesFromProductImages(p.images || [])
    const comparePrice =
      cached?.compare_at_price ??
      cached?.compareAtPrice ??
      imgPricingMeta?.compare_at_price ??
      p.original_price ??
      p.compareAtPrice ??
      p.compare_at_price ??
      null
    const costPrice =
      cached?.cost_per_item ??
      cached?.costPerItem ??
      imgPricingMeta?.cost_per_item ??
      p.cost_per_item ??
      p.costPerItem ??
      null
    const weightGrams =
      cached?.weight_grams ??
      cached?.weightGrams ??
      imgPricingMeta?.weight_grams ??
      p.weight_grams ??
      p.weightGrams ??
      500
    const lengthCm =
      cached?.length_cm ??
      cached?.lengthCm ??
      imgPricingMeta?.length_cm ??
      p.length_cm ??
      p.lengthCm ??
      20
    const widthCm =
      cached?.width_cm ??
      cached?.widthCm ??
      imgPricingMeta?.width_cm ??
      p.width_cm ??
      p.widthCm ??
      15
    const heightCm =
      cached?.height_cm ??
      cached?.heightCm ??
      imgPricingMeta?.height_cm ??
      p.height_cm ??
      p.heightCm ??
      10
    const isPlaceholderCat = (name) =>
      !name ||
      typeof name !== 'string' ||
      name === 'Store Category' ||
      name === 'Bespoke Keyboards & Peripherals' ||
      name === 'General Category'

    let matchedStoreCat = null
    let storeCats = []
    if (typeof window !== 'undefined') {
      try {
        storeCats = getStoredSellerCategories() || []
      } catch {
        storeCats = []
      }
    }

    const candidateIds = [
      cached?.categoryId,
      cached?.category_id,
      p.categoryId,
      p.category_id,
      p.category?.id,
    ].filter(Boolean)

    for (const cid of candidateIds) {
      matchedStoreCat = storeCats.find((c) => String(c.id || c.storeCategoryId) === String(cid))
      if (matchedStoreCat) break
    }

    const validCachedCatName = [cached?.category, cached?.categoryName, cached?.category_name].find(
      (n) => !isPlaceholderCat(n)
    )

    const restoredValidCachedCatName = validCachedCatName ? restoreSellerOriginalName(validCachedCatName) : null

    if (!matchedStoreCat && restoredValidCachedCatName && storeCats.length > 0) {
      matchedStoreCat = storeCats.find(
        (c) => restoreSellerOriginalName(c.name)?.trim().toLowerCase() === restoredValidCachedCatName.trim().toLowerCase()
      )
    }

    const prodName = restoreSellerOriginalName(p.name)

    // Match by product name keywords against seller's store categories when backend returned global root
    if (!matchedStoreCat && prodName && storeCats.length > 0) {
      const prodNameLower = `${(p.name || '').toLowerCase()} ${prodName.toLowerCase()}`
      let bestCat = null
      let bestScore = 0
      for (const sc of storeCats) {
        if (!sc.name) continue
        const scNameLower = restoreSellerOriginalName(sc.name).toLowerCase()
        if (prodNameLower.includes(scNameLower) || scNameLower.includes(prodName.toLowerCase())) {
          bestCat = sc
          break
        }
        const words = scNameLower.split(/\s+/).filter((w) => w.length >= 2)
        let score = 0
        for (const w of words) {
          const stem = w.endsWith('s') && w.length > 3 ? w.slice(0, -1) : w
          if (prodNameLower.includes(w) || prodNameLower.includes(stem)) score += 1
        }
        if (score >= 2 && score > bestScore) {
          bestScore = score
          bestCat = sc
        }
      }
      if (bestCat) {
        matchedStoreCat = bestCat
      }
    }

    // If still not matched and p.category.id is a global category ID mapped by a single store category
    if (!matchedStoreCat && p.category?.id && storeCats.length > 0) {
      const byGlobal = storeCats.filter((c) => String(c.globalCategoryId) === String(p.category.id))
      if (byGlobal.length === 1) {
        matchedStoreCat = byGlobal[0]
      }
    }

    const catId =
      matchedStoreCat?.id ||
      matchedStoreCat?.storeCategoryId ||
      cached?.categoryId ||
      cached?.category_id ||
      p.categoryId ||
      p.category_id ||
      p.category?.id ||
      null

    const rawCatName =
      matchedStoreCat?.name ||
      restoredValidCachedCatName ||
      (!isPlaceholderCat(p.category?.name) ? p.category.name : null) ||
      (!isPlaceholderCat(p.categoryName) ? p.categoryName : null) ||
      (typeof p.category === 'string' && !isPlaceholderCat(p.category) ? p.category : null) ||
      p.category?.name ||
      p.categoryName ||
      'Uncategorized'

    const catName = restoreSellerOriginalName(rawCatName)

    if (
      matchedStoreCat &&
      typeof window !== 'undefined' &&
      (!cached?.category || isPlaceholderCat(cached.category) || !cached?.categoryId || cached.category !== catName)
    ) {
      saveProductPricingCache(p.id, {
        categoryId: matchedStoreCat.id || matchedStoreCat.storeCategoryId,
        category_id: matchedStoreCat.id || matchedStoreCat.storeCategoryId,
        category: catName,
        categoryName: catName,
      })
    }

    return {
      id: p.id,
      name: prodName,
      description: p.description || '',
      sku: p.sku || `NX-${p.id.slice(0, 8).toUpperCase()}`,
      category: catName,
      categoryId: catId,
      category_id: catId,
      condition: p.condition || 'NEW',
      displayPrice: displayPriceNum,
      display_price: displayPriceNum,
      price: displayPriceNum,
      compareAtPrice: comparePrice,
      compare_at_price: comparePrice,
      original_price: comparePrice,
      costPerItem: costPrice,
      cost_per_item: costPrice,
      weightGrams,
      weight_grams: weightGrams,
      lengthCm,
      length_cm: lengthCm,
      widthCm,
      width_cm: widthCm,
      heightCm,
      height_cm: heightCm,
      // Không bịa tồn kho mặc định (10): tồn kho thật được ghi đè bởi fulfillment-service ở bước bên dưới.
      stock: p.stock ?? 0,
      quantityAvailable:
        p.quantityAvailable ??
        p.availableStock ??
        p.available_stock ??
        p.stock ??
        p.totalStock ??
        p.total_stock ??
        cached?.quantityAvailable ??
        null,
      lowStockThreshold: p.lowStockThreshold ?? 5,
      status: p.status || 'DRAFT',
      isAuctionEnabled: Boolean(p.is_auction_enabled ?? p.isAuctionEnabled),
      is_auction_enabled: Boolean(p.is_auction_enabled ?? p.isAuctionEnabled),
      currentBid: p.current_bid ?? p.currentBid ?? null,
      bidCount: p.bid_count ?? p.bidCount ?? 0,
      thumbnail:
        p.thumbnail ||
        p.primary_image_url ||
        p.primaryImageUrl ||
        (Array.isArray(p.images) && p.images.length > 0
          ? p.images.find((i) => i.isPrimary || i.is_primary)?.imageUrl ||
          p.images.find((i) => i.isPrimary || i.is_primary)?.image_url ||
          p.images.find((i) => i.isPrimary || i.is_primary)?.url ||
          p.images[0]?.imageUrl ||
          p.images[0]?.image_url ||
          p.images[0]?.url
          : null) ||
        'https://placehold.co/400x400?text=Nexus+Product',
      images: p.images || [],
      salesCount: p.sales_count ?? p.salesCount ?? 0,
      createdAt: p.created_at ?? p.createdAt ?? new Date().toISOString(),
      rating: p.rating ?? 5.0,
      variantCount:
        p.variant_count ??
        p.variantCount ??
        (Array.isArray(p.variants) && p.variants.length > 0 ? p.variants.length : 1),
      variants: Array.isArray(p.variants) ? p.variants : [],
      attributes: Array.isArray(cached?.attributes)
        ? cached.attributes
        : Array.isArray(p.attributes)
          ? p.attributes
          : [],
    }
  })

  const attachPaginationMeta = (arr) => {
    const resolvedTotal = Math.max(totalCount, arr.length)
    Object.defineProperty(arr, 'pagination', {
      value: {
        page: currentPageNum,
        limit: currentLimitNum,
        total: resolvedTotal,
        totalPages,
        hasNext: params.page !== undefined && currentPageNum < totalPages,
      },
      enumerable: false,
      configurable: true,
    })
    return arr
  }

  if (params.lightweight || params.skipVariantEnrichment) {
    return attachPaginationMeta(mapped)
  }

  // Fetch live inventory from fulfillment-service as Single Source of Truth.
  // `quantityAvailable` = on-hand − reserved (hàng đang giữ cho đơn/đấu giá) − unavailable,
  // chính là số lượng buyer có thể mua. Phải duyệt hết các trang (backend mặc định chỉ 10 dòng/trang).
  const liveStockMap = new Map()
  const liveVariantsByProductId = new Map()
  if (!params.skipInventorySync) {
    try {
      const invItems = await fetchAllSellerInventoryPages((pageParams) => getSellerInventory(pageParams))
      liveVariantStockMap.clear()
      for (const inv of invItems) {
        const qty = inv.quantityAvailable ?? inv.stock
        if (qty !== undefined && qty !== null && !isNaN(Number(qty))) {
          const numQty = Math.max(0, Number(qty))
          if (inv.skuId) {
            liveStockMap.set(String(inv.skuId), numQty)
            liveVariantStockMap.set(String(inv.skuId), numQty)
          }
          if (inv.sku) {
            const skuUpper = String(inv.sku).trim().toUpperCase()
            liveStockMap.set(skuUpper, numQty)
            liveVariantStockMap.set(skuUpper, numQty)
          }
        }
        if (inv.productId) {
          const prodKey = String(inv.productId)
          if (!liveVariantsByProductId.has(prodKey)) {
            liveVariantsByProductId.set(prodKey, [])
          }
          const availQty =
            inv.quantityAvailable !== undefined && inv.quantityAvailable !== null && !isNaN(Number(inv.quantityAvailable))
              ? Math.max(0, Number(inv.quantityAvailable))
              : Math.max(0, Number(inv.stock ?? 0))
          liveVariantsByProductId.get(prodKey).push({
            id: inv.skuId || inv.id,
            productId: inv.productId,
            sku: inv.sku || '',
            variantName: inv.variantName || '',
            variant_name: inv.variantName || '',
            price: inv.displayPrice,
            stock: availQty,
            quantityAvailable: availQty,
            quantityOnHand: Number(inv.quantityOnHand ?? inv.stock ?? availQty),
            quantityReserved: Number(inv.quantityReserved ?? 0),
            initialStock: availQty,
            status: 'ACTIVE',
            images: [],
            attributes: [],
          })
        }
      }
    } catch {
      // Fallback to catalog stock if fulfillment-service is unavailable
    }
  }

  const applyLiveStockToVariants = (vars) =>
    vars.map((v) => {
      const liveQty =
        (v.id ? liveStockMap.get(String(v.id)) : undefined) ??
        (v.sku ? liveStockMap.get(String(v.sku).trim().toUpperCase()) : undefined)
      if (liveQty !== undefined) {
        return {
          ...v,
          stock: liveQty,
          quantityAvailable: liveQty,
          initialStock: liveQty,
        }
      }
      return v
    })

  const CONCURRENCY = 4
  const enriched = []
  for (let i = 0; i < mapped.length; i += CONCURRENCY) {
    const chunk = mapped.slice(i, i + CONCURRENCY)
    const chunkResults = await Promise.all(
      chunk.map(async (item) => {
        let currentVars = Array.isArray(item.variants) ? item.variants : []
        if (currentVars.length === 0 && item.id) {
          const invVars = liveVariantsByProductId.get(String(item.id))
          if (Array.isArray(invVars) && invVars.length > 0) {
            currentVars = invVars
          }
        }
        if (isUuid(item.id) && currentVars.length === 0) {
          try {
            currentVars = await getProductVariants(item.id, { productImages: item.images })
          } catch {
            currentVars = []
          }
        }

        if (Array.isArray(currentVars) && currentVars.length > 0) {
          const syncedVars = applyLiveStockToVariants(currentVars)
          const totalVarStock = syncedVars.reduce((acc, v) => {
            const s = v.quantityAvailable ?? v.stock ?? v.initialStock
            return acc + (s !== undefined && s !== null && s !== '' && !isNaN(Number(s)) ? Number(s) : 0)
          }, 0)
          return {
            ...item,
            variants: syncedVars,
            variantCount: syncedVars.length,
            sku: syncedVars[0]?.sku || item.sku,
            stock: totalVarStock,
          }
        }

        const liveSingle =
          (item.id && liveStockMap.get(String(item.id))) ??
          (item.sku && liveStockMap.get(String(item.sku).trim().toUpperCase()))
        if (liveSingle !== undefined) {
          return { ...item, stock: liveSingle }
        }
        return item
      })
    )
    enriched.push(...chunkResults)
  }

  if (params.page === undefined) {
    sellerProductsState = enriched
  }
  return attachPaginationMeta(enriched)
}

/**
 * Format and normalize product variant payload according to Catalog Service API Specification.
 */
export function formatVariantPayload(v) {
  if (!v || typeof v !== 'object') return null;

  const rawAttrs = Array.isArray(v.attributes) ? v.attributes : [];
  const seenAttrIds = new Set();
  const attributes = rawAttrs
    .filter(
      (a) =>
        a &&
        a.value !== undefined &&
        a.value !== null &&
        String(a.value).trim() !== '' &&
        String(a.value).trim().toLowerCase() !== 'none'
    )
    .map((a) => {
      const item = {};
      const attrId = a.attributeId || a.attribute_id;
      if (a.code) item.code = a.code;
      if (a.name) item.name = a.name;
      if (attrId) item.attributeId = attrId;
      item.value = String(a.value).trim();
      return item;
    })
    .filter((a) => {
      if (a.attributeId) {
        if (seenAttrIds.has(a.attributeId)) return false;
        seenAttrIds.add(a.attributeId);
      }
      return true;
    });

  const priceVal = v.price !== undefined && v.price !== '' ? parseFloat(v.price) : 0;
  const stockVal =
    v.initialStock !== undefined && v.initialStock !== ''
      ? Number(v.initialStock)
      : v.quantity !== undefined && v.quantity !== ''
        ? Number(v.quantity)
        : v.stock !== undefined && v.stock !== ''
          ? Number(v.stock)
          : 0;

  const payload = {
    sku: (v.sku || '').trim(),
    variantName: (v.variantName || v.variant_name || '').trim(),
    price: isNaN(priceVal) ? 0 : priceVal,
    status: v.status || 'ACTIVE',
    initialStock: isNaN(stockVal) ? 0 : stockVal,
    attributes,
  };

  if (v.images && Array.isArray(v.images) && v.images.length > 0) {
    payload.images = v.images;
  } else if (v.image_url) {
    payload.images = [v.image_url];
  }

  return payload;
}

/**
 * Check if the backend error is due to catalog-service being offline/unreachable
 */
export function isBackendOffline(err) {
  if (!err) return true
  if (err.status === 0 || err.code === 'NETWORK_ERROR') return true
  if (err.status === 502 || err.status === 503 || err.status === 504) return true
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

/**
 * Create a new product directly in database via Backend API.
 * Calls Backend: POST /api/v1/products (creates as DRAFT)
 * If status is ACTIVE, transitions to ACTIVE via PATCH /api/v1/products/{id}.
 */
export async function createSellerProduct(product) {
  const activeSellerId = getActiveSellerId(product.sellerId)
  const categoryId = resolveCategoryId(product.categoryId || product.category_id, activeSellerId)

  const rawVariants = Array.isArray(product.variants) ? product.variants : [];
  const formattedVariants = rawVariants
    .map(formatVariantPayload)
    .filter((v) => v && (v.sku || v.variantName || v.price > 0));

  let price = parseFloat(product.displayPrice ?? product.display_price);
  // Auto-assign displayPrice to min(variants[].price) if not provided or 0
  if ((isNaN(price) || price <= 0) && formattedVariants.length > 0) {
    const validPrices = formattedVariants.map((v) => v.price).filter((p) => p > 0);
    if (validPrices.length > 0) {
      price = Math.min(...validPrices);
    }
  }
  if (isNaN(price)) {
    price = 0;
  }

  const payload = {
    name: (product.name || '').trim(),
    description: product.description || '',
    condition: normalizeCondition(product.condition),
    displayPrice: price,
    currency: product.currency || 'VND',
    categoryId,
    sellerId: activeSellerId,
    isAuctionEnabled: Boolean(product.isAuctionEnabled ?? product.is_auction_enabled),
    variants: (product.variants || []).map((v) => ({
      sku: (v.sku || '').trim(),
      variantName: v.variant_name || v.variantName || '',
      price: parseFloat(v.price) || 0,
      status: v.status || 'ACTIVE',
      initialStock: parseInt(v.stock || v.initialStock || 0, 10),
      attributes: v.attributes || [],
      images: v.images || (v.image_url ? [v.image_url] : []),
    })),
    images: buildProductImagesWithVariants(product.images || [], rawVariants, {
      compareAtPrice: product.compareAtPrice ?? product.compare_at_price,
      costPerItem: product.costPerItem ?? product.cost_per_item,
      weightGrams: product.weightGrams ?? product.weight_grams,
      lengthCm: product.lengthCm ?? product.length_cm,
      widthCm: product.widthCm ?? product.width_cm,
      heightCm: product.heightCm ?? product.height_cm,
      attributes: product.attributes,
    }),
  };

  if (formattedVariants.length > 0) {
    payload.variants = formattedVariants;
  }

  let backendResponse = null

  try {
    const res = await request('/products', {
      method: 'POST',
      body: JSON.stringify(payload),
    })
    backendResponse = res?.data || res
  } catch (apiErr) {
    console.error('Backend POST /products error:', apiErr)

    const errMsg = (apiErr?.message || '').toLowerCase();
    if (
      apiErr?.code === 'CAT_VARIANT_SKU_DUPLICATE' ||
      (errMsg.includes('sku') && (errMsg.includes('already exists') || errMsg.includes('duplicate')))
    ) {
      const err = new Error(
        apiErr?.message || 'Mã SKU của biến thể đã tồn tại trên hệ thống. Vui lòng kiểm tra lại!'
      );
      err.status = 409;
      err.code = 'CAT_VARIANT_SKU_DUPLICATE';
      throw err;
    }
    if (
      apiErr?.code === 'CAT_VARIANT_COMBINATION_DUPLICATE' ||
      errMsg.includes('combination already exists') ||
      errMsg.includes('tổ hợp thuộc tính')
    ) {
      const err = new Error(
        apiErr?.message || 'Tổ hợp thuộc tính của biến thể (Màu sắc, kích thước...) đã tồn tại trên sản phẩm này!'
      );
      err.status = 409;
      err.code = 'CAT_VARIANT_COMBINATION_DUPLICATE';
      throw err;
    }
    if (
      apiErr?.code === 'CAT_ATTRIBUTE_INVALID' ||
      (errMsg.includes('attribute') && errMsg.includes('invalid'))
    ) {
      const err = new Error(
        apiErr?.message || 'Thuộc tính biến thể không hợp lệ hoặc không thuộc danh mục đã chọn!'
      );
      err.status = 400;
      err.code = 'CAT_ATTRIBUTE_INVALID';
      throw err;
    }
    if (
      apiErr?.code === 'CAT_ATTRIBUTE_VALUE_INVALID' ||
      errMsg.includes('allowed_values') ||
      errMsg.includes('allowed value')
    ) {
      const err = new Error(
        apiErr?.message || 'Giá trị thuộc tính biến thể không nằm trong danh mục giá trị cho phép!'
      );
      err.status = 400;
      err.code = 'CAT_ATTRIBUTE_VALUE_INVALID';
      throw err;
    }
    if (
      errMsg.includes('seller does not own the store category') ||
      errMsg.includes('store_category_owner_mismatch')
    ) {
      const err = new Error(
        'Không thể lưu sản phẩm: Danh mục đã chọn không thuộc quyền sở hữu của gian hàng bạn. Vui lòng chọn hoặc tạo Danh mục Cửa hàng của chính bạn!'
      )
      err.status = 400
      throw err
    }
    if (
      errMsg.includes('category must have an approved global mapping') ||
      errMsg.includes('category_hierarchy_invalid')
    ) {
      const err = new Error(
        'Không thể lưu sản phẩm: Danh mục Cửa hàng chưa được liên kết hoặc chưa được Admin phê duyệt (Pending Approval).'
      )
      err.status = 400
      throw err
    }
    if (errMsg.includes('products cannot be directly assigned to global categories')) {
      const err = new Error(
        'Không thể lưu sản phẩm: Không thể gán trực tiếp vào Danh mục Sàn (Global). Vui lòng chọn hoặc tạo Danh mục Cửa hàng (Store Category)!'
      )
      err.status = 400
      throw err
    }

    if (isBackendOffline(apiErr)) {
      console.info('Catalog backend offline in current environment:', apiErr?.message || apiErr)
    } else {
      throw apiErr
    }
  }

  // Task FE-5: If requested status is ACTIVE, transition DRAFT -> ACTIVE
  if (backendResponse?.id && product.status && product.status !== 'DRAFT') {
    try {
      await request(`/products/${backendResponse.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: product.status }),
      })
      backendResponse.status = product.status
    } catch (patchErr) {
      console.error('Failed to activate newly created product:', patchErr)
      const err = new Error(
        `Đã lưu bản nháp vào hệ thống nhưng chưa thể kích hoạt đăng bán: ${patchErr?.message || 'Lỗi publish'
        }`
      )
      err.status = patchErr.status || 500
      throw err
    }
  }

  if (backendResponse?.id) {
    saveVariantImagesCache(backendResponse.id, rawVariants);
    saveVariantAttributesCache(backendResponse.id, rawVariants);
    saveProductPricingCache(backendResponse.id, {
      display_price: price,
      displayPrice: price,
      compare_at_price: product.compareAtPrice ?? product.compare_at_price ?? null,
      compareAtPrice: product.compareAtPrice ?? product.compare_at_price ?? null,
      cost_per_item: product.costPerItem ?? product.cost_per_item ?? null,
      costPerItem: product.costPerItem ?? product.cost_per_item ?? null,
      weight_grams: product.weightGrams ?? product.weight_grams ?? 500,
      weightGrams: product.weightGrams ?? product.weight_grams ?? 500,
      length_cm: product.lengthCm ?? product.length_cm ?? 20,
      lengthCm: product.lengthCm ?? product.length_cm ?? 20,
      width_cm: product.widthCm ?? product.width_cm ?? 15,
      widthCm: product.widthCm ?? product.width_cm ?? 15,
      height_cm: product.heightCm ?? product.height_cm ?? 10,
      heightCm: product.heightCm ?? product.height_cm ?? 10,
      stock: product.stock,
      categoryId,
      category_id: categoryId,
      attributes: product.attributes,
    })
  }

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('nexus_seller_products_updated'))
  }

  return {
    ...product,
    id: backendResponse?.id || product.id || `prod-${Date.now()}`,
    status: backendResponse?.status || product.status || 'DRAFT',
    sellerId: activeSellerId,
    categoryId,
    variants: Array.isArray(backendResponse?.variants)
      ? backendResponse.variants
      : product.variants || [],
    createdAt: backendResponse?.createdAt || new Date().toISOString(),
  }
}

/**
 * Update product via Backend PATCH /api/v1/products/{id}.
 */
export async function updateSellerProduct(id, updates) {
  if (!id) throw new Error('Product ID is required for update')

  const payload = {}
  if (updates.name !== undefined) payload.name = updates.name.trim()
  if (updates.description !== undefined) payload.description = updates.description
  if (updates.condition !== undefined) payload.condition = normalizeCondition(updates.condition)
  if (updates.displayPrice !== undefined || updates.display_price !== undefined) {
    payload.displayPrice = parseFloat(updates.displayPrice ?? updates.display_price)
  }
  if (updates.isAuctionEnabled !== undefined || updates.is_auction_enabled !== undefined) {
    payload.isAuctionEnabled = Boolean(updates.isAuctionEnabled ?? updates.is_auction_enabled)
  }
  if (updates.status !== undefined) payload.status = updates.status
  if (updates.categoryId !== undefined || updates.category_id !== undefined) {
    payload.categoryId = updates.categoryId || updates.category_id
  }
  const existingPricing = getProductPricingCache(id)
  if (updates.images !== undefined) {
    payload.images = buildProductImagesWithVariants(updates.images || [], updates.variants || [], {
      compareAtPrice:
        updates.compareAtPrice !== undefined || updates.compare_at_price !== undefined
          ? (updates.compareAtPrice ?? updates.compare_at_price)
          : existingPricing?.compare_at_price,
      costPerItem:
        updates.costPerItem !== undefined || updates.cost_per_item !== undefined
          ? (updates.costPerItem ?? updates.cost_per_item)
          : existingPricing?.cost_per_item,
      weightGrams:
        updates.weightGrams !== undefined || updates.weight_grams !== undefined
          ? (updates.weightGrams ?? updates.weight_grams)
          : existingPricing?.weight_grams,
      lengthCm:
        updates.lengthCm !== undefined || updates.length_cm !== undefined
          ? (updates.lengthCm ?? updates.length_cm)
          : existingPricing?.length_cm,
      widthCm:
        updates.widthCm !== undefined || updates.width_cm !== undefined
          ? (updates.widthCm ?? updates.width_cm)
          : existingPricing?.width_cm,
      heightCm:
        updates.heightCm !== undefined || updates.height_cm !== undefined
          ? (updates.heightCm ?? updates.height_cm)
          : existingPricing?.height_cm,
      attributes:
        updates.attributes !== undefined ? updates.attributes : existingPricing?.attributes,
    })
  }

  if (Array.isArray(updates.variants) && updates.variants.length > 0) {
    saveVariantImagesCache(id, updates.variants);
    saveVariantAttributesCache(id, updates.variants);
    await syncProductVariants(id, updates.variants);
  }

  let res = null
  let apiError = null
  try {
    res = await request(`/products/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    })
  } catch (err) {
    apiError = err
    if (payload.categoryId && (err?.status === 500 || err?.status === 409 || err?.status === 400)) {
      console.warn('PATCH /products with categoryId failed, retrying without categoryId:', err?.message || err)
      const fallbackPayload = { ...payload }
      delete fallbackPayload.categoryId
      try {
        res = await request(`/products/${id}`, {
          method: 'PATCH',
          body: JSON.stringify(fallbackPayload),
        })
        apiError = null
      } catch (retryErr) {
        apiError = retryErr
      }
    }
  }

  const nextCompareAt =
    updates.compareAtPrice !== undefined || updates.compare_at_price !== undefined
      ? (updates.compareAtPrice ?? updates.compare_at_price ?? null)
      : undefined
  const nextCostPerItem =
    updates.costPerItem !== undefined || updates.cost_per_item !== undefined
      ? (updates.costPerItem ?? updates.cost_per_item ?? null)
      : undefined
  const nextWeightGrams =
    updates.weightGrams !== undefined || updates.weight_grams !== undefined
      ? Number(updates.weightGrams ?? updates.weight_grams) || 500
      : undefined
  const nextLengthCm =
    updates.lengthCm !== undefined || updates.length_cm !== undefined
      ? Number(updates.lengthCm ?? updates.length_cm) || 20
      : undefined
  const nextWidthCm =
    updates.widthCm !== undefined || updates.width_cm !== undefined
      ? Number(updates.widthCm ?? updates.width_cm) || 15
      : undefined
  const nextHeightCm =
    updates.heightCm !== undefined || updates.height_cm !== undefined
      ? Number(updates.heightCm ?? updates.height_cm) || 10
      : undefined

  saveProductPricingCache(id, {
    display_price: updates.displayPrice ?? updates.display_price,
    displayPrice: updates.displayPrice ?? updates.display_price,
    compare_at_price: nextCompareAt,
    compareAtPrice: nextCompareAt,
    cost_per_item: nextCostPerItem,
    costPerItem: nextCostPerItem,
    weight_grams: nextWeightGrams,
    weightGrams: nextWeightGrams,
    length_cm: nextLengthCm,
    lengthCm: nextLengthCm,
    width_cm: nextWidthCm,
    widthCm: nextWidthCm,
    height_cm: nextHeightCm,
    heightCm: nextHeightCm,
    stock: updates.stock,
    status: updates.status,
    condition: updates.condition,
    categoryId: updates.categoryId || updates.category_id,
    category_id: updates.categoryId || updates.category_id,
    category: updates.category || updates.categoryName,
    categoryName: updates.category || updates.categoryName,
    attributes: updates.attributes,
  })

  if (typeof window !== 'undefined') {
    try {
      const stored = getStoredSellerProducts()
      const foundIdx = stored.findIndex((p) => p.id === id)
      if (foundIdx >= 0) {
        stored[foundIdx] = {
          ...stored[foundIdx],
          ...updates,
          category: updates.category || stored[foundIdx].category,
        }
        window.localStorage?.setItem('nexus_seller_products', JSON.stringify(stored))
      }
      const editSessionRaw = window.sessionStorage?.getItem(`nexus_edit_product_${id}`)
      if (editSessionRaw) {
        const editSession = JSON.parse(editSessionRaw)
        window.sessionStorage?.setItem(`nexus_edit_product_${id}`, JSON.stringify({ ...editSession, ...updates }))
      }
    } catch {
      // ignore
    }
    window.dispatchEvent(new CustomEvent('nexus_seller_products_updated'))
  }

  if (apiError && res === null) {
    if (apiError.status === 500 || apiError.code === 'COMMON_INTERNAL' || isBackendOffline(apiError)) {
      console.warn('Backend update failed with internal error, saved locally:', apiError)
      return {
        id,
        ...updates,
        status: updates.status || 'ACTIVE',
      }
    }
    throw apiError
  }

  return res?.data || res
}

/**
 * Soft delete product via Backend DELETE /api/v1/products/{id}.
 */
export async function deleteSellerProduct(idOrIds) {
  const ids = Array.isArray(idOrIds) ? idOrIds : [idOrIds]

  for (const id of ids) {
    if (isUuid(id)) {
      await request(`/products/${id}`, {
        method: 'DELETE',
      })
    }
  }

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('nexus_seller_products_updated'))
  }

  return true
}

/**
 * API 2: Thêm 1 Variant mới vào sản phẩm đã có (POST /api/v1/products/{productId}/variants).
 */
export async function createProductVariant(productId, variantData) {
  if (!productId) throw new Error('Product ID is required');

  const formatted = formatVariantPayload(variantData);
  const res = await request(`/products/${productId}/variants`, {
    method: 'POST',
    body: JSON.stringify(formatted),
  });

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('nexus_seller_products_updated'));
  }

  return res?.data || res;
}

/**
 * API 3: Lấy danh sách Variants của sản phẩm (GET /api/v1/products/{productId}/variants).
 */
export async function getProductVariants(productId, params = {}) {
  if (!productId) return [];

  const queryParams = new URLSearchParams();
  const statusParam = typeof params === 'string' ? params : params?.status;
  if (statusParam && statusParam !== 'ALL') queryParams.append('status', statusParam);
  const qs = queryParams.toString();

  try {
    const res = await request(`/products/${productId}/variants${qs ? `?${qs}` : ''}`, {
      method: 'GET',
    });
    const items = res?.data?.items || res?.items || res?.data || res || [];
    const list = Array.isArray(items) ? items : [];
    const imageCache = getVariantImagesCache(productId);
    const attrsCache = getVariantAttributesCache(productId);

    let productImages = Array.isArray(params?.productImages) ? params.productImages : null;
    if (!productImages && isUuid(productId) && list.length > 0) {
      const anyMissingCache = list.some((it) => {
        const s = (it.sku || '').trim().toUpperCase();
        const missingImg = !imageCache[it.id] && !(s && imageCache[s]);
        const missingAttrs =
          (!Array.isArray(it.attributes) || it.attributes.length === 0) &&
          !attrsCache[it.id] &&
          !(s && attrsCache[s]);
        return missingImg || missingAttrs;
      });
      if (anyMissingCache) {
        try {
          const prodRes = await request(`/products/${productId}`, { method: 'GET' });
          const prodData = prodRes?.data || prodRes;
          if (Array.isArray(prodData?.images)) {
            productImages = prodData.images;
          }
        } catch {
          // ignore
        }
      }
    }

    const {
      variantMap: dbVariantImagesMap,
      mainImages: dbMainImages,
      stockMap: dbStockMap,
      variantAttrsMap: dbVariantAttrsMap,
    } = extractVariantImagesFromProductImages(productImages || []);

    // Build ordered distinct color values so all sizes of Color #k map to dbMainImages[k]
    const distinctColorValues = [];
    if (dbMainImages.length > 1) {
      for (const it of list) {
        const skuUp = (it.sku || '').trim().toUpperCase();
        const rawItAttrs =
          Array.isArray(it.attributes) && it.attributes.length > 0
            ? it.attributes
            : attrsCache[it.id] ||
              (skuUp && attrsCache[skuUp]) ||
              (skuUp && dbVariantAttrsMap?.[skuUp]) ||
              [];
        const colorAttr = (rawItAttrs || []).find((a) => {
          const aid = a.attributeId || a.attribute_id;
          const known = aid ? KNOWN_ATTRIBUTE_MAP[aid] : null;
          const code = String(a.code || known?.code || '').toLowerCase();
          return code === 'color';
        });
        const colorVal = colorAttr?.value != null ? String(colorAttr.value).trim() : '';
        if (colorVal && !distinctColorValues.includes(colorVal)) {
          distinctColorValues.push(colorVal);
        }
      }
    }

    return list.map((item, idx) => {
      const skuUpper = (item.sku || '').trim().toUpperCase();
      const dbImgs = (skuUpper && dbVariantImagesMap[skuUpper]) || [];
      const cachedImgs = (
        imageCache[item.id] ||
        (skuUpper && imageCache[skuUpper]) ||
        []
      ).filter((u) => typeof u === 'string' && !u.startsWith('blob:'));

      const fallbackAttrs =
        attrsCache[item.id] ||
        (skuUpper && attrsCache[skuUpper]) ||
        (skuUpper && dbVariantAttrsMap?.[skuUpper]) ||
        [];
      const rawAttrs =
        Array.isArray(item.attributes) && item.attributes.length > 0
          ? item.attributes
          : fallbackAttrs;

      const resolvedAttrs = (rawAttrs || []).map((a) => {
        const attrId = a.attributeId || a.attribute_id;
        const known = attrId ? KNOWN_ATTRIBUTE_MAP[attrId] : null;
        const matchedFallback = (fallbackAttrs || []).find(
          (fa) => (fa.attributeId || fa.attribute_id) === attrId
        );
        return {
          ...a,
          attribute_id: attrId,
          attributeId: attrId,
          code: a.code || matchedFallback?.code || known?.code || '',
          name: a.name || matchedFallback?.name || known?.name || '',
          value: a.value,
        };
      });

      let resolvedImages =
        Array.isArray(item.images) && item.images.length > 0
          ? item.images
          : dbImgs.length > 0
            ? dbImgs
            : cachedImgs.length > 0
              ? cachedImgs
              : item.image_url
                ? [item.image_url]
                : [];

      // Fallback: if multiple main images exist, pair by color index first, then variant index
      if (resolvedImages.length === 0 && dbMainImages.length > 1) {
        const colorAttr = resolvedAttrs.find((a) => String(a.code || '').toLowerCase() === 'color');
        const colorIdx = colorAttr?.value
          ? distinctColorValues.indexOf(String(colorAttr.value).trim())
          : -1;
        const targetIdx = colorIdx >= 0 ? colorIdx : idx;
        const cand = dbMainImages[targetIdx];
        const candUrl = typeof cand === 'string' ? cand : (cand?.imageUrl || cand?.image_url || cand?.url);
        if (candUrl) resolvedImages = [candUrl.split('#')[0]];
      }

      const liveMappedStock =
        (item.id ? liveVariantStockMap.get(String(item.id)) : undefined) ??
        (skuUpper ? liveVariantStockMap.get(skuUpper) : undefined);

      // Ưu tiên số liệu từ backend (available/live inventory, hoặc catalog stock_quantity được fulfillment đồng bộ).
      // Số "seller đã khai báo" nhúng trong metadata ảnh chỉ là phương án cuối cùng,
      // vì nó là snapshot lúc tạo sản phẩm và không phản ánh hàng đã bán / đang giữ.
      const resolvedStock =
        liveMappedStock ??
        item.quantityAvailable ??
        item.quantity_available ??
        item.initialStock ??
        item.stock_quantity ??
        item.stock ??
        (skuUpper ? dbStockMap?.[skuUpper] : undefined) ??
        0;

      return {
        ...item,
        variant_name: item.variantName || item.variant_name || '',
        variantName: item.variantName || item.variant_name || '',
        images: resolvedImages,
        image_url: resolvedImages[0] || item.image_url || '',
        stock: resolvedStock,
        initialStock: resolvedStock,
        attributes: resolvedAttrs,
      };
    });
  } catch (err) {
    console.warn(`Failed to fetch variants for product ${productId}:`, err?.message || err);
    return [];
  }
}

/**
 * API 4: Cập nhật thông tin Variant (PATCH /api/v1/products/{productId}/variants/{variantId}).
 */
export async function updateProductVariant(productId, variantId, updates) {
  if (!productId) throw new Error('Product ID is required');
  if (!variantId) throw new Error('Variant ID is required');

  const payload = {};
  if (updates.variantName !== undefined || updates.variant_name !== undefined) {
    payload.variantName = (updates.variantName || updates.variant_name).trim();
  }
  if (updates.price !== undefined && updates.price !== '') {
    payload.price = parseFloat(updates.price) || 0;
  }
  if (updates.initialStock !== undefined && updates.initialStock !== '') {
    payload.initialStock = Math.max(0, parseInt(updates.initialStock, 10) || 0);
  } else if (updates.stock !== undefined && updates.stock !== '') {
    payload.initialStock = Math.max(0, parseInt(updates.stock, 10) || 0);
  } else if (updates.stock_quantity !== undefined && updates.stock_quantity !== '') {
    payload.initialStock = Math.max(0, parseInt(updates.stock_quantity, 10) || 0);
  }
  if (updates.status !== undefined) {
    payload.status = updates.status;
  }
  if (updates.attributes !== undefined) {
    const seenAttrIds = new Set();
    payload.attributes = (updates.attributes || [])
      .filter(
        (a) =>
          (a.attributeId || a.attribute_id) &&
          a.value !== undefined &&
          a.value !== null &&
          String(a.value).trim() !== '' &&
          String(a.value).trim().toLowerCase() !== 'none'
      )
      .map((a) => {
        const attrId = a.attributeId || a.attribute_id;
        const known = attrId ? KNOWN_ATTRIBUTE_MAP[attrId] : null;
        return {
          attributeId: attrId,
          code: a.code || known?.code || undefined,
          name: a.name || known?.name || undefined,
          value: String(a.value).trim(),
        };
      })
      .filter((a) => {
        const key = String(a.attributeId).toLowerCase();
        if (seenAttrIds.has(key)) return false;
        seenAttrIds.add(key);
        return true;
      });
  }

  const res = await request(`/products/${productId}/variants/${variantId}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('nexus_seller_products_updated'));
  }

  return res?.data || res;
}

/**
 * API 5: Xóa biến thể (Soft Delete) (DELETE /api/v1/products/{productId}/variants/{variantId}).
 */
export async function deleteProductVariant(productId, variantId) {
  if (!productId) throw new Error('Product ID is required');
  if (!variantId) throw new Error('Variant ID is required');

  const res = await request(`/products/${productId}/variants/${variantId}`, {
    method: 'DELETE',
  });

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('nexus_seller_products_updated'));
  }

  return res?.data || res;
}

/**
 * Sync / reconcile product variants during product update.
 * Creates new variants, updates modified ones, and removes deleted ones.
 */
export async function syncProductVariants(productId, incomingVariants) {
  if (!productId || !Array.isArray(incomingVariants) || incomingVariants.length === 0) return [];

  // Persist variant images and attributes cache
  saveVariantImagesCache(productId, incomingVariants);
  saveVariantAttributesCache(productId, incomingVariants);

  try {
    const existing = await getProductVariants(productId);
    const existingById = new Map();
    const existingBySku = new Map();
    existing.forEach((ev) => {
      if (ev.id) existingById.set(String(ev.id), ev);
      if (ev.sku) existingBySku.set(ev.sku.trim().toUpperCase(), ev);
    });

    const processedExistingIds = new Set();
    const usedSkusInLoop = new Set();
    const validIncoming = incomingVariants.filter(
      (v) => v && (v.sku?.trim() || v.variant_name?.trim() || v.variantName?.trim() || Number(v.price) > 0)
    );

    for (let idx = 0; idx < validIncoming.length; idx++) {
      const rawVar = validIncoming[idx];
      let resolvedSku = (rawVar.sku || '').trim();
      const shortProd = String(productId).replace(/[^a-zA-Z0-9]/g, '').slice(0, 8).toUpperCase();
      if (!resolvedSku) {
        resolvedSku = idx === 0 ? `NX-${shortProd}` : `NX-${shortProd}-V${idx + 1}`;
      }
      if (usedSkusInLoop.has(resolvedSku.toUpperCase())) {
        resolvedSku = `${resolvedSku}-${idx + 1}`;
      }
      usedSkusInLoop.add(resolvedSku.toUpperCase());

      const variant = {
        ...rawVar,
        sku: resolvedSku,
        variantName: (rawVar.variant_name || rawVar.variantName || (idx === 0 ? 'Standard' : `Variant ${idx + 1}`)).trim(),
        variant_name: (rawVar.variant_name || rawVar.variantName || (idx === 0 ? 'Standard' : `Variant ${idx + 1}`)).trim(),
      };

      const skuNorm = resolvedSku.toUpperCase();
      const existingByThisSku = skuNorm ? existingBySku.get(skuNorm) : null;
      const targetId = variant.id ? String(variant.id) : (existingByThisSku?.id ? String(existingByThisSku.id) : null);

      if (targetId && existingById.has(targetId) && !processedExistingIds.has(targetId)) {
        const ev = existingById.get(targetId);
        // If SKU changed on existing variant ID, delete old and create new with updated SKU
        if (skuNorm && ev.sku && skuNorm !== ev.sku.trim().toUpperCase()) {
          try {
            await deleteProductVariant(productId, targetId);
            const created = await createProductVariant(productId, variant);
            if (created?.id) processedExistingIds.add(String(created.id));
          } catch {
            try {
              const createdFallback = await createProductVariant(productId, { ...variant, attributes: [] });
              if (createdFallback?.id) processedExistingIds.add(String(createdFallback.id));
            } catch (e2) {
              console.warn('Failed to recreate variant with new SKU:', e2?.message || e2);
            }
          }
        } else {
          processedExistingIds.add(targetId);
          const stockVal = variant.stock ?? variant.initialStock ?? variant.stock_quantity;
          const hasNumericStock =
            stockVal !== undefined && stockVal !== null && stockVal !== '' && !isNaN(Number(stockVal));
          const parsedStock = hasNumericStock ? Math.max(0, parseInt(stockVal, 10)) : undefined;
          try {
            await updateProductVariant(productId, targetId, {
              variantName: variant.variant_name || variant.variantName,
              price: variant.price,
              initialStock: parsedStock,
              status: variant.status || 'ACTIVE',
              attributes: variant.attributes || [],
            });
          } catch {
            try {
              await updateProductVariant(productId, targetId, {
                variantName: variant.variant_name || variant.variantName,
                price: variant.price,
                initialStock: parsedStock,
                status: variant.status || 'ACTIVE',
              });
            } catch (patchErr2) {
              console.warn(`Failed to update variant ${targetId}:`, patchErr2?.message || patchErr2);
            }
          }
          if (hasNumericStock && isUuid(targetId)) {
            try {
              await adjustInventoryStock({
                skuId: targetId,
                newStock: parsedStock,
                reason: 'Cập nhật tồn kho từ trang chỉnh sửa sản phẩm',
              });
            } catch (invErr) {
              console.warn(`Failed to sync fulfillment inventory for variant ${targetId}:`, invErr?.message || invErr);
            }
          }
        }
      } else {
        try {
          const created = await createProductVariant(productId, variant);
          if (created?.id) {
            processedExistingIds.add(String(created.id));
          }
        } catch (createErr) {
          // Retry 1: if attribute error or combination duplicate, retry with empty attributes
          try {
            const retryVariant =
              createErr?.status === 409 && String(createErr?.message || '').toLowerCase().includes('sku')
                ? { ...variant, sku: `${variant.sku}-${shortProd.slice(0, 4)}-V${idx + 1}` }
                : { ...variant, attributes: [] };
            const createdRetry = await createProductVariant(productId, retryVariant);
            if (createdRetry?.id) {
              processedExistingIds.add(String(createdRetry.id));
            }
          } catch {
            try {
              const createdFinal = await createProductVariant(productId, {
                ...variant,
                sku: `${variant.sku}-${shortProd.slice(0, 4)}-V${idx + 1}`,
                attributes: [],
              });
              if (createdFinal?.id) {
                processedExistingIds.add(String(createdFinal.id));
              }
            } catch (finalErr) {
              console.warn(`Failed to create variant ${variant.sku}:`, finalErr?.message || finalErr);
            }
          }
        }
      }
    }

    // Delete existing variants that were removed by user (only if incoming list was non-empty)
    if (processedExistingIds.size > 0) {
      for (const ev of existing) {
        if (!processedExistingIds.has(String(ev.id))) {
          try {
            await deleteProductVariant(productId, ev.id);
          } catch (delErr) {
            console.warn(`Failed to delete removed variant ${ev.id}:`, delErr?.message || delErr);
          }
        }
      }
    }

    return await getProductVariants(productId);
  } catch (err) {
    console.warn(`Failed to sync variants for product ${productId}:`, err?.message || err);
    return [];
  }
}


/**
 * Compatibility aliases for existing callers
 */
export const saveSellerProduct = createSellerProduct
export const updateStoredSellerProduct = updateSellerProduct
export const deleteStoredSellerProduct = deleteSellerProduct
export function resetStoredSellerProducts() {
  return []
}

export function normalizeCondition(condition) {
  if (!condition) return 'NEW'
  const c = String(condition).toUpperCase().trim()
  if (c === 'REFURBISHED' || c === 'LIKE_NEW') return 'LIKE_NEW'
  if (c === 'USED') return 'USED'
  return 'NEW'
}

/**
 * Fulfillment API: Retrieve real-time available inventory for a specific SKU/Variant.
 * Returns quantity_available.
 */
export async function getFulfillmentInventory(variantIdOrSku, fallbackStock = null) {
  if (!variantIdOrSku) {
    return { quantity_available: 0, status: 'OUT_OF_STOCK' }
  }

  const hasNumericFallback =
    fallbackStock !== undefined && fallbackStock !== null && fallbackStock !== '' && !isNaN(Number(fallbackStock));
  const safeStock = hasNumericFallback ? Number(fallbackStock) : null;

  try {
    const res = await request(`/fulfillment/inventory/${variantIdOrSku}`, {
      method: 'GET',
      skipAuthRedirect: true,
    })
    const data = res?.data || res
    const rawAvailable = data?.quantity_available ?? data?.quantityAvailable ?? data?.stock
    const available = rawAvailable !== undefined && rawAvailable !== null ? Number(rawAvailable) : safeStock
    return {
      quantity_available: available,
      warehouse: data?.warehouse || 'WH_MAIN',
      status: available === 0 ? 'OUT_OF_STOCK' : 'IN_STOCK',
    }
  } catch {
    return {
      quantity_available: safeStock,
      warehouse: 'WH_MAIN',
      status: safeStock === 0 ? 'OUT_OF_STOCK' : 'IN_STOCK',
    }
  }
}

export const DEFAULT_CATEGORY_VARIANT_ATTRIBUTES = {
  audio: [
    {
      id: 'a3333333-4444-5555-6666-777777777777',
      code: 'color',
      name: 'Color',
      scope: 'VARIANT',
      dataType: 'TEXT',
      allowed_values: ['Matte Black', 'Silver', 'Midnight Blue', 'Ivory White'],
    },
    {
      id: 'a8888888-4444-5555-6666-777777777777',
      code: 'edition',
      name: 'Edition / Connectivity',
      scope: 'VARIANT',
      dataType: 'TEXT',
      allowed_values: ['Wireless ANC', 'Studio Cabled', 'Special Edition'],
    },
  ],
  phone: [
    {
      id: 'a3333333-4444-5555-6666-777777777777',
      code: 'color',
      name: 'Color',
      scope: 'VARIANT',
      dataType: 'TEXT',
      allowed_values: ['Black', 'Silver', 'Titanium Natural', 'Blue', 'Gold'],
    },
    {
      id: 'a5555555-4444-5555-6666-777777777777',
      code: 'storage',
      name: 'Storage',
      scope: 'VARIANT',
      dataType: 'TEXT',
      allowed_values: ['128GB', '256GB', '512GB', '1TB'],
    },
    {
      id: 'a6666666-4444-5555-6666-777777777777',
      code: 'ram',
      name: 'RAM',
      scope: 'VARIANT',
      dataType: 'TEXT',
      allowed_values: ['8GB', '12GB', '16GB'],
    },
  ],
  tech: [
    {
      id: 'a3333333-4444-5555-6666-777777777777',
      code: 'color',
      name: 'Color',
      scope: 'VARIANT',
      dataType: 'TEXT',
      allowed_values: ['Space Gray', 'Silver', 'Midnight Black'],
    },
    {
      id: 'a5555555-4444-5555-6666-777777777777',
      code: 'storage',
      name: 'Storage / SSD',
      scope: 'VARIANT',
      dataType: 'TEXT',
      allowed_values: ['512GB SSD', '1TB SSD', '2TB SSD'],
    },
    {
      id: 'a6666666-4444-5555-6666-777777777777',
      code: 'ram',
      name: 'RAM',
      scope: 'VARIANT',
      dataType: 'TEXT',
      allowed_values: ['16GB RAM', '32GB RAM', '64GB RAM'],
    },
  ],
  fashion: [
    {
      id: 'a4444444-4444-5555-6666-777777777777',
      code: 'size',
      name: 'Size',
      scope: 'VARIANT',
      dataType: 'TEXT',
      allowed_values: ['XS', 'S', 'M', 'L', 'XL', 'XXL'],
    },
    {
      id: 'a3333333-4444-5555-6666-777777777777',
      code: 'color',
      name: 'Color',
      scope: 'VARIANT',
      dataType: 'TEXT',
      allowed_values: ['Black', 'White', 'Navy', 'Beige', 'Red'],
    },
    {
      id: 'a7777777-4444-5555-6666-777777777777',
      code: 'material',
      name: 'Material',
      scope: 'VARIANT',
      dataType: 'TEXT',
      allowed_values: ['100% Cotton', 'Linen', 'Silk', 'Denim', 'Polyester'],
    },
  ],
  shoes: [
    {
      id: 'a4444444-4444-5555-6666-777777777777',
      code: 'size',
      name: 'Size',
      scope: 'VARIANT',
      dataType: 'TEXT',
      allowed_values: ['US 7 / EU 40', 'US 8 / EU 41', 'US 9 / EU 42', 'US 10 / EU 43', 'US 11 / EU 44'],
    },
    {
      id: 'a3333333-4444-5555-6666-777777777777',
      code: 'color',
      name: 'Color',
      scope: 'VARIANT',
      dataType: 'TEXT',
      allowed_values: ['Triple White', 'Triple Black', 'White / Navy', 'Red / Black'],
    },
  ],
  watch: [
    {
      id: 'a3333333-4444-5555-6666-777777777777',
      code: 'color',
      name: 'Color / Finish',
      scope: 'VARIANT',
      dataType: 'TEXT',
      allowed_values: ['Silver', 'Gold', 'Rose Gold', 'Space Black'],
    },
    {
      id: 'a4444444-4444-5555-6666-777777777777',
      code: 'size',
      name: 'Case Size',
      scope: 'VARIANT',
      dataType: 'TEXT',
      allowed_values: ['38mm', '40mm', '42mm', '44mm', '45mm'],
    },
  ],
  general: [
    {
      id: 'a3333333-4444-5555-6666-777777777777',
      code: 'color',
      name: 'Color',
      scope: 'VARIANT',
      dataType: 'TEXT',
      allowed_values: ['Black', 'Silver', 'White', 'Gold', 'Blue'],
    },
    {
      id: 'a4444444-4444-5555-6666-777777777777',
      code: 'size',
      name: 'Size',
      scope: 'VARIANT',
      dataType: 'TEXT',
      allowed_values: ['Standard', 'Small', 'Medium', 'Large'],
    },
    {
      id: 'a5555555-4444-5555-6666-777777777777',
      code: 'capacity',
      name: 'Capacity / Storage',
      scope: 'VARIANT',
      dataType: 'TEXT',
      allowed_values: ['64GB', '128GB', '256GB', '512GB', '1TB'],
    },
  ],
}

function resolveFallbackCategoryAttributes(categoryId) {
  const cat = String(categoryId || '').toLowerCase()
  if (cat.includes('audio') || cat.includes('headphone')) {
    return DEFAULT_CATEGORY_VARIANT_ATTRIBUTES.audio
  }
  if (cat.includes('phone') || cat.includes('mobile')) {
    return DEFAULT_CATEGORY_VARIANT_ATTRIBUTES.phone
  }
  if (cat.includes('computer') || cat.includes('laptop') || cat.includes('keyboard') || cat.includes('tech')) {
    return DEFAULT_CATEGORY_VARIANT_ATTRIBUTES.tech
  }
  if (cat.includes('fashion') || cat.includes('cloth') || cat.includes('apparel')) {
    return DEFAULT_CATEGORY_VARIANT_ATTRIBUTES.fashion
  }
  if (cat.includes('shoe') || cat.includes('footwear')) {
    return DEFAULT_CATEGORY_VARIANT_ATTRIBUTES.shoes
  }
  if (cat.includes('watch') || cat.includes('jewelry')) {
    return DEFAULT_CATEGORY_VARIANT_ATTRIBUTES.watch
  }
  return DEFAULT_CATEGORY_VARIANT_ATTRIBUTES.general
}

function matchProductKeyword(text = '') {
  const s = String(text || '').toLowerCase()
  if (!s.trim()) return null

  // 1. Audio & Sound Gear (checked before phone so "headphone" won't match "phone")
  if (
    /(headphone|earphone|tai nghe|speaker|loa|wh-1000|airpods|bose|sennheiser|audio|soundbar|earbuds|acoustics)/i.test(
      s
    )
  ) {
    return {
      type: 'audio',
      label: 'Audio & Sound Gear',
      icon: 'headphones',
      suggestedAttributes: DEFAULT_CATEGORY_VARIANT_ATTRIBUTES.audio,
    }
  }

  // 2. Laptops & Computers
  if (
    /(macbook|laptop|inspiron|latitude|xps|thinkpad|ideapad|legion|vivobook|zenbook|rog|tuf|pavilion|envy|victus|omen|nitro|predator|swift|dell|asus|acer|hp|lenovo|msi|surface|pc|computer|máy tính|may tinh|desktop|workstation)/i.test(
      s
    )
  ) {
    return {
      type: 'laptop',
      label: 'Laptop & Computer',
      icon: 'laptop_mac',
      suggestedAttributes: DEFAULT_CATEGORY_VARIANT_ATTRIBUTES.tech,
    }
  }

  // 3. Mobile & Tablets
  if (
    /(iphone|samsung|galaxy|pixel|xiaomi|redmi|oppo|vivo|realme|điện thoại|dien thoai|smartphone|\bphone\b|tablet|ipad|galaxy tab|fold|flip)/i.test(
      s
    )
  ) {
    return {
      type: 'phone',
      label: 'Smartphone / Tablet',
      icon: 'smartphone',
      suggestedAttributes: DEFAULT_CATEGORY_VARIANT_ATTRIBUTES.phone,
    }
  }

  // 4. Footwear & Shoes
  if (
    /(giày|giay|dép|dep|sneaker|shoes|shoe|boot|boots|sandals|sandal|nike|adidas|jordan|puma|new balance|converse|vans|loafer|guốc|guoc|footwear)/i.test(
      s
    )
  ) {
    return {
      type: 'shoes',
      label: 'Footwear & Shoes',
      icon: 'snowshoeing',
      suggestedAttributes: DEFAULT_CATEGORY_VARIANT_ATTRIBUTES.shoes,
    }
  }

  // 5. Fashion & Apparel
  if (
    /(shirt|t-shirt|tee|áo|ao|quần|quan|hoodie|jacket|dress|fashion|váy|vay|pant|pants|jeans|sweater|coat|suit|thời trang|thoi trang|apparel|clothing)/i.test(
      s
    )
  ) {
    return {
      type: 'fashion',
      label: 'Fashion & Apparel',
      icon: 'checkroom',
      suggestedAttributes: DEFAULT_CATEGORY_VARIANT_ATTRIBUTES.fashion,
    }
  }

  // 6. Watches & Jewelry
  if (
    /(watch|đồng hồ|dong ho|rolex|omega|casio|seiko|tissot|patek|hublot|apple watch|ring|nhẫn|nhan|necklace|dây chuyền|day chuyen|bracelet|vòng tay|jewelry)/i.test(
      s
    )
  ) {
    return {
      type: 'watch',
      label: 'Watches & Jewelry',
      icon: 'watch',
      suggestedAttributes: DEFAULT_CATEGORY_VARIANT_ATTRIBUTES.watch,
    }
  }

  return null
}

/**
 * Intelligent product type detector based on product title (prioritized) & category keywords.
 * Suggests tailored common variant attributes for sellers.
 */
export function detectProductType(productName = '', categoryName = '') {
  return (
    matchProductKeyword(productName) ||
    matchProductKeyword(categoryName) || {
      type: 'general',
      label: 'General Product',
      icon: 'category',
      suggestedAttributes: DEFAULT_CATEGORY_VARIANT_ATTRIBUTES.general,
    }
  )
}

/**
 * Category Variant Attributes: Get attributes with scope = 'VARIANT' for a given category.
 */
export function normalizeVariantAttribute(attr) {
  if (!attr) return attr
  const rawName = String(attr.name || attr.code || '').trim()
  let enName

  if (/màu sắc/i.test(rawName) || /^color/i.test(rawName)) {
    enName = 'Color'
  } else if (/kích cỡ|kích thước/i.test(rawName) || /^size/i.test(rawName)) {
    enName = 'Size'
  } else if (/dung lượng|phân loại|capacity|storage/i.test(rawName)) {
    enName = 'Storage / Option'
  } else if (/bộ nhớ|ram/i.test(rawName)) {
    enName = 'RAM'
  } else if (/chất liệu|material/i.test(rawName)) {
    enName = 'Material'
  } else if (/phiên bản|edition/i.test(rawName)) {
    enName = 'Edition'
  } else {
    enName = translateViToEn(rawName) || rawName
  }

  return {
    ...attr,
    name: enName,
  }
}

export async function getCategoryVariantAttributes(categoryId) {
  if (!categoryId) return DEFAULT_CATEGORY_VARIANT_ATTRIBUTES.general.map((a) => normalizeVariantAttribute(a))

  try {
    const res = await request(`/categories/${categoryId}/attributes?scope=VARIANT`, {
      method: 'GET',
    })
    const items = res?.data?.items || res?.data || res
    if (Array.isArray(items) && items.length > 0) {
      return items
        .filter((a) => (a.scope || 'VARIANT').toUpperCase() === 'VARIANT')
        .map((a) => normalizeVariantAttribute(a))
    }
  } catch {
    // fallback
  }

  return resolveFallbackCategoryAttributes(categoryId).map((a) => normalizeVariantAttribute(a))
}
