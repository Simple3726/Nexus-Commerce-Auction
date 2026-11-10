import { request } from './client'

/**
 * Normalizes dispute object from backend/mock format into standard UI shape.
 */
export function normalizeAdminDispute(d) {
  if (!d) return null

  const id = d.id || d.disputeId || `DSP-${Date.now()}`

  return {
    id,
    createdTime: d.createdTime || d.createdAt || 'Just now',
    priority: d.priority || 'high',
    type: d.type || 'escrow',
    typeBadge: d.typeBadge || 'Escrow Hold',
    buyer: d.buyer || { name: 'Verified Buyer', id: '#USR-101' },
    seller: d.seller || { name: 'Verified Seller', id: '#SLR-202' },
    item: d.item || {
      title: 'Disputed Catalog Lot',
      escrowAmount: '$1,250.00',
      escrowState: d.resolutionType === 'refund_buyer' ? 'refunded' : 'released',
    },
    status: (d.status || 'RESOLVED').toUpperCase(),
    reason: d.reason || { title: 'Arbitration Case Review' },
    resolutionType: d.resolutionType || 'refund_buyer',
    trustPenalty: d.trustPenalty || '10',
    adminNotes: d.adminNotes || '',
  }
}

/**
 * Fetch all admin disputes from backend.
 * Endpoints: GET /api/v1/admin/disputes
 */
export async function fetchAdminDisputes() {
  const res = await request('/admin/disputes', {
    method: 'GET',
  })

  const list = Array.isArray(res)
    ? res
    : res?.items || res?.data?.items || (Array.isArray(res?.data) ? res.data : [])

  if (!Array.isArray(list)) {
    return []
  }

  return list.map(normalizeAdminDispute)
}

/**
 * Submit an arbitration ruling for a high-priority or active dispute case.
 * Endpoints: POST /api/v1/admin/disputes
 */
export async function arbitrateAdminDispute(rulingData) {
  const payload = {
    id: rulingData.disputeId || rulingData.id || `DSP-${Date.now()}`,
    disputeId: rulingData.disputeId || rulingData.id || `DSP-${Date.now()}`,
    resolutionType: rulingData.resolutionType || 'refund_buyer',
    trustPenalty: String(rulingData.trustPenalty ?? '10'),
    adminNotes: (rulingData.adminNotes || '').trim(),
    status: 'RESOLVED',
    ...(rulingData.dispute || {}),
  }

  const res = await request('/admin/disputes', {
    method: 'POST',
    body: JSON.stringify(payload),
  })

  const rawData = res?.data || res
  return normalizeAdminDispute(rawData)
}
