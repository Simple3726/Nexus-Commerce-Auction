import { request } from './client'
import { formatVND } from '../utils/currency'

/**
 * Normalizes raw auction objects from auction-service database / API into standard UI format.
 * Aligns with backend schema (both snake_case and camelCase):
 *   - id: UUID
 *   - product_name_snapshot / productNameSnapshot: String
 *   - image_url_snapshot / imageUrlSnapshot: String
 *   - starting_price / startingPrice: Number
 *   - current_price / currentPrice: Number
 *   - bid_count / bidCount: Number
 *   - start_time / startTime: ISO String
 *   - end_time / endTime: ISO String
 *   - status: 'SCHEDULED' | 'ACTIVE' | 'ENDED' | 'SETTLED' | 'CANCELLED'
 */
export function normalizeAdminAuction(raw) {
  if (!raw) return null

  const id = raw.id || `auc-${Date.now()}`
  const rawStatus = String(raw.rawStatus || raw.status || 'SCHEDULED').toUpperCase()
  const startTimeRaw = raw.start_time ?? raw.startTime ?? null
  const endTimeRaw = raw.end_time ?? raw.endTime ?? null

  // Map backend status to UI normalized statuses with Vietnamese labels
  let status = 'upcoming'
  let statusLabel = 'SẮP DIỄN RA'
  let timeIcon = 'schedule'
  let timeIconColor = 'text-blue-600'

  if (rawStatus === 'CANCELLED' || rawStatus === 'FAILED') {
    status = 'cancelled'
    statusLabel = 'ĐÃ HỦY'
    timeIcon = 'cancel'
    timeIconColor = 'text-red-600'
  } else if (
    rawStatus === 'ENDED' ||
    rawStatus === 'SETTLED' ||
    rawStatus === 'COMPLETED' ||
    rawStatus === 'UNPAID' ||
    rawStatus === 'EXPIRED'
  ) {
    status = 'ended'
    statusLabel = 'ĐÃ KẾT THÚC'
    timeIcon = 'event_available'
    timeIconColor = 'text-gray-500'
  } else if (rawStatus === 'ACTIVE' || rawStatus === 'LIVE' || rawStatus === 'RUNNING') {
    status = 'live'
    statusLabel = 'ĐANG DIỄN RA'
    timeIcon = 'timer'
    timeIconColor = 'text-amber-600'
  }

  const startingPrice = Number(raw.starting_price ?? raw.startingPrice ?? raw.startPrice ?? 0)
  const currentBid = Number(
    raw.current_price ?? raw.currentPrice ?? raw.currentBid ?? startingPrice ?? 0
  )
  const reservePrice = Number(raw.reserve_price ?? raw.reservePrice ?? 0)
  const bidCount = Number(raw.bid_count ?? raw.bidCount ?? raw.totalBids ?? 0)

  // Compute time countdown or date range
  let timeStatus = raw.timeStatus
  if (!timeStatus) {
    if (status === 'live' && endTimeRaw) {
      const remainingMs = new Date(endTimeRaw).getTime() - Date.now()
      if (remainingMs > 0) {
        const hours = Math.floor(remainingMs / (1000 * 60 * 60))
        const mins = Math.floor((remainingMs % (1000 * 60 * 60)) / (1000 * 60))
        timeStatus = `Còn ${hours}g ${mins}p`
      } else {
        timeStatus = 'Sắp đóng phiên'
      }
    } else if (status === 'upcoming' && startTimeRaw) {
      const startMs = new Date(startTimeRaw).getTime() - Date.now()
      if (startMs > 86400000) {
        const days = Math.floor(startMs / (1000 * 60 * 60 * 24))
        timeStatus = `Mở sau ${days} ngày`
      } else if (startMs > 0) {
        const hours = Math.floor(startMs / (1000 * 60 * 60))
        const mins = Math.floor((startMs % (1000 * 60 * 60)) / (1000 * 60))
        timeStatus = `Mở sau ${hours}g ${mins}p`
      } else {
        timeStatus = 'Sắp diễn ra'
      }
    } else {
      timeStatus = statusLabel
    }
  }

  let dateRange = raw.dateRange
  if (!dateRange && (startTimeRaw || endTimeRaw)) {
    const s = startTimeRaw
      ? new Date(startTimeRaw).toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' })
      : 'TBD'
    const e = endTimeRaw
      ? new Date(endTimeRaw).toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' })
      : 'TBD'
    dateRange = `${s} → ${e}`
  }

  const skuCodeRaw = raw.skuCode || raw.sku_code || raw.sku || null
  const skuCode = skuCodeRaw && String(skuCodeRaw).trim() ? String(skuCodeRaw).trim() : null
  const skuIdFallback = raw.sku_id || raw.skuId
  const skuDisplay = skuCode
    ? skuCode
    : skuIdFallback
      ? `SKU-${String(skuIdFallback).slice(0, 6).toUpperCase()}`
      : 'SKU-GEN'

  const sellerIdSource = raw.seller_id || raw.sellerId
  const productNameSnapshot =
    raw.productNameSnapshot ||
    raw.product_name_snapshot ||
    raw.productName ||
    raw.product_name ||
    raw.title ||
    raw.name ||
    null
  const imageUrlSnapshot =
    raw.imageUrlSnapshot ||
    raw.image_url_snapshot ||
    raw.imageUrl ||
    raw.image_url ||
    raw.image ||
    raw.thumbnailUrl ||
    null
  const sellerName =
    raw.sellerName ||
    raw.seller_name ||
    raw.storeName ||
    raw.store_name ||
    raw.shopName ||
    raw.shop_name ||
    raw.seller?.name ||
    null

  return {
    id,
    code: raw.code || `#AUC-${String(id).slice(0, 4).toUpperCase()}`,
    sku: skuDisplay,
    skuCode,
    title: productNameSnapshot || 'Lô đấu giá chưa đặt tên',
    productNameSnapshot,
    image: imageUrlSnapshot || '/placeholder-product.svg',
    imageUrlSnapshot,
    category: raw.category || raw.categoryName || 'Danh mục đấu giá',
    sellerName,
    seller: raw.seller
      ? {
          ...raw.seller,
          name: raw.seller.name || sellerName || 'Đối tác gian hàng',
        }
      : {
          name: sellerName || 'Đối tác gian hàng',
          id: sellerIdSource ? `#USR-${String(sellerIdSource).slice(0, 6)}` : null,
          badge: null,
          score: null,
        },
    currentBid,
    currentBidFormatted: formatVND(currentBid) || '0 đ',
    bidCount,
    startPriceFormatted: formatVND(startingPrice) || '0 đ',
    startingPrice,
    reservePrice: reservePrice > 0 ? reservePrice : null,
    bidIncrement: Number(raw.bid_increment ?? raw.bidIncrement ?? 0) || null,
    buyNowPrice: Number(raw.buy_now_price ?? raw.buyNowPrice ?? 0) || null,
    reserveStatus:
      raw.reserveStatus ||
      (reservePrice > 0 ? `Giá sàn ${formatVND(reservePrice)}` : 'Không đặt giá sàn'),
    reserveMet:
      raw.reserveMet !== undefined
        ? Boolean(raw.reserveMet)
        : reservePrice > 0
          ? currentBid >= reservePrice
          : true,
    startTime: startTimeRaw,
    endTime: endTimeRaw,
    timeStatus,
    timeLeft: raw.timeLeft || timeStatus,
    timeIcon,
    timeIconColor,
    dateRange: dateRange || 'Đã lên lịch',
    status,
    rawStatus,
    statusLabel,
    cancelReason:
      raw.cancel_reason ??
      raw.cancelReason ??
      raw.cancellation_reason ??
      raw.cancellationReason ??
      null,
    cancellationReason:
      raw.cancellation_reason ??
      raw.cancellationReason ??
      raw.cancel_reason ??
      raw.cancelReason ??
      null,
    winner: raw.winner ?? raw.winnerName ?? raw.winner_name ?? null,
    slug: raw.slug ?? null,
    visibility: raw.visibility ?? null,
    bidHistory: Array.isArray(raw.bidHistory) ? raw.bidHistory : [],
    isNoReserve: Boolean(raw.isNoReserve ?? !(reservePrice > 0)),
  }
}

