/**
 * Seller Auctions API & Utilities
 * Connects directly to SellerAuctionController endpoints (/api/v1/seller/auctions*).
 */
import { request } from '../client'

export const AUCTION_CATEGORIES = [
  'All Categories',
  'Watches',
  'Luxury Bags',
  'Art & Collectibles',
  'Sneakers',
  'Jewelry',
]

export const AUCTION_CATEGORY_LABELS_VI = {
  'All Categories': 'Tất cả danh mục',
  Watches: 'Đồng hồ cao cấp',
  'Luxury Bags': 'Túi xách xa xỉ',
  'Art & Collectibles': 'Nghệ thuật & Sưu tầm',
  Sneakers: 'Giày phiên bản giới hạn',
  Electronics: 'Thiết bị điện tử',
  Audio: 'Thiết bị âm thanh',
  Cameras: 'Máy ảnh & Ống kính',
  Jewelry: 'Trang sức & Đá quý',
  Fashion: 'Thời trang thiết kế',
  Collectibles: 'Vật phẩm sưu tầm',
  Antiques: 'Đồ cổ quý hiếm',
}

export function formatAuctionCategoryVi(cat) {
  if (!cat) return 'Khác'
  return AUCTION_CATEGORY_LABELS_VI[cat] || cat
}

export function formatVND(amount) {
  if (!amount && amount !== 0) return '0 đ'
  return `${Number(amount).toLocaleString('vi-VN')} đ`
}

export function formatSecondsCountdown(seconds) {
  if (seconds <= 0) return 'Đã kết thúc'
  const h = Math.floor(seconds / 3600)
  const m = Math.floor((seconds % 3600) / 60)
  const s = seconds % 60
  return `${String(h).padStart(2, '0')}h : ${String(m).padStart(2, '0')}m : ${String(s).padStart(2, '0')}s`
}

export function getAuctionKPIs(auctions = []) {
  const total = auctions.length
  const live = auctions.filter((a) => a.status === 'LIVE').length
  const upcoming = auctions.filter((a) => a.status === 'UPCOMING').length
  const ended = auctions.filter((a) => a.status === 'ENDED').length

  const totalGMV = auctions.reduce((acc, a) => {
    return acc + (a.status === 'ENDED' ? a.currentBid : a.currentBid || 0)
  }, 0)

  const activeBids = auctions
    .filter((a) => a.status === 'LIVE')
    .reduce((acc, a) => acc + (a.totalBids || 0), 0)

  return {
    total,
    live,
    upcoming,
    ended,
    totalGMV: formatVND(totalGMV),
    activeBids,
    avgBidsPerAuction: live > 0 ? (activeBids / live).toFixed(1) : '0.0',
  }
}

export function mapUiStatusToApi(status) {
  const s = String(status || '').toUpperCase()
  if (s === 'LIVE' || s === 'ACTIVE') return 'ACTIVE'
  if (s === 'UPCOMING' || s === 'SCHEDULED') return 'SCHEDULED'
  // Backend /seller/auctions only accepts a single AuctionStatus enum value,
  // so status=ENDED would miss SETTLED, COMPLETED, UNPAID, FAILED, and CANCELLED.
  return undefined
}

export function mapApiStatusToUi(rawStatus) {
  const s = String(rawStatus || '').toUpperCase()
  if (s === 'ACTIVE' || s === 'LIVE') return 'LIVE'
  if (s === 'SCHEDULED' || s === 'UPCOMING') return 'UPCOMING'
  return 'ENDED'
}

function toNumber(val, fallback = 0) {
  if (val === null || val === undefined || val === '') return fallback
  const n = Number(val)
  return Number.isFinite(n) ? n : fallback
}

/**
 * Chuẩn hóa AuctionResponse từ BE (snake_case) sang cấu trúc hiển thị của SellerAuctionsPage.
 */
