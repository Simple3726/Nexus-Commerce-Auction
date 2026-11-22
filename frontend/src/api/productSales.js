import { request } from './client'
import { isUuid } from '../utils/productSlug'

const salesStatsCache = new Map()
const inFlightSalesStats = new Map()
const MAX_BATCH_SIZE = 100

let batchSalesEndpointSupported = true
let queuedIds = new Set()
let queuedResolvers = new Map()
let queueFlushTimer = null

const isJsdomTestEnv =
  typeof navigator !== 'undefined' && /jsdom/i.test(navigator.userAgent || '')

export function clearProductSalesStatsCache(productId) {
  if (productId) {
    salesStatsCache.delete(String(productId))
  } else {
    salesStatsCache.clear()
    batchSalesEndpointSupported = true
  }
}

export function getCachedProductSalesStats(productId) {
  if (!productId) return null
  return salesStatsCache.get(String(productId)) || null
}

function normalizeSalesItem(item, fallbackId) {
  if (!item || typeof item !== 'object') return null
  const pid = item.productId || item.product_id || fallbackId
  if (!pid) return null
  return {
    productId: String(pid),
    buyerCount: Math.max(0, Number(item.buyerCount ?? item.buyer_count ?? 0)),
    soldQuantity: Math.max(0, Number(item.soldQuantity ?? item.sold_quantity ?? 0)),
  }
}

/**
 * Fetch aggregate sales stats (soldQuantity & buyerCount) for multiple products in a single request.
 * GET /api/v1/orders/product-sales/batch?productIds=...
 * Returns Map<productId, { productId, buyerCount, soldQuantity }> or null if unavailable.
 */
export async function getProductSalesStatsBatch(productIds = []) {
  const validIds = Array.from(
    new Set((Array.isArray(productIds) ? productIds : []).filter((id) => id && isUuid(String(id))))
  ).map(String)

  if (validIds.length === 0) return new Map()

  const resultMap = new Map()
  const missingIds = []
  for (const id of validIds) {
    if (!isJsdomTestEnv && salesStatsCache.has(id)) {
      resultMap.set(id, salesStatsCache.get(id))
    } else {
      missingIds.push(id)
    }
  }

  if (missingIds.length === 0) {
    return resultMap
  }
  if (!batchSalesEndpointSupported) {
    return null
  }

  try {
    for (let i = 0; i < missingIds.length; i += MAX_BATCH_SIZE) {
      const chunk = missingIds.slice(i, i + MAX_BATCH_SIZE)
      const params = new URLSearchParams({ productIds: chunk.join(',') })
      const res = await request(`/orders/product-sales/batch?${params.toString()}`, {
        method: 'GET',
        skipAuthRedirect: true,
      })
      const data = res?.data !== undefined ? res.data : res
      if (!Array.isArray(data)) {
        return null
      }
      for (const raw of data) {
        const normalized = normalizeSalesItem(raw, raw?.productId)
        if (normalized?.productId) {
          const key = normalized.productId
          if (!isJsdomTestEnv) {
            salesStatsCache.set(key, normalized)
          }
          resultMap.set(key, normalized)
        }
      }
      for (const id of chunk) {
        if (!resultMap.has(id)) {
          const empty = { productId: id, buyerCount: 0, soldQuantity: 0 }
          if (!isJsdomTestEnv) {
            salesStatsCache.set(id, empty)
          }
          resultMap.set(id, empty)
        }
      }
    }
    return resultMap
  } catch (err) {
    if (err?.status === 404 || err?.status === 405) {
      batchSalesEndpointSupported = false
    }
    return null
  }
}

/**
 * Coalesces simultaneous product sales stats requests into a single batch HTTP call.
 */
export function getProductSalesStatsQueued(productId) {
  if (!productId || !isUuid(String(productId))) {
    return Promise.resolve(null)
  }
  const idStr = String(productId)
  if (!isJsdomTestEnv && salesStatsCache.has(idStr)) {
    return Promise.resolve(salesStatsCache.get(idStr))
  }
  if (inFlightSalesStats.has(idStr)) {
    return inFlightSalesStats.get(idStr)
  }

  const promise = new Promise((resolve) => {
    queuedIds.add(idStr)
    const existing = queuedResolvers.get(idStr) || []
    existing.push(resolve)
    queuedResolvers.set(idStr, existing)

    if (!queueFlushTimer) {
      queueFlushTimer = setTimeout(async () => {
        const ids = Array.from(queuedIds)
        const resolversSnapshot = new Map(queuedResolvers)
        queuedIds = new Set()
        queuedResolvers = new Map()
        queueFlushTimer = null

        const batchMap = await getProductSalesStatsBatch(ids)
        for (const id of ids) {
          const stats = batchMap instanceof Map ? batchMap.get(id) || null : null
          inFlightSalesStats.delete(id)
          const resolvers = resolversSnapshot.get(id) || []
          resolvers.forEach((fn) => fn(stats))
        }
      }, 15)
    }
  })

  inFlightSalesStats.set(idStr, promise)
  return promise
}
