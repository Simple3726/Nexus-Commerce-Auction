import { request, getAccessToken } from '../client'
import { getAuthUser } from '../../utils/auth'
import { getStoredSellerCategories, translateViToEn } from './categories'

export const DEFAULT_CATEGORY_UUID = '22222222-2222-4222-8222-222222222222'
export const DEFAULT_SELLER_UUID = '33333333-3333-4333-8333-333333333333'

/**
 * Local cache for seller product pricing & extra metadata
 * Ensures optional seller fields (compare_at_price, cost_per_item) are preserved.
 */
const productPricingState = new Map()

export function saveProductPricingCache(productId, pricingData) {
  if (!productId) return
  const existing = productPricingState.get(String(productId)) || {}
  productPricingState.set(String(productId), {
    ...existing,
    ...pricingData,
    updatedAt: Date.now(),
  })
}

export function getProductPricingCache(productId) {
  if (!productId) return null
  return productPricingState.get(String(productId)) || null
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
 * Strictly avoids falling back to DEFAULT_CATEGORY_UUID for other sellers to prevent
 * STORE_CATEGORY_OWNER_MISMATCH errors.
 */
export function resolveCategoryId(rawCategoryId, sellerId) {
  const activeSellerId = sellerId || getActiveSellerId()

  if (rawCategoryId && isUuid(rawCategoryId) && !FAKE_MOCK_CATEGORY_IDS.has(rawCategoryId)) {
    if (rawCategoryId === DEFAULT_CATEGORY_UUID) {
      if (!activeSellerId || activeSellerId === DEFAULT_SELLER_UUID) {
        return DEFAULT_CATEGORY_UUID
      }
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
      return null
    }
    return rawCategoryId
  }

  // If active seller is NOT the default seed seller, prioritize their own store category
  if (activeSellerId && activeSellerId !== DEFAULT_SELLER_UUID) {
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
    return null
  }

  return DEFAULT_CATEGORY_UUID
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

  // 5. Default dev fallback
  return DEFAULT_SELLER_UUID
}

const KHANH_VAN_SELLER_UUID = '18f6fc85-5060-4e71-bfec-7754443e1922'

let sellerProductsState = []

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
      skipAuthRedirect: true,
    })
  } catch {
    // Fallback to /products?sellerId=...
    try {
      const fallbackParams = new URLSearchParams(queryParams)
      if (activeSellerId) fallbackParams.append('sellerId', activeSellerId)
      res = await request(`/products?${fallbackParams.toString()}`, {
        method: 'GET',
        skipAuthRedirect: true,
      })
    } catch {
      res = null
    }
  }

  let items = res?.data?.items || res?.items || res?.data || []

  // Public category-products fallback on Supabase when JWT session token expired
  if (!Array.isArray(items) || items.length === 0) {
    try {
      const fallbackSellerUuid =
        activeSellerId && activeSellerId !== DEFAULT_SELLER_UUID
          ? activeSellerId
          : KHANH_VAN_SELLER_UUID
      const storeCatsRes = await request(
        `/categories?scope=STORE&sellerId=${fallbackSellerUuid}`,
        { method: 'GET', skipAuthRedirect: true }
      )
      const storeCats =
        storeCatsRes?.items || storeCatsRes?.data?.items || storeCatsRes?.data || []
      if (Array.isArray(storeCats) && storeCats.length > 0) {
        const collected = new Map()
        for (const sc of storeCats) {
          if (!sc?.id) continue
          try {
            const catProdRes = await request(
              `/categories/${sc.id}/products?scope=STORE&sellerId=${fallbackSellerUuid}&page=1&limit=20`,
              { method: 'GET', skipAuthRedirect: true }
            )
            const catProds =
              catProdRes?.items || catProdRes?.data?.items || catProdRes?.data || []
            if (Array.isArray(catProds)) {
              for (const cp of catProds) {
                if (cp?.id && !collected.has(cp.id)) {
                  let detail = null
                  try {
                    const detailRes = await request(`/products/${cp.id}`, {
                      method: 'GET',
                      skipAuthRedirect: true,
                    })
                    detail = detailRes?.data || detailRes
                  } catch {
                    detail = null
                  }
                  collected.set(cp.id, {
                    ...cp,
                    ...(detail || {}),
                    categoryId: sc.id,
                    category_id: sc.id,
                    categoryName: sc.name,
                    category: { id: sc.id, name: sc.name },
                  })
                }
              }
            }
          } catch {
            // continue
          }
        }
        if (collected.size > 0) {
          items = Array.from(collected.values())
        }
      }
    } catch (finalErr) {
      console.warn('Backend product list API error:', finalErr?.message || finalErr)
      return sellerProductsState
    }
  }

  if (!Array.isArray(items)) {
    return sellerProductsState
  }

  const mapped = items.map((p) => {
    const displayPriceNum = Number(p.display_price ?? p.displayPrice ?? p.price ?? 0)
    const cached = typeof window !== 'undefined' ? getProductPricingCache(p.id) : null
    const comparePrice =
      cached?.compare_at_price ??
      cached?.compareAtPrice ??
      p.original_price ??
      p.compareAtPrice ??
      p.compare_at_price ??
      null
    const costPrice =
      cached?.cost_per_item ??
      cached?.costPerItem ??
      p.cost_per_item ??
      p.costPerItem ??
      null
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

    const translatedValidCachedCatName = validCachedCatName ? translateViToEn(validCachedCatName) : null

    if (!matchedStoreCat && translatedValidCachedCatName && storeCats.length > 0) {
      matchedStoreCat = storeCats.find(
        (c) => translateViToEn(c.name)?.trim().toLowerCase() === translatedValidCachedCatName.trim().toLowerCase()
      )
    }

    const translatedProdName = translateViToEn(p.name)

    // Match by product name keywords against seller's store categories when backend returned global root
    if (!matchedStoreCat && translatedProdName && storeCats.length > 0) {
      const prodNameLower = `${(p.name || '').toLowerCase()} ${translatedProdName.toLowerCase()}`
      let bestCat = null
      let bestScore = 0
      for (const sc of storeCats) {
        if (!sc.name) continue
        const scNameLower = translateViToEn(sc.name).toLowerCase()
        if (prodNameLower.includes(scNameLower) || scNameLower.includes(translatedProdName.toLowerCase())) {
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
      translatedValidCachedCatName ||
      (!isPlaceholderCat(p.category?.name) ? p.category.name : null) ||
      (!isPlaceholderCat(p.categoryName) ? p.categoryName : null) ||
      (typeof p.category === 'string' && !isPlaceholderCat(p.category) ? p.category : null) ||
      p.category?.name ||
      p.categoryName ||
      'Uncategorized'

    const catName = translateViToEn(rawCatName)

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
      name: translatedProdName,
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
      stock: p.stock ?? cached?.stock ?? 10,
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
    }
  })

  sellerProductsState = mapped
  return mapped
}

/**
 * Format and normalize product variant payload according to Catalog Service API Specification.
 */
export function formatVariantPayload(v) {
  if (!v || typeof v !== 'object') return null;

  const rawAttrs = Array.isArray(v.attributes) ? v.attributes : [];
  const attributes = rawAttrs
    .filter(
      (a) =>
        (a.attributeId || a.attribute_id) &&
        a.value !== undefined &&
        a.value !== null &&
        String(a.value).trim() !== '' &&
        String(a.value).trim().toLowerCase() !== 'none'
    )
    .map((a) => ({
      attributeId: a.attributeId || a.attribute_id,
      value: String(a.value).trim(),
    }));

  const priceVal = v.price !== undefined && v.price !== '' ? parseFloat(v.price) : 0;
  const stockVal =
    v.initialStock !== undefined && v.initialStock !== ''
      ? Number(v.initialStock)
      : v.quantity !== undefined && v.quantity !== ''
      ? Number(v.quantity)
      : v.stock !== undefined && v.stock !== ''
      ? Number(v.stock)
      : 0;

  return {
    sku: (v.sku || '').trim(),
    variantName: (v.variantName || v.variant_name || '').trim(),
    price: isNaN(priceVal) ? 0 : priceVal,
    status: v.status || 'ACTIVE',
    initialStock: isNaN(stockVal) ? 0 : stockVal,
    attributes,
  };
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
    images: (product.images || [])
      .filter((img) => img && (typeof img === 'string' || img.image_url || img.imageUrl || img.url))
      .map((img, idx) => ({
        imageUrl: typeof img === 'string' ? img : (img.imageUrl || img.image_url || img.url),
        isPrimary: Boolean(img.isPrimary ?? img.is_primary ?? (idx === 0)),
        sortOrder: Number(img.sortOrder ?? img.sort_order ?? idx),
      })),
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
        `Đã lưu bản nháp vào hệ thống nhưng chưa thể kích hoạt đăng bán: ${
          patchErr?.message || 'Lỗi publish'
        }`
      )
      err.status = patchErr.status || 500
      throw err
    }
  }

  if (backendResponse?.id) {
    saveProductPricingCache(backendResponse.id, {
      display_price: price,
      displayPrice: price,
      compare_at_price: product.compareAtPrice ?? product.compare_at_price ?? null,
      compareAtPrice: product.compareAtPrice ?? product.compare_at_price ?? null,
      cost_per_item: product.costPerItem ?? product.cost_per_item ?? null,
      costPerItem: product.costPerItem ?? product.cost_per_item ?? null,
      stock: product.stock,
      categoryId,
      category_id: categoryId,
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
  if (updates.images !== undefined) {
    payload.images = (updates.images || [])
      .filter((img) => img && (typeof img === 'string' || img.image_url || img.imageUrl || img.url))
      .map((img, idx) => ({
        imageUrl: typeof img === 'string' ? img : (img.imageUrl || img.image_url || img.url),
        isPrimary: Boolean(img.isPrimary ?? img.is_primary ?? (idx === 0)),
        sortOrder: Number(img.sortOrder ?? img.sort_order ?? idx),
      }))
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

  saveProductPricingCache(id, {
    display_price: updates.displayPrice ?? updates.display_price,
    displayPrice: updates.displayPrice ?? updates.display_price,
    compare_at_price: updates.compareAtPrice ?? updates.compare_at_price ?? null,
    compareAtPrice: updates.compareAtPrice ?? updates.compare_at_price ?? null,
    cost_per_item: updates.costPerItem ?? updates.cost_per_item ?? null,
    costPerItem: updates.costPerItem ?? updates.cost_per_item ?? null,
    stock: updates.stock,
    status: updates.status,
    condition: updates.condition,
    categoryId: updates.categoryId || updates.category_id,
    category_id: updates.categoryId || updates.category_id,
    category: updates.category || updates.categoryName,
    categoryName: updates.category || updates.categoryName,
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
export async function getProductVariants(productId, status = 'ALL') {
  if (!productId) throw new Error('Product ID is required');
  const query = status ? `?status=${encodeURIComponent(status)}` : '';
  const res = await request(`/products/${productId}/variants${query}`, {
    method: 'GET',
  });
  return res?.data || res || [];
}

/**
 * API 4: Cập nhật thông tin Variant (PATCH /api/v1/products/{productId}/variants/{variantId}).
 * Lưu ý: Không nhận stock/initialStock ở API này.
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
  if (updates.status !== undefined) {
    payload.status = updates.status;
  }
  if (updates.attributes !== undefined) {
    payload.attributes = (updates.attributes || [])
      .filter(
        (a) =>
          (a.attributeId || a.attribute_id) &&
          a.value !== undefined &&
          a.value !== null &&
          String(a.value).trim() !== '' &&
          String(a.value).trim().toLowerCase() !== 'none'
      )
      .map((a) => ({
        attributeId: a.attributeId || a.attribute_id,
        value: String(a.value).trim(),
      }));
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
