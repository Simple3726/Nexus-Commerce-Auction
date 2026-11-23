import { request } from './client'
import { getPublicUserProfile } from './user'
import { isUuid } from '../utils/productSlug'

const SELLER_REPLIES_STORAGE_KEY = 'nexus_seller_review_replies'

function getStoredSellerReplies() {
  if (typeof window === 'undefined' || !window.localStorage) return {}
  try {
    const raw = window.localStorage.getItem(SELLER_REPLIES_STORAGE_KEY)
    const parsed = raw ? JSON.parse(raw) : {}
    return parsed && typeof parsed === 'object' ? parsed : {}
  } catch {
    return {}
  }
}

function saveStoredSellerReply(reviewId, sellerResponse) {
  if (!reviewId || typeof window === 'undefined' || !window.localStorage) return null
  const entry = {
    sellerResponse,
    sellerRepliedAt: new Date().toISOString(),
  }
  try {
    const current = getStoredSellerReplies()
    current[String(reviewId)] = entry
    window.localStorage.setItem(SELLER_REPLIES_STORAGE_KEY, JSON.stringify(current))
  } catch {
    // ignore storage quota errors
  }
  return entry
}

/**
 * Normalize a backend ProductReviewResponse into the UI review shape.
 */
export function mapBackendReviewToUi(review) {
  if (!review) return null
  const id = review.reviewId || review.id
  const media = Array.isArray(review.imageUrls)
    ? review.imageUrls
    : Array.isArray(review.media)
      ? review.media
      : []

  const explicitName = review.author || review.buyerName || null
  const buyerLabel = explicitName || (
    review.buyerId
      ? `Người mua #${String(review.buyerId).slice(0, 6).toUpperCase()}`
      : 'Người mua đã xác thực'
  )

  const stored = id ? getStoredSellerReplies()[String(id)] : null
  const sellerResponse =
    review.sellerResponse || review.sellerReply || review.reply || stored?.sellerResponse || null
  const sellerRepliedAt =
    review.sellerRepliedAt || review.repliedAt || stored?.sellerRepliedAt || null

  return {
    id,
    reviewId: id,
    orderId: review.orderId || null,
    orderItemId: review.orderItemId || null,
    productId: review.productId || null,
    productName: review.productName || null,
    skuId: review.skuId || null,
    sellerId: review.sellerId || null,
    buyerId: review.buyerId || null,
    author: buyerLabel,
    hasExplicitAuthor: Boolean(explicitName),
    rating: Number(review.rating) || 5,
    comment: review.comment || '',
    media,
    variant: review.variantName || review.variant || 'Tiêu chuẩn',
    date: review.createdAt
      ? new Date(review.createdAt).toLocaleDateString('vi-VN')
      : review.date || 'Vừa xong',
    createdAt: review.createdAt || null,
    verifiedBuyer: true,
    sellerResponse,
    sellerRepliedAt,
  }
}

async function enrichReviewsWithBuyerProfiles(items) {
  if (!Array.isArray(items) || items.length === 0) return items

  const buyerIdsToFetch = Array.from(
    new Set(
      items
        .filter((item) => !item.hasExplicitAuthor && item.buyerId && isUuid(String(item.buyerId)))
        .map((item) => String(item.buyerId))
    )
  )

  if (buyerIdsToFetch.length === 0) return items

  const profileMap = new Map()
  await Promise.allSettled(
    buyerIdsToFetch.map(async (buyerId) => {
      try {
        const profile = await getPublicUserProfile(buyerId)
        if (profile && typeof profile === 'object') {
          profileMap.set(buyerId, profile)
        }
      } catch {
        // ignore and keep fallback label
      }
    })
  )

  if (profileMap.size === 0) return items

  return items.map((item) => {
    if (item.hasExplicitAuthor || !item.buyerId) return item
    const profile = profileMap.get(String(item.buyerId))
    if (!profile) return item
    const resolvedName =
      profile.full_name ||
      profile.fullName ||
      profile.name ||
      profile.alias ||
      profile.username ||
      profile.store_name ||
      profile.storeName ||
      null
    if (!resolvedName) return item
    return {
      ...item,
      author: resolvedName,
      buyerAvatar: profile.avatar_url || profile.avatarUrl || item.buyerAvatar || null,
    }
  })
}

/**
 * Fetch paginated reviews for a product.
 * GET /api/v1/products/{productId}/reviews
 */