export function isActiveAdminAuction(auction) {
  if (!auction) return false
  const raw = String(auction.rawStatus || '').toUpperCase()
  if (raw) {
    return raw === 'ACTIVE' || raw === 'LIVE' || raw === 'RUNNING'
  }
  const st = String(auction.status || '').toUpperCase()
  return st === 'LIVE' || st === 'ACTIVE' || st === 'RUNNING'
}

export function getAdminAuctionSummary(auctions = []) {
  const list = Array.isArray(auctions) ? auctions : []
  const backendSummary = list.meta?.summary || null

  const fallbackActiveCount = list.filter(isActiveAdminAuction).length
  const fallbackScheduledCount = list.filter((a) => {
    const raw = String(a?.rawStatus || '').toUpperCase()
    if (raw) return raw === 'SCHEDULED' || raw === 'UPCOMING'
    const st = String(a?.status || '').toLowerCase()
    return st === 'upcoming' || st === 'scheduled'
  }).length
  const fallbackCancelledCount = list.filter((a) => {
    const raw = String(a?.rawStatus || '').toUpperCase()
    if (raw) return raw === 'CANCELLED' || raw === 'FAILED'
    return String(a?.status || '').toLowerCase() === 'cancelled'
  }).length
  const fallbackEndedCount = list.filter((a) => {
    const raw = String(a?.rawStatus || '').toUpperCase()
    if (raw) {
      return ['ENDED', 'SETTLED', 'COMPLETED', 'UNPAID', 'EXPIRED'].includes(raw)
    }
    return String(a?.status || '').toLowerCase() === 'ended'
  }).length
  const fallbackActiveVolume = list
    .filter(isActiveAdminAuction)
    .reduce((sum, a) => sum + Number(a?.currentBid ?? a?.currentPrice ?? 0), 0)
  const fallbackTotalVolume = list.reduce(
    (sum, a) => sum + Number(a?.currentBid ?? a?.currentPrice ?? 0),
    0
  )

  if (!backendSummary) {
    return {
      totalAuctions: list.length,
      activeCount: fallbackActiveCount,
      scheduledCount: fallbackScheduledCount,
      endedCount: fallbackEndedCount,
      cancelledCount: fallbackCancelledCount,
      activeVolume: fallbackActiveVolume,
      totalVolume: fallbackTotalVolume,
    }
  }

  const activeCount = Number(
    backendSummary.activeCount ?? backendSummary.active_count ?? fallbackActiveCount
  )
  const scheduledCount = Number(
    backendSummary.scheduledCount ?? backendSummary.scheduled_count ?? fallbackScheduledCount
  )
  const endedCount = Number(
    backendSummary.endedCount ?? backendSummary.ended_count ?? fallbackEndedCount
  )
  const cancelledCount = Number(
    backendSummary.cancelledCount ?? backendSummary.cancelled_count ?? fallbackCancelledCount
  )
  const totalAuctions = Number(
    backendSummary.totalAuctions ?? backendSummary.total_auctions ?? list.length
  )
  const activeVolume = Number(
    backendSummary.activeVolume ?? backendSummary.active_volume ?? fallbackActiveVolume
  )

  return {
    totalAuctions,
    activeCount,
    scheduledCount,
    endedCount,
    cancelledCount,
    activeVolume,
    totalVolume: activeVolume || fallbackTotalVolume,
  }
}

