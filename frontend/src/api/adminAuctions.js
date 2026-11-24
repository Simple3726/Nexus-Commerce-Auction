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
  const rawStatus = String(raw.status || 'SCHEDULED').toUpperCase()
  const startTimeRaw = raw.start_time ?? raw.startTime ?? null
  const endTimeRaw = raw.end_time ?? raw.endTime ?? null
  const endMs = endTimeRaw ? new Date(endTimeRaw).getTime() : NaN
  const isPastEnd = Number.isFinite(endMs) && endMs <= Date.now()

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
    rawStatus === 'EXPIRED' ||
    isPastEnd
  ) {
    status = 'ended'
    statusLabel = 'ĐÃ KẾT THÚC'
    timeIcon = 'event_available'
    timeIconColor = 'text-gray-500'
  } else if (rawStatus === 'ACTIVE' || rawStatus === 'LIVE') {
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

  const skuSource = raw.sku || raw.skuCode || raw.sku_code || raw.sku_id || raw.skuId
  const sellerIdSource = raw.seller_id || raw.sellerId

  return {
    id,
    code: raw.code || `#AUC-${String(id).slice(0, 4).toUpperCase()}`,
    sku: skuSource
      ? String(skuSource).startsWith('SKU-')
        ? String(skuSource)
        : `SKU-${String(skuSource).slice(0, 6).toUpperCase()}`
      : 'SKU-GEN',
    title:
      raw.title ||
      raw.product_name_snapshot ||
      raw.productNameSnapshot ||
      raw.productName ||
      raw.name ||
      'Lô đấu giá chưa đặt tên',
    image:
      raw.image ||
      raw.image_url_snapshot ||
      raw.imageUrlSnapshot ||
      raw.imageUrl ||
      raw.thumbnailUrl ||
      'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?w=800&auto=format&fit=crop&q=60',
    category: raw.category || raw.categoryName || 'Danh mục đấu giá',
    seller: raw.seller || {
      name: raw.sellerName || raw.seller_name || raw.storeName || raw.store_name || 'Đối tác đã xác minh',
      id: sellerIdSource ? `#USR-${String(sellerIdSource).slice(0, 6)}` : '#USR-0001',
      badge: 'Đã xác minh',
      score: '99.0%',
    },
    currentBid,
    currentBidFormatted: formatVND(currentBid) || '0 đ',
    bidCount,
    startPriceFormatted: formatVND(startingPrice) || '0 đ',
    startingPrice,
    reserveStatus:
      raw.reserveStatus ||
      (reservePrice > 0 ? `Giá sàn ${formatVND(reservePrice)}` : 'Không đặt giá sàn'),
    reserveMet:
      raw.reserveMet !== undefined
        ? Boolean(raw.reserveMet)
        : reservePrice > 0
          ? currentBid >= reservePrice
          : true,
    timeStatus,
    timeIcon,
    timeIconColor,
    dateRange: dateRange || 'Đã lên lịch',
    status,
    statusLabel,
    bidHistory: Array.isArray(raw.bidHistory) ? raw.bidHistory : [],
    isNoReserve: Boolean(raw.isNoReserve ?? !(reservePrice > 0)),
  }
}

/**
 * Fetch all admin auctions directly from auction-service backend.
 * Endpoints: GET /api/v1/admin/auctions
 */
export async function fetchAdminAuctions() {
  const res = await request('/admin/auctions', {
    method: 'GET',
  })

  const list = Array.isArray(res)
    ? res
    : res?.items || res?.data?.items || (Array.isArray(res?.data) ? res.data : [])

  if (!Array.isArray(list)) {
    return []
  }

  return list.map(normalizeAdminAuction)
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
  try {
    return await request(`/admin/auctions/${id}/cancel`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    })
  } catch {
    return await request(`/auctions/${id}/cancel`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    })
  }
}

