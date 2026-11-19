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

const reviewSummaryCache = new Map()
const inFlightReviewSummary = new Map()

export function clearReviewSummaryCache(productId) {
  if (productId) {
    reviewSummaryCache.delete(String(productId))
  } else {
    reviewSummaryCache.clear()
  }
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
  if (!forceRefresh && reviewSummaryCache.has(idStr)) {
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
      if (!data || typeof data !== 'object') return null

      const summary = {
        productId: data.productId || idStr,
        averageRating: Number(data.averageRating ?? 0),
        totalReviews: Number(data.totalReviews ?? 0),
        ratingDistribution: data.ratingDistribution || {},
      }
      reviewSummaryCache.set(idStr, summary)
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
 * Aggregate store-wide average rating and total reviews across a list of store product IDs.
 */
export async function computeStoreReviewSummary(productIds = []) {
  const validIds = Array.from(
    new Set((Array.isArray(productIds) ? productIds : []).filter((id) => id && isUuid(String(id))))
  )
  if (validIds.length === 0) {
    return { averageRating: 0, totalReviews: 0 }
  }

  const results = await Promise.allSettled(
    validIds.map((id) => getProductReviewSummary(id))
  )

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

