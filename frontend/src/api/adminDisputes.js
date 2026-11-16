import { request } from './client'
import { formatVND } from '../utils/currency'

/**
 * Converts a dispute escrow amount (USD string like "$349.00 USD", BigDecimal string, or VND number)
 * into a numeric VND amount. Legacy seed values (< 10,000 with $ or USD) are converted at 25,000 VND/USD.
 */
export function parseDisputeEscrowToVnd(raw) {
  if (raw === null || raw === undefined || raw === '') return 0
  if (typeof raw === 'number') {
    if (!Number.isFinite(raw)) return 0
    return raw > 0 && raw < 10000 ? Math.round(raw * 25000) : Math.round(raw)
  }

  const str = String(raw).trim()
  if (!str) return 0

  if (/\$|USD/i.test(str)) {
    const num = parseFloat(str.replace(/[^0-9.-]/g, ''))
    if (!Number.isFinite(num)) return 0
    if (num > 0 && num < 10000) {
      return Math.round(num * 25000)
    }
    return Math.round(num)
  }

  if (/^\d+\.\d{1,2}$/.test(str)) {
    const num = parseFloat(str)
    return Number.isFinite(num) ? Math.round(num) : 0
  }

  const digits = str.replace(/[^\d]/g, '')
  if (!digits) return 0
  return parseInt(digits, 10) || 0
}

function getInitials(name, fallback = 'NX') {
  const parts = String(name || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
  if (parts.length === 0) return fallback
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
}

const DISPUTE_TYPE_BADGE_VI = {
  'NON-DELIVERY': 'Chưa nhận được hàng',
  AUTHENTICITY: 'Nghi vấn hàng giả',
  'DAMAGED LOT': 'Hàng bị hư hỏng',
  'ESCROW HOLD': 'Tạm giữ ký quỹ',
  'REFUND REQUEST': 'Yêu cầu hoàn tiền',
}

const DISPUTE_STATUS_VI = {
  OPEN: 'ĐANG MỞ',
  'UNDER REVIEW': 'ĐANG XEM XÉT',
  UNDER_REVIEW: 'ĐANG XEM XÉT',
  RESOLVED: 'ĐÃ GIẢI QUYẾT',
  CLOSED: 'ĐÃ ĐÓNG',
}

export function translateDisputeTypeBadge(badge) {
  const key = String(badge || '').trim().toUpperCase()
  return DISPUTE_TYPE_BADGE_VI[key] || badge || 'Tạm giữ ký quỹ'
}

export function translateDisputeStatusLabel(status) {
  const key = String(status || '').trim().toUpperCase()
  return DISPUTE_STATUS_VI[key] || key || 'ĐÃ GIẢI QUYẾT'
}

export function translateDisputeCreatedTime(rawTime, createdAt) {
  if (createdAt) {
    try {
      const d = new Date(createdAt)
      if (!Number.isNaN(d.getTime())) {
        return d.toLocaleDateString('vi-VN')
      }
    } catch {
      // fall through
    }
  }
  const str = String(rawTime || '').trim()
  if (!str || /just now/i.test(str)) return 'Vừa xong'
  if (/active case/i.test(str) || /oct 28/i.test(str)) return 'Đang xử lý'
  return str
}

function translateDefaultParticipantName(name, fallback) {
  const clean = String(name || '').trim()
  if (!clean || clean === 'Verified Buyer') return 'Người mua đã xác thực'
  if (clean === 'Verified Seller') return 'Người bán đã xác thực'
  return clean || fallback
}

function translateDefaultTitle(title, fallback) {
  const clean = String(title || '').trim()
  if (!clean || clean === 'Disputed Catalog Lot' || clean === 'Disputed Lot') return 'Sản phẩm khiếu nại'
  if (clean === 'Arbitration Case Review' || clean === 'Dispute Case') return 'Hồ sơ phân xử tranh chấp'
  return clean || fallback
}

/**
 * Normalizes dispute object from backend format into standard UI shape in VND.
 */
export function normalizeAdminDispute(d) {
  if (!d) return null

  const id = d.id || d.disputeId || `DSP-${Date.now()}`
  const rawEscrow = d.item?.escrowAmount ?? d.escrowAmount ?? 0
  const escrowAmountValue = parseDisputeEscrowToVnd(rawEscrow)
  const formattedEscrow = formatVND(escrowAmountValue) || '0 đ'

  const rawBuyer = d.buyer || { name: 'Người mua đã xác thực', id: '#USR-101', trustScore: 90 }
  const buyerName = translateDefaultParticipantName(rawBuyer.name, 'Người mua đã xác thực')
  const buyer = {
    ...rawBuyer,
    name: buyerName,
    trustScore: rawBuyer.trustScore ?? 90,
    initials: rawBuyer.initials || getInitials(buyerName, 'NM'),
    bg: rawBuyer.bg || 'bg-blue-100',
    textColor: rawBuyer.textColor || 'text-blue-800',
  }

  const rawSeller = d.seller || { name: 'Người bán đã xác thực', id: '#SLR-202', trustScore: 85 }
  const sellerName = translateDefaultParticipantName(rawSeller.name, 'Người bán đã xác thực')
  const seller = {
    ...rawSeller,
    name: sellerName,
    trustScore: rawSeller.trustScore ?? 85,
    initials: rawSeller.initials || getInitials(sellerName, 'NB'),
    bg: rawSeller.bg || 'bg-amber-100',
    textColor: rawSeller.textColor || 'text-amber-800',
  }

  const rawItem = d.item || {
    title: d.itemTitle || 'Sản phẩm khiếu nại',
    escrowState: d.resolutionType === 'refund_buyer' ? 'refunded' : 'locked',
  }

  const rawBadge = d.typeBadge || 'ESCROW HOLD'
  const typeBadge = translateDisputeTypeBadge(rawBadge)
  const typeBadgeColor =
    d.typeBadgeColor ||
    (String(rawBadge).toUpperCase().includes('REFUND')
      ? 'bg-rose-50 text-rose-700 border border-rose-200'
      : 'bg-amber-50 text-amber-800 border border-amber-200')

  const statusUpper = String(d.status || 'RESOLVED').toUpperCase()
  const rawReason = d.reason || { title: 'Hồ sơ phân xử tranh chấp' }

  return {
    id,
    createdTime: translateDisputeCreatedTime(d.createdTime, d.createdAt),
    priority: d.priority || 'high',
    type: d.type || 'escrow',
    typeBadge,
    typeBadgeColor,
    buyer,
    seller,
    item: {
      ...rawItem,
      title: translateDefaultTitle(rawItem.title, 'Sản phẩm khiếu nại'),
      escrowAmountValue,
      escrowAmount: formattedEscrow,
      escrowState: rawItem.escrowState || (d.resolutionType === 'refund_buyer' ? 'refunded' : 'released'),
    },
    status: statusUpper,
    statusLabel: translateDisputeStatusLabel(statusUpper),
    reason: {
      ...rawReason,
      title: translateDefaultTitle(rawReason.title, 'Hồ sơ phân xử tranh chấp'),
    },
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
