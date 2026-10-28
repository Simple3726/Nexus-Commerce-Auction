import { MOCK_ADMIN_AUCTIONS } from '../data/mockAdminAuctions'

export function normalizeAdminAuction(raw) {
  if (!raw) return null
  return {
    id: raw.id || `auc-${Date.now()}`,
    code: raw.code || `#AUC-${String(raw.id || '').slice(0, 4).toUpperCase()}`,
    sku: raw.sku || raw.skuCode || 'SKU-GEN',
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
    currentBid: Number(raw.currentBid || raw.current_price || raw.starting_price || 0),
    currentBidFormatted:
      raw.currentBidFormatted ||
      `$${Number(raw.currentBid || raw.current_price || raw.starting_price || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })}`,
    bidCount: Number(raw.bidCount || raw.bid_count || 0),
    startPriceFormatted:
      raw.startPriceFormatted ||
      `$${Number(raw.starting_price || raw.startPrice || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })}`,
    reserveStatus: raw.reserveStatus || 'Reserve Met',
    reserveMet: raw.reserveMet !== undefined ? Boolean(raw.reserveMet) : true,
    timeStatus: raw.timeStatus || (raw.status === 'ACTIVE' || raw.status === 'live' ? 'Ends in 1d 04h' : 'Scheduled'),
    timeIcon: raw.timeIcon || 'timer',
    timeIconColor: raw.timeIconColor || 'text-amber-600',
    dateRange: raw.dateRange || 'Oct 26, 10:00 → Oct 29, 18:00 UTC',
    status: (raw.status || 'live').toLowerCase(),
    statusLabel: (raw.statusLabel || raw.status || 'LIVE').toUpperCase(),
    bidHistory: Array.isArray(raw.bidHistory) ? raw.bidHistory : [],
    isNoReserve: Boolean(raw.isNoReserve),
  }
}

export async function fetchAdminAuctions() {
  try {
    const res = await fetch('/api/v1/admin/auctions')
    if (res.ok) {
      const json = await res.json()
      const list = json?.data || json?.items || (Array.isArray(json) ? json : [])
      if (Array.isArray(list) && list.length > 0) {
        return list.map(normalizeAdminAuction)
      }
    }
  } catch (err) {
    console.warn('API /api/v1/admin/auctions fetch failed, falling back:', err)
  }

  // Local storage fallback
  try {
    const local = localStorage.getItem('nexus_admin_auctions')
    if (local) {
      const parsed = JSON.parse(local)
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed.map(normalizeAdminAuction)
      }
    }
  } catch {
    // ignore
  }

  return MOCK_ADMIN_AUCTIONS.map(normalizeAdminAuction)
}

export async function createAdminAuction(payload) {
  try {
    const res = await fetch('/api/v1/admin/auctions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    })
    if (res.ok) {
      const json = await res.json()
      return json?.data ? normalizeAdminAuction(json.data) : normalizeAdminAuction(payload)
    }
  } catch (err) {
    console.warn('Create auction API offline, creating locally:', err)
  }
  return normalizeAdminAuction(payload)
}