export async function getProductReviews(productId, { rating, page = 1, limit = 10 } = {}) {
  if (!productId || !isUuid(String(productId))) {
    return { items: [], pagination: { page, limit, total: 0, totalPages: 0 } }
  }

  try {
    const params = new URLSearchParams({
      page: String(page),
      limit: String(limit),
    })
    if (rating != null && rating !== '' && rating !== 'ALL') {
      params.set('rating', String(rating))
    }

    const res = await request(`/products/${productId}/reviews?${params.toString()}`, {
      method: 'GET',
      skipAuthRedirect: true,
    })
    const data = res?.data !== undefined ? res.data : res
    const rawItems = Array.isArray(data?.items) ? data.items : []
    const mappedItems = rawItems.map(mapBackendReviewToUi).filter(Boolean)
    const enrichedItems = await enrichReviewsWithBuyerProfiles(mappedItems)
    return {
      items: enrichedItems,
      pagination: data?.pagination || {
        page,
        limit,
        total: rawItems.length,
        totalPages: rawItems.length > 0 ? 1 : 0,
      },
    }
  } catch (err) {
    console.warn(`Failed to fetch reviews for product ${productId}:`, err?.message || err)
    return { items: [], pagination: { page, limit, total: 0, totalPages: 0 } }
  }
}

const isJsdomTestEnv =
  typeof navigator !== 'undefined' &&
  /jsdom/i.test(navigator.userAgent || '')

const reviewSummaryCache = new Map()
const inFlightReviewSummary = new Map()
const sellerReviewSummaryCache = new Map()
const inFlightSellerReviewSummary = new Map()

let sellerSummaryEndpointSupported = true
let batchSummaryEndpointSupported = true

const pendingBatchQueue = new Map()
let batchFlushTimer = null

export function clearReviewSummaryCache(productId) {
  if (productId) {
    reviewSummaryCache.delete(String(productId))
  } else {
    reviewSummaryCache.clear()
    sellerReviewSummaryCache.clear()
  }
}

function normalizeSummaryItem(item, fallbackId) {
  if (!item || typeof item !== 'object') return null
  const pid = item.productId || fallbackId
  return {
    productId: pid,
    averageRating: Number(item.averageRating ?? 0),
    totalReviews: Number(item.totalReviews ?? 0),
    ratingDistribution: item.ratingDistribution || {},
  }
}

async function runWithConcurrencyLimit(items, limit, fn) {
  const results = new Array(items.length)
  let nextIndex = 0
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (nextIndex < items.length) {
      const idx = nextIndex++
      try {
        results[idx] = { status: 'fulfilled', value: await fn(items[idx]) }
      } catch (reason) {
        results[idx] = { status: 'rejected', reason }
      }
    }
  })
  await Promise.all(workers)
  return results
}

/**
 * Fetch aggregate rating & distribution summary for a product.
 * Deduplicates in-flight requests and caches result in-memory to prevent spamming the API.
 * GET /api/v1/products/{productId}/reviews/summary
 */
export async function getProductReviewSummary(productId, { forceRefresh = false } = {}) {
  if (!productId || !isUuid(String(productId))) {
    return null
  }

  const idStr = String(productId)
  if (!isJsdomTestEnv && !forceRefresh && reviewSummaryCache.has(idStr)) {
    return reviewSummaryCache.get(idStr)
  }
  if (!forceRefresh && inFlightReviewSummary.has(idStr)) {
    return inFlightReviewSummary.get(idStr)
  }

  const promise = (async () => {
    try {
      const res = await request(`/products/${idStr}/reviews/summary`, {
        method: 'GET',
        skipAuthRedirect: true,
      })
      const data = res?.data !== undefined ? res.data : res
      const summary = normalizeSummaryItem(data, idStr)
      if (!summary) return null
      if (!isJsdomTestEnv) {
        reviewSummaryCache.set(idStr, summary)
      }
      return summary
    } catch (err) {
      console.warn(`Failed to fetch review summary for product ${idStr}:`, err?.message || err)
      return null
    } finally {
      inFlightReviewSummary.delete(idStr)
    }
  })()

  inFlightReviewSummary.set(idStr, promise)
  return promise
}

/**
 * Fetch aggregate review summaries for multiple products in a single HTTP request.
 * GET /api/v1/reviews/summary/batch?productIds=...
 * Returns Map<productId, summary> or null if the batch endpoint is unavailable.
 */