export function normalizeSellerAuction(raw, nowMs = Date.now()) {
  if (!raw || typeof raw !== 'object') return null

  const rawStatus = String(raw.status || '').toUpperCase()
  const status = mapApiStatusToUi(rawStatus)
  const startTime = raw.startTime ?? raw.start_time ?? null
  const endTime = raw.endTime ?? raw.end_time ?? null
  const totalBids = toNumber(raw.totalBids ?? raw.bidCount ?? raw.bid_count, 0)
  const startingPrice = toNumber(raw.startingPrice ?? raw.starting_price, 0)
  const currentBid = toNumber(raw.currentBid ?? raw.currentPrice ?? raw.current_price, 0)
  const reservePrice = toNumber(raw.reservePrice ?? raw.reserve_price, 0)
  const buyNowPrice = toNumber(raw.buyNowPrice ?? raw.buy_now_price, null)
  const depositRequired = Boolean(raw.depositRequired ?? raw.deposit_required)
  const depositAmount = toNumber(raw.depositAmount ?? raw.deposit_amount, null)
  const endedByBuyNow = Boolean(raw.endedByBuyNow ?? raw.ended_by_buy_now)
  const failReason = raw.failReason ?? raw.fail_reason ?? null
  const bidIncrement = toNumber(raw.bidIncrement ?? raw.bid_increment, 0)

  let timeRemainingSeconds = raw.timeRemainingSeconds ?? raw.time_remaining_seconds
  if (timeRemainingSeconds === undefined || timeRemainingSeconds === null) {
    if (status === 'LIVE' && endTime) {
      const diff = Math.floor((new Date(endTime).getTime() - nowMs) / 1000)
      timeRemainingSeconds = Number.isFinite(diff) ? Math.max(0, diff) : 0
    } else if (status === 'UPCOMING' && startTime) {
      const diff = Math.floor((new Date(startTime).getTime() - nowMs) / 1000)
      timeRemainingSeconds = Number.isFinite(diff) ? Math.max(0, diff) : 0
    } else {
      timeRemainingSeconds = 0
    }
  }

  const id = raw.id
  const lotNumber =
    raw.lotNumber ||
    raw.lot_number ||
    (id ? `LÔ #${String(id).replace(/-/g, '').slice(0, 6).toUpperCase()}` : 'LÔ #---')

  const visibility = String(raw.visibility || raw.visibilityType || 'PUBLIC').toUpperCase()
  const allowedBidderIds = Array.isArray(raw.allowedBidderIds ?? raw.allowed_bidder_ids)
    ? raw.allowedBidderIds ?? raw.allowed_bidder_ids
    : []

  return {
    ...raw,
    id,
    slug: raw.slug ?? raw.auctionSlug ?? raw.auction_slug ?? null,
    productId: raw.productId ?? raw.product_id ?? null,
    skuId: raw.skuId ?? raw.sku_id ?? null,
    lotNumber,
    sku: raw.sku ?? raw.skuCode ?? raw.sku_code ?? (raw.sku_id ? String(raw.sku_id).slice(0, 8).toUpperCase() : 'N/A'),
    title: raw.title ?? raw.productName ?? raw.product_name ?? 'Phiên đấu giá',
    category: raw.category ?? raw.categoryName ?? 'Collectibles',
    image:
      raw.image ??
      raw.imageUrl ??
      raw.image_url ??
      'https://images.unsplash.com/photo-1522335789203-aabd1fc54bc9?auto=format&fit=crop&w=400&q=80',
    startingPrice,
    currentBid,
    reservePrice,
    buyNowPrice,
    depositRequired,
    depositAmount,
    endedByBuyNow,
    failReason,
    isReserveMet:
      raw.reserveMet !== undefined || raw.reserve_met !== undefined
        ? Boolean(raw.reserveMet ?? raw.reserve_met)
        : raw.isReserveMet !== undefined
        ? Boolean(raw.isReserveMet)
        : reservePrice > 0
        ? currentBid >= reservePrice
        : currentBid >= startingPrice && totalBids > 0,
    bidIncrement,
    totalBids,
    bidsCount: totalBids,
    uniqueBidders: toNumber(raw.uniqueBidders ?? raw.unique_bidders, 0),
    status,
    rawStatus,
    isCancelled: rawStatus === 'CANCELLED',
    cancelReason: raw.cancelReason ?? raw.cancel_reason ?? null,
    canEdit: rawStatus === 'SCHEDULED' && totalBids === 0,
    canCancel:
      (rawStatus === 'SCHEDULED' || rawStatus === 'ACTIVE' || status === 'UPCOMING' || status === 'LIVE') &&
      totalBids === 0,
    visibility,
    allowedBidderIds,
    inspectionCertificate: raw.inspectionCertificate ?? raw.inspection_certificate ?? null,
    timeRemainingSeconds: Math.max(0, toNumber(timeRemainingSeconds, 0)),
    startTime,
    endTime,
    bids: Array.isArray(raw.bids) ? raw.bids : [],
  }
}

