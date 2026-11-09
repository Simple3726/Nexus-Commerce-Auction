/**
 * Seller Auctions API & Utilities
 * Connects to live auction endpoints and provides real formatting utilities.
 */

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
  return `${amount.toLocaleString('vi-VN')} đ`
}

export function formatSecondsCountdown(seconds) {
  if (seconds <= 0) return 'Closed'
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

export async function getSellerAuctions() {
  try {
    const res = await fetch('/api/v1/auctions', { credentials: 'omit' })
    if (!res.ok) return []
    const data = await res.json()
    return Array.isArray(data) ? data : (data?.items || [])
  } catch {
    return []
  }
}