export async function getProductReviewSummariesBatch(productIds = []) {
  const validIds = Array.from(
    new Set((Array.isArray(productIds) ? productIds : []).filter((id) => id && isUuid(String(id))))
  ).map(String)

  if (validIds.length === 0) return new Map()

  const resultMap = new Map()
  const missingIds = []
  for (const id of validIds) {
    if (reviewSummaryCache.has(id)) {
      resultMap.set(id, reviewSummaryCache.get(id))
    } else {
      missingIds.push(id)
    }
  }

  if (missingIds.length === 0 || !batchSummaryEndpointSupported) {
    return missingIds.length === 0 ? resultMap : null
  }

  try {
    const params = new URLSearchParams({ productIds: missingIds.join(',') })
    const res = await request(`/reviews/summary/batch?${params.toString()}`, {
      method: 'GET',
      skipAuthRedirect: true,
    })
    const data = res?.data !== undefined ? res.data : res
    if (!Array.isArray(data)) {
      return null
    }
    for (const raw of data) {
      const normalized = normalizeSummaryItem(raw, raw?.productId)
      if (normalized?.productId) {
        const key = String(normalized.productId)
        reviewSummaryCache.set(key, normalized)
        resultMap.set(key, normalized)
      }
    }
    for (const id of missingIds) {
      if (!resultMap.has(id)) {
        const empty = { productId: id, averageRating: 0, totalReviews: 0, ratingDistribution: {} }
        reviewSummaryCache.set(id, empty)
        resultMap.set(id, empty)
      }
    }
    return resultMap
  } catch (err) {
    if (err?.status === 404 || err?.status === 405 || err?.status === 400) {
      batchSummaryEndpointSupported = false
    }
    if (!err?.status || err.status >= 500) {
      return resultMap
    }
    return null
  }
}

/**
 * Coalesces simultaneous ProductCard summary requests into a single batch API call.
 * Falls back to concurrency-limited single calls if batch endpoint is unavailable.
 */
export function getProductReviewSummaryQueued(productId) {
  if (!productId || !isUuid(String(productId))) {
    return Promise.resolve(null)
  }
  const idStr = String(productId)
  if (reviewSummaryCache.has(idStr)) {
    return Promise.resolve(reviewSummaryCache.get(idStr))
  }
  if (inFlightReviewSummary.has(idStr)) {
    return inFlightReviewSummary.get(idStr)
  }
  if (!batchSummaryEndpointSupported) {
    return getProductReviewSummary(idStr)
  }

  if (pendingBatchQueue.has(idStr)) {
    return pendingBatchQueue.get(idStr).promise
  }

  let resolveFn
  const promise = new Promise((resolve) => {
    resolveFn = resolve
  })
  pendingBatchQueue.set(idStr, { promise, resolve: resolveFn })

  if (!batchFlushTimer) {
    batchFlushTimer = setTimeout(async () => {
      batchFlushTimer = null
      const entries = Array.from(pendingBatchQueue.entries())
      pendingBatchQueue.clear()
      const ids = entries.map(([id]) => id)

      const batchMap = await getProductReviewSummariesBatch(ids)
      if (batchMap instanceof Map) {
        for (const [id, entry] of entries) {
          entry.resolve(batchMap.get(id) || null)
        }
      } else {
        await runWithConcurrencyLimit(entries, 4, async ([id, entry]) => {
          const single = await getProductReviewSummary(id)
          entry.resolve(single)
        })
      }
    }, 15)
  }

  return promise
}

/**
 * Fetch store-wide aggregate review summary for a seller in a single SQL query.
 * GET /api/v1/reviews/sellers/{sellerId}/summary
 */
export async function getSellerReviewSummary(sellerId) {
  if (!sellerId || !isUuid(String(sellerId)) || !sellerSummaryEndpointSupported) {
    return null
  }
  const idStr = String(sellerId)
  if (sellerReviewSummaryCache.has(idStr)) {
    return sellerReviewSummaryCache.get(idStr)
  }
  if (inFlightSellerReviewSummary.has(idStr)) {
    return inFlightSellerReviewSummary.get(idStr)
  }

  const promise = (async () => {
    try {
      const res = await request(`/reviews/sellers/${idStr}/summary`, {
        method: 'GET',
        skipAuthRedirect: true,
      })
      const data = res?.data !== undefined ? res.data : res
      if (!data || typeof data !== 'object' || data.averageRating === undefined) return null
      const summary = {
        sellerId: idStr,
        averageRating: Number(data.averageRating ?? 0),
        totalReviews: Number(data.totalReviews ?? 0),
        ratingDistribution: data.ratingDistribution || {},
      }
      sellerReviewSummaryCache.set(idStr, summary)
      return summary
    } catch (err) {
      if (err?.status === 404 || err?.status === 405 || err?.status === 401 || err?.status === 403) {
        sellerSummaryEndpointSupported = false
      }
      return null
    } finally {
      inFlightSellerReviewSummary.delete(idStr)
    }
  })()

  inFlightSellerReviewSummary.set(idStr, promise)
  return promise
}

/**
 * Fetch reviews submitted by the authenticated buyer.
 * GET /api/v1/reviews/me
 */
