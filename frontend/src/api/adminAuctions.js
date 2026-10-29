import { request } from './client'

/**
 * Normalizes raw auction objects from auction-service database / API into standard UI format.
 * Aligns with backend schema:
 *   - id: UUID
 *   - product_name_snapshot: String
 *   - image_url_snapshot: String
 *   - starting_price: Number
 *   - current_price: Number
 *   - bid_count: Number
 *   - start_time: ISO String
 *   - end_time: ISO String
 *   - status: 'SCHEDULED' | 'ACTIVE' | 'ENDED' | 'SETTLED' | 'CANCELLED'
 */
export function normalizeAdminAuction(raw) {
  if (!raw) return null

  const id = raw.id || `auc-${Date.now()}`
  const rawStatus = (raw.status || 'SCHEDULED').toUpperCase()

  // Map backend status to UI normalized statuses
  let status = 'upcoming'
  let statusLabel = 'UPCOMING'
  let timeIcon = 'schedule'
  let timeIconColor = 'text-blue-600'

  if (rawStatus === 'ACTIVE' || rawStatus === 'LIVE') {
    status = 'live'
    statusLabel = 'LIVE'
    timeIcon = 'timer'
    timeIconColor = 'text-amber-600'
  } else if (rawStatus === 'ENDED' || rawStatus === 'SETTLED') {
    status = 'ended'
    statusLabel = rawStatus
    timeIcon = 'event_available'
    timeIconColor = 'text-gray-500'
  } else if (rawStatus === 'CANCELLED' || rawStatus === 'FAILED') {
    status = 'cancelled'
    statusLabel = rawStatus
    timeIcon = 'cancel'
    timeIconColor = 'text-red-600'
  }

  const currentBid = Number(raw.current_price ?? raw.currentBid ?? raw.starting_price ?? 0)
  const startingPrice = Number(raw.starting_price ?? raw.startingPrice ?? raw.startPrice ?? 0)
  const bidCount = Number(raw.bid_count ?? raw.bidCount ?? 0)

  // Compute time countdown or date range
  let timeStatus = raw.timeStatus
  if (!timeStatus) {
    if (status === 'live' && raw.end_time) {
      const remainingMs = new Date(raw.end_time).getTime() - Date.now()
      if (remainingMs > 0) {
        const hours = Math.floor(remainingMs / (1000 * 60 * 60))
        const mins = Math.floor((remainingMs % (1000 * 60 * 60)) / (1000 * 60))
        timeStatus = `Ends in ${hours}h ${mins}m`
      } else {
        timeStatus = 'Closing soon'
      }
    } else if (status === 'upcoming' && raw.start_time) {
      const startMs = new Date(raw.start_time).getTime() - Date.now()
      if (startMs > 0) {
        const days = Math.floor(startMs / (1000 * 60 * 60 * 24))
        timeStatus = `Starts in ${days}d`
      } else {
        timeStatus = 'Starting soon'
      }
    } else {
      timeStatus = statusLabel
    }
  }

  let dateRange = raw.dateRange
  if (!dateRange && (raw.start_time || raw.end_time)) {
    const s = raw.start_time ? new Date(raw.start_time).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : 'TBD'
    const e = raw.end_time ? new Date(raw.end_time).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : 'TBD'
    dateRange = `${s} → ${e}`
  }

  return {
    id,
    code: raw.code || `#AUC-${String(id).slice(0, 4).toUpperCase()}`,
    sku: raw.sku || raw.sku_id ? `SKU-${String(raw.sku_id || '').slice(0, 6).toUpperCase()}` : 'SKU-GEN',
    title: raw.title || raw.product_name_snapshot || raw.name || 'Untitled Auction Lot',
    image:
      raw.image ||
      raw.image_url_snapshot ||
      raw.imageUrl ||
      'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?w=800&auto=format&fit=crop&q=60',
    category: raw.category || 'General Catalog',
    seller: raw.seller || {
      name: raw.sellerName || 'Verified Merchant',
      id: raw.seller_id ? `#USR-${String(raw.seller_id).slice(0, 6)}` : '#USR-0001',
      badge: 'VIP',
      score: '99.0%',
    },
    currentBid,
    currentBidFormatted: `$${currentBid.toLocaleString('en-US', { minimumFractionDigits: 2 })}`,
    bidCount,
    startPriceFormatted: `$${startingPrice.toLocaleString('en-US', { minimumFractionDigits: 2 })}`,
    startingPrice,
    reserveStatus: raw.reserveStatus || (raw.reserve_price ? `Reserve $${raw.reserve_price}` : 'No Reserve'),
    reserveMet: raw.reserveMet !== undefined ? Boolean(raw.reserveMet) : true,
    timeStatus,
    timeIcon,
    timeIconColor,
    dateRange: dateRange || 'Timeline Scheduled',
    status,
    statusLabel,
    bidHistory: Array.isArray(raw.bidHistory) ? raw.bidHistory : [],
    isNoReserve: Boolean(raw.isNoReserve ?? !raw.reserve_price),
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