/**
 * Fetch seller auction dashboard statistics from auction-service.
 * Endpoint: GET /api/v1/seller/dashboard
 */
export async function getSellerAuctionDashboard() {
  const res = await request('/seller/dashboard', { method: 'GET' })
  const data = res?.data && typeof res.data === 'object' && !Array.isArray(res.data) ? res.data : res || {}
  return {
    totalAuctions: Number(data.total_auctions ?? data.totalAuctions ?? 0) || 0,
    scheduledCount: Number(data.scheduled_count ?? data.scheduledCount ?? 0) || 0,
    activeCount: Number(data.active_count ?? data.activeCount ?? 0) || 0,
    settledCount: Number(data.settled_count ?? data.settledCount ?? 0) || 0,
    completedCount: Number(data.completed_count ?? data.completedCount ?? 0) || 0,
    cancelledCount: Number(data.cancelled_count ?? data.cancelledCount ?? 0) || 0,
    unpaidCount: Number(data.unpaid_count ?? data.unpaidCount ?? 0) || 0,
    failedCount: Number(data.failed_count ?? data.failedCount ?? 0) || 0,
    totalBids: Number(data.total_bids ?? data.totalBids ?? 0) || 0,
    completedRevenue: Number(data.completed_revenue ?? data.completedRevenue ?? 0) || 0,
    activeProjectedValue: Number(data.active_projected_value ?? data.activeProjectedValue ?? 0) || 0,
  }
}

/**
 * Lấy danh sách phiên đấu giá của Seller từ Backend.
 * Endpoint: GET /api/v1/seller/auctions (có phân trang & Bearer token qua client.js).
 * Trả về mảng đã chuẩn hóa (đồng thời đính kèm thuộc tính không liệt kê `.pagination` cho UI phân trang).
 */
export async function getSellerAuctions(params = {}) {
  const isEndedFilter = String(params.status || '').toUpperCase() === 'ENDED'
  const requestedSize = params.size ?? 10
  const query = {
    page: params.page ?? 0,
    size: isEndedFilter ? Math.max(requestedSize, 50) : requestedSize,
  }
  const apiStatus = mapUiStatusToApi(params.status)
  if (apiStatus) query.status = apiStatus
  if (params.keyword && String(params.keyword).trim()) {
    query.keyword = String(params.keyword).trim()
  }

  const res = await request('/seller/auctions', {
    method: 'GET',
    params: query,
  })

  const payload = res?.data ?? res
  const rawItems = Array.isArray(payload)
    ? payload
    : Array.isArray(payload?.items)
    ? payload.items
    : Array.isArray(payload?.content)
    ? payload.content
    : []

  const nowMs = Date.now()
  let items = rawItems.map((item) => normalizeSellerAuction(item, nowMs)).filter(Boolean)
  if (isEndedFilter) {
    items = items.filter((item) => item.status === 'ENDED')
  }

  const totalElements = isEndedFilter
    ? items.length
    : toNumber(payload?.totalElements ?? payload?.total_elements, items.length)
  const resolvedSize = Math.max(1, toNumber(payload?.size, requestedSize))
  const totalPages = Math.max(
    1,
    isEndedFilter
      ? Math.ceil(totalElements / resolvedSize)
      : toNumber(payload?.totalPages ?? payload?.total_pages, Math.ceil(totalElements / resolvedSize))
  )

  Object.defineProperty(items, 'pagination', {
    value: {
      page: Math.max(0, toNumber(payload?.page !== undefined ? payload.page - 1 : undefined, query.page)),
      size: resolvedSize,
      totalElements,
      totalPages,
      hasNext: isEndedFilter ? false : Boolean(payload?.hasNext ?? payload?.has_next),
    },
    enumerable: false,
  })

  return items
}

/**
 * Tạo phiên đấu giá mới cho Seller.
 * Endpoint: POST /api/v1/seller/auctions
 */