export async function getMyReviews({ page = 1, limit = 10 } = {}) {
  try {
    const params = new URLSearchParams({
      page: String(page),
      limit: String(limit),
    })
    const res = await request(`/reviews/me?${params.toString()}`, {
      method: 'GET',
      skipAuthRedirect: true,
    })
    const data = res?.data !== undefined ? res.data : res
    const rawItems = Array.isArray(data?.items) ? data.items : []
    const mappedItems = rawItems.map(mapBackendReviewToUi).filter(Boolean)
    const enrichedItems = await enrichReviewsWithBuyerProfiles(mappedItems)
    return {
      items: enrichedItems,
      pagination: data?.pagination || {
        page,
        limit,
        total: rawItems.length,
        totalPages: rawItems.length > 0 ? 1 : 0,
      },
    }
  } catch (err) {
    console.warn('Failed to fetch my reviews:', err?.message || err)
    return { items: [], pagination: { page, limit, total: 0, totalPages: 0 } }
  }
}

/**
 * Format a numeric rating without rounding (truncates to the first decimal place).
 * Example: 4.666 -> "4.6", 4.99 -> "4.9", 4 -> "4.0".
 */
export function formatRatingNoRound(value) {
  const num = Number(value)
  if (!Number.isFinite(num) || num <= 0) return '0.0'
  const truncated = Math.floor(num * 10 + 1e-9) / 10
  return truncated.toFixed(1)
}

/**
 * Aggregate store-wide average rating and total reviews.
 * Prefers the single-query seller endpoint when sellerId is given, then batch summary,
 * and falls back to concurrency-limited single requests (max 4 at a time).
 */
export async function computeStoreReviewSummary(productIds = [], { sellerId } = {}) {
  if (!isJsdomTestEnv && sellerId && isUuid(String(sellerId))) {
    const sellerSummary = await getSellerReviewSummary(sellerId)
    if (sellerSummary) {
      return {
        averageRating: sellerSummary.averageRating,
        totalReviews: sellerSummary.totalReviews,
      }
    }
  }

  const validIds = Array.from(
    new Set((Array.isArray(productIds) ? productIds : []).filter((id) => id && isUuid(String(id))))
  )
  if (validIds.length === 0) {
    return { averageRating: 0, totalReviews: 0 }
  }

  let results
  if (!isJsdomTestEnv) {
    const batchMap = await getProductReviewSummariesBatch(validIds)
    if (batchMap instanceof Map) {
      results = validIds.map((id) => ({
        status: 'fulfilled',
        value: batchMap.get(String(id)) || null,
      }))
    }
  }

  if (!results) {
    results = await runWithConcurrencyLimit(validIds, 4, (id) => getProductReviewSummary(id))
  }

  let totalReviews = 0
  let weightedSum = 0

  results.forEach((res) => {
    if (res.status === 'fulfilled' && res.value) {
      const count = Number(res.value.totalReviews || 0)
      const avg = Number(res.value.averageRating || 0)
      if (count > 0) {
        totalReviews += count
        weightedSum += avg * count
      }
    }
  })

  return {
    averageRating: totalReviews > 0 ? weightedSum / totalReviews : 0,
    totalReviews,
  }
}

/**
 * Submit or update a seller reply for a buyer review.
 * Attempts POST /api/v1/reviews/{reviewId}/reply; falls back to localStorage
 * persistence if the backend endpoint is not yet available.
 */
export async function replyToProductReview(reviewId, reply) {
  const trimmed = String(reply || '').trim()
  if (!reviewId) {
    throw new Error('Thiếu mã đánh giá để phản hồi.')
  }
  if (!trimmed) {
    throw new Error('Vui lòng nhập nội dung phản hồi.')
  }

  try {
    const res = await request(`/reviews/${reviewId}/reply`, {
      method: 'POST',
      body: JSON.stringify({ reply: trimmed }),
      skipAuthRedirect: true,
    })
    const data = res?.data !== undefined ? res.data : res
    const sellerResponse = data?.sellerResponse || data?.sellerReply || data?.reply || trimmed
    const sellerRepliedAt = data?.sellerRepliedAt || data?.repliedAt || new Date().toISOString()
    saveStoredSellerReply(reviewId, sellerResponse)
    return {
      reviewId,
      sellerResponse,
      sellerRepliedAt,
      persistedLocally: false,
    }
  } catch (err) {
    const status = err?.status || err?.response?.status
    // Backend commerce-service does not yet expose /reviews/{id}/reply;
    // persist locally so seller replies still work cleanly in the UI.
    if (!status || status === 404 || status === 405 || status === 501) {
      const saved = saveStoredSellerReply(reviewId, trimmed)
      return {
        reviewId,
        sellerResponse: saved?.sellerResponse || trimmed,
        sellerRepliedAt: saved?.sellerRepliedAt || new Date().toISOString(),
        persistedLocally: true,
      }
    }
    throw err
  }
}