/**
 * Fetch all admin auctions directly from auction-service backend.
 * Endpoints: GET /api/v1/admin/auctions
 */
export async function fetchAdminAuctions(params = {}) {
  const query = new URLSearchParams()
  if (params && params.page !== undefined) query.set('page', String(params.page))
  if (params && params.size !== undefined) query.set('size', String(params.size))
  if (params && params.status) query.set('status', String(params.status))
  if (params && params.keyword) query.set('keyword', String(params.keyword))
  const qs = query.toString()
  const path = qs ? `/admin/auctions?${qs}` : '/admin/auctions'

  const res = await request(path, {
    method: 'GET',
  })

  const pageData = res?.data && !Array.isArray(res.data) ? res.data : res
  const list = Array.isArray(res)
    ? res
    : res?.items || res?.data?.items || (Array.isArray(res?.data) ? res.data : [])

  const normalized = Array.isArray(list) ? list.map(normalizeAdminAuction).filter(Boolean) : []
  const summary = pageData?.summary || res?.summary || null
  const pagination =
    pageData && !Array.isArray(pageData)
      ? {
          page: pageData.page ?? 1,
          size: pageData.size ?? normalized.length,
          totalElements: pageData.totalElements ?? pageData.total_elements ?? normalized.length,
          totalPages: pageData.totalPages ?? pageData.total_pages ?? 1,
          hasNext: Boolean(pageData.hasNext ?? pageData.has_next ?? false),
        }
      : null

  Object.defineProperty(normalized, 'meta', {
    value: { summary, pagination },
    enumerable: false,
    configurable: true,
  })

  return normalized
}

/**
 * Create a new auction in auction-service.
 * Endpoints: POST /api/v1/admin/auctions
 */
export async function createAdminAuction(payload) {
  const res = await request('/admin/auctions', {
    method: 'POST',
    body: JSON.stringify(payload),
  })

  return res?.data ? normalizeAdminAuction(res.data) : normalizeAdminAuction(res)
}

/**
 * Cancel an auction lot (admin force cancel).
 * Endpoints: POST /api/v1/admin/auctions/{id}/cancel
 */
export async function cancelAdminAuction(id, reason = '') {
  return request(`/admin/auctions/${id}/cancel`, {
    method: 'POST',
    body: JSON.stringify({ reason }),
  })
}

export function fetchAdminAuctionDossier(id, { section = '', page, type, signal } = {}) {
  const suffix = section ? `/${section}` : ''
  return request(`/admin/auctions/${encodeURIComponent(id)}${suffix}`, {
    params: { page, type }, signal, noCache: true,
  })
}

export function fetchAdminAuctionWalletEntries(id, signal) {
  return request(`/admin/auction-wallet/${encodeURIComponent(id)}`, { signal, noCache: true })
}

export function fetchAdminAuctionOrderReference(id, signal) {
  return request(`/admin/orders/by-auction/${encodeURIComponent(id)}`, { signal, noCache: true })
}

export function fetchAdminAuctionIncidents(id, signal) {
  return request(`/admin/tickets/auction-incidents/${encodeURIComponent(id)}`, { signal, noCache: true })
}

export function reportAdminAuctionIncident(id, payload) {
  return request(`/admin/tickets/auction-incidents/${encodeURIComponent(id)}`, {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