export async function createSellerAuction(input = {}) {
  const visibility = String(input.visibilityType ?? input.visibility ?? 'PUBLIC').toUpperCase()
  const payload = {
    product_id: input.productId,
    sku_id: input.skuId,
    starting_price: Number(input.startingPrice),
    bid_increment: Number(input.bidIncrement),
    visibility,
    start_time: input.startTime,
    end_time: input.endTime,
    product_name: input.productName ?? input.title,
    image_url: input.imageUrl ?? input.image,
    allowed_bidder_ids:
      visibility === 'RESTRICTED' && Array.isArray(input.allowedBidderIds)
        ? input.allowedBidderIds
        : [],
  }

  if (input.reservePrice !== undefined && input.reservePrice !== null && input.reservePrice !== '') {
    payload.reserve_price = Number(input.reservePrice)
  }
  if (input.buyNowPrice !== undefined && input.buyNowPrice !== null && input.buyNowPrice !== '') {
    payload.buy_now_price = Number(input.buyNowPrice)
  }
  if (input.depositRequired !== undefined && input.depositRequired !== null) {
    payload.deposit_required = Boolean(input.depositRequired)
  }
  if (input.depositAmount !== undefined && input.depositAmount !== null && input.depositAmount !== '') {
    payload.deposit_amount = Number(input.depositAmount)
  }
  if (input.inspectionCertificate && typeof input.inspectionCertificate === 'object') {
    payload.inspection_certificate = input.inspectionCertificate
  }

  const res = await request('/seller/auctions', {
    method: 'POST',
    body: JSON.stringify(payload),
  })

  const data = res?.data ?? res
  return normalizeSellerAuction(data)
}

/**
 * Cập nhật cấu hình phiên đấu giá trước giờ bắt đầu (status == SCHEDULED, bidCount == 0).
 * Endpoint: PUT /api/v1/seller/auctions/{id}
 */
export async function updateSellerAuction(auctionId, input = {}) {
  if (!auctionId) {
    throw new Error('Thiếu mã phiên đấu giá (id) để cập nhật.')
  }

  const visibility = String(input.visibilityType ?? input.visibility ?? 'PUBLIC').toUpperCase()
  const payload = {
    starting_price: Number(input.startingPrice),
    bid_increment: Number(input.bidIncrement),
    start_time: input.startTime,
    end_time: input.endTime,
    visibility,
    allowed_bidder_ids:
      visibility === 'RESTRICTED' && Array.isArray(input.allowedBidderIds)
        ? input.allowedBidderIds
        : [],
  }

  if (input.reservePrice !== undefined && input.reservePrice !== null && input.reservePrice !== '') {
    payload.reserve_price = Number(input.reservePrice)
  }
  if (input.buyNowPrice !== undefined && input.buyNowPrice !== null && input.buyNowPrice !== '') {
    payload.buy_now_price = Number(input.buyNowPrice)
  }
  if (input.depositRequired !== undefined && input.depositRequired !== null) {
    payload.deposit_required = Boolean(input.depositRequired)
  }
  if (input.depositAmount !== undefined && input.depositAmount !== null && input.depositAmount !== '') {
    payload.deposit_amount = Number(input.depositAmount)
  }
  if (input.inspectionCertificate && typeof input.inspectionCertificate === 'object') {
    payload.inspection_certificate = input.inspectionCertificate
  }

  const res = await request(`/seller/auctions/${auctionId}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  })

  const data = res?.data ?? res
  return normalizeSellerAuction(data)
}

/**
 * Hủy phiên đấu giá kèm lý do (chỉ khi chưa có lượt đặt giá).
 * Endpoint: POST /api/v1/seller/auctions/{id}/cancel
 */
export async function cancelSellerAuction(auctionId, reason) {
  if (!auctionId) {
    throw new Error('Thiếu mã phiên đấu giá (id) để hủy.')
  }
  const trimmedReason = String(reason || '').trim()
  if (!trimmedReason) {
    throw new Error('Vui lòng nhập lý do hủy phiên đấu giá.')
  }

  const res = await request(`/seller/auctions/${auctionId}/cancel`, {
    method: 'POST',
    body: JSON.stringify({ reason: trimmedReason }),
  })

  const data = res?.data ?? res
  return normalizeSellerAuction(data)
}
