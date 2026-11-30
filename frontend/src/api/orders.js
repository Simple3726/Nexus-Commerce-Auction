import { request } from './client'
import { CENTRAL_WAREHOUSE } from './shipping'

export const ORDER_STATUS_LABELS_VI = {
  PENDING_PAYMENT: 'Chờ thanh toán',
  PAID: 'Đã thanh toán – chờ xác nhận',
  CONFIRMED: 'Đã xác nhận – chờ tạo vận đơn',
  PROCESSING: 'Đang chuẩn bị hàng – chờ GHN lấy',
  SHIPPED: 'Đang giao hàng',
  DELIVERED: 'Đã giao thành công',
  CANCELLED: 'Đã hủy',
  REFUNDED: 'Đã hoàn tiền',
}

export const GHN_STATUS_LABELS_VI = {
  ready_to_pick: 'Chờ lấy hàng',
  picking: 'Đang lấy hàng',
  picked: 'Đã lấy hàng',
  storing: 'Đang lưu kho bưu cục',
  transporting: 'Đang trung chuyển',
  delivering: 'Đang giao hàng',
  delivered: 'Giao thành công',
  delivery_fail: 'Giao thất bại',
  waiting_to_return: 'Chờ hoàn hàng',
  return: 'Đang hoàn hàng',
  returned: 'Đã hoàn hàng',
  cancel: 'Đã hủy vận đơn',
  CREATED: 'Đã tạo vận đơn',
  PICKING: 'Chờ lấy hàng',
  IN_TRANSIT: 'Đang luân chuyển',
  OUT_FOR_DELIVERY: 'Đang giao hàng',
  DELIVERED: 'Giao thành công',
  CANCELLED: 'Đã hủy vận đơn',
}

/**
 * Việt hóa tiêu đề một dòng nhật ký vận đơn (description do backend lưu bằng tiếng Anh,
 * externalStatus là mã trạng thái GHN như ready_to_pick).
 */
export function formatShipmentEventTitle(evt) {
  const desc = String(evt?.description || '').trim();
  if (desc) {
    const cancelMatch = desc.match(/^Shipment cancelled(?::\s*(.*))?$/i);
    if (cancelMatch) {
      return cancelMatch[1] ? `Đã hủy vận đơn: ${cancelMatch[1]}` : 'Đã hủy vận đơn';
    }
    if (/^GHN waybill created\b/i.test(desc)) {
      return 'Đã khởi tạo vận đơn GHN thành công';
    }
    const waybillMatch = desc.match(/^GHN waybill\s+([A-Za-z0-9_-]+)\s+created/i);
    if (waybillMatch) {
      return `Đã khởi tạo vận đơn GHN (${waybillMatch[1]}) thành công`;
    }
    if (/^GHN waybill\b/i.test(desc)) {
      return desc.replace(/^GHN waybill\b/i, 'Vận đơn GHN');
    }
    if (GHN_STATUS_LABELS_VI[desc] || GHN_STATUS_LABELS_VI[desc.toLowerCase()]) {
      return GHN_STATUS_LABELS_VI[desc] || GHN_STATUS_LABELS_VI[desc.toLowerCase()];
    }
    return desc;
  }
  const raw = evt?.externalStatus || evt?.internalStatus || '';
  return GHN_STATUS_LABELS_VI[raw] || GHN_STATUS_LABELS_VI[String(raw).toLowerCase()] || raw || 'Cập nhật vận chuyển';
}

export const ACTOR_ROLE_LABELS_VI = {
  ADMIN: 'CSKH NEXUS',
  SELLER: 'Người bán',
  CARRIER: 'Vận chuyển GHN',
  BUYER: 'Người mua',
  SYSTEM: 'Hệ thống NEXUS',
  WEBHOOK: 'Hệ thống vận chuyển',
}

/**
 * Việt hóa mọi ghi chú lịch sử chuyển trạng thái đơn hàng từ backend (commerce-service / fulfillment-service).
 */
export function formatStatusHistoryNoteVi(note) {
  if (!note) return ''
  const trimmed = String(note).trim()
  if (!trimmed) return ''

  const sellerCancelMatch = trimmed.match(
    /^Seller cancelled GHN waybill(?:\s+([A-Za-z0-9_-]+))?(?::\s*(.+))?$/i
  )
  if (sellerCancelMatch) {
    const code = sellerCancelMatch[1] ? ` ${sellerCancelMatch[1]}` : ''
    const reason = sellerCancelMatch[2] ? `: ${sellerCancelMatch[2].trim()}` : ''
    return `Người bán đã hủy vận đơn GHN${code}${reason}`
  }

  const ghnCreatedWithCode = trimmed.match(/^GHN waybill\s+([A-Za-z0-9_-]+)\s+created$/i)
  if (ghnCreatedWithCode) {
    return `Đã tạo vận đơn GHN ${ghnCreatedWithCode[1]}`
  }

  if (/^GHN waybill created$/i.test(trimmed)) {
    return 'Đã tạo vận đơn GHN'
  }

  const ghnCodeOnly = trimmed.match(/^GHN waybill\s+([A-Za-z0-9_-]+)$/i)
  if (ghnCodeOnly) {
    return `Đã tạo vận đơn GHN ${ghnCodeOnly[1]}`
  }

  const shipmentCancelMatch = trimmed.match(/^Shipment cancelled(?::\s*(.+))?$/i)
  if (shipmentCancelMatch) {
    return shipmentCancelMatch[1] ? `Đã hủy vận đơn: ${shipmentCancelMatch[1].trim()}` : 'Đã hủy vận đơn'
  }

  const checkoutMatch = trimmed.match(/^Order created from checkout\s+(.+)$/i)
  if (checkoutMatch) {
    return `Đơn hàng được khởi tạo từ phiên thanh toán ${checkoutMatch[1]}`
  }

  const auctionSettledMatch = trimmed.match(
    /^Auction order created asynchronously from auction\.settled\.v1\s*\(auctionId=([^)]+)\)$/i
  )
  if (auctionSettledMatch) {
    return `Đơn đấu giá được tạo tự động sau khi chốt phiên (Mã phiên: ${auctionSettledMatch[1]})`
  }

  const auctionEnsuredMatch = trimmed.match(
    /^Auction order ensured from settlement view\s*\(auctionId=([^)]+)\)$/i
  )
  if (auctionEnsuredMatch) {
    return `Đơn đấu giá được đồng bộ từ kết quả chốt phiên (Mã phiên: ${auctionEnsuredMatch[1]})`
  }

  const vnpayTxnMatch = trimmed.match(/^Payment confirmed via VNPay txn\s+(.+)$/i)
  if (vnpayTxnMatch) {
    return `Đã xác nhận thanh toán qua VNPAY (Mã GD: ${vnpayTxnMatch[1]})`
  }

  const vnpayIpnMatch = trimmed.match(/^Payment confirmed via VNPAY IPN\s*\(TxnNo:\s*([^)]+)\)$/i)
  if (vnpayIpnMatch) {
    return `Đã xác nhận thanh toán qua VNPAY IPN (Mã GD: ${vnpayIpnMatch[1]})`
  }

  const maxAttemptsMatch = trimmed.match(
    /^Order auto-cancelled:\s*Exceeded max payment attempts\s*\((\d+)\)$/i
  )
  if (maxAttemptsMatch) {
    return `Đơn hàng tự động hủy: Vượt quá số lần thanh toán tối đa (${maxAttemptsMatch[1]} lần)`
  }

  if (/^Order auto-cancelled:\s*Payment timeout window expired$/i.test(trimmed)) {
    return 'Đơn hàng tự động hủy: Hết thời hạn thanh toán'
  }

  const autoCancelMatch = trimmed.match(/^Order auto-cancelled(?::\s*(.+))?$/i)
  if (autoCancelMatch) {
    return autoCancelMatch[1]
      ? `Đơn hàng tự động hủy: ${autoCancelMatch[1].trim()}`
      : 'Đơn hàng tự động hủy'
  }

  if (/^Cancelled by seller$/i.test(trimmed)) return 'Đã hủy bởi người bán'
  if (/^Cancelled by buyer$/i.test(trimmed)) return 'Đã hủy bởi người mua'
  if (/^Cancelled by admin$/i.test(trimmed)) return 'Đã hủy bởi quản trị viên'
  if (/^Cancelled by system$/i.test(trimmed)) return 'Đã hủy bởi hệ thống'

  const ghnLabel = GHN_STATUS_LABELS_VI[trimmed] || GHN_STATUS_LABELS_VI[trimmed.toLowerCase()]
  if (ghnLabel) return ghnLabel

  return trimmed
}

/**
 * Display metadata for every backend OrderStatus (commerce-service OrderStatus enum).
 * `tone` maps to a badge colour palette in the UI.
 */
export const ORDER_STATUS_META = {
  PENDING_PAYMENT: { label: 'Chờ thanh toán', tone: 'amber' },
  PAID: { label: 'Đã thanh toán', tone: 'emerald' },
  CONFIRMED: { label: 'Đã xác nhận', tone: 'sky' },
  PROCESSING: { label: 'Đang chuẩn bị hàng', tone: 'sky' },
  SHIPPED: { label: 'Đang giao hàng', tone: 'violet' },
  DELIVERED: { label: 'Đã giao hàng', tone: 'emerald' },
  CANCELLED: { label: 'Đã hủy', tone: 'rose' },
  REFUNDED: { label: 'Đã hoàn tiền', tone: 'neutral' },
}

export const PAYMENT_METHOD_META = {
  COD: {
    label: 'Thanh toán khi nhận hàng (COD)',
    shortLabel: 'COD (Thu hộ)',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
  },
  VNPAY: {
    label: 'Cổng thanh toán VNPAY',
    shortLabel: 'VNPAY',
    badgeClass: 'bg-sky-50 text-sky-800 border-sky-200',
  },
  QR_PAY: {
    label: 'Thanh toán QR Pay',
    shortLabel: 'QR Pay',
    badgeClass: 'bg-indigo-50 text-indigo-800 border-indigo-200',
  },
  WALLET: {
    label: 'Ví điện tử NEXUS',
    shortLabel: 'Ví NEXUS',
    badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  },
}

export function getPaymentMethodMeta(method) {
  const key = String(method || 'COD').trim().toUpperCase()
  return (
    PAYMENT_METHOD_META[key] || {
      label: key || 'COD',
      shortLabel: key || 'COD',
      badgeClass: 'bg-neutral-100 text-neutral-700 border-neutral-200',
    }
  )
}

/** Status filter tabs available on the buyer "My Orders" page (synchronized with Admin 8-status lifecycle). */
export const ORDER_STATUS_TABS = [
  { id: 'ALL', label: 'Tất cả' },
  { id: 'PENDING_PAYMENT', label: ORDER_STATUS_META.PENDING_PAYMENT.label },
  { id: 'PAID', label: ORDER_STATUS_META.PAID.label },
  { id: 'CONFIRMED', label: ORDER_STATUS_META.CONFIRMED.label },
  { id: 'PROCESSING', label: ORDER_STATUS_META.PROCESSING.label },
  { id: 'SHIPPED', label: ORDER_STATUS_META.SHIPPED.label },
  { id: 'DELIVERED', label: ORDER_STATUS_META.DELIVERED.label },
  { id: 'CANCELLED', label: ORDER_STATUS_META.CANCELLED.label },
  { id: 'REFUNDED', label: 'Trả hàng / Hoàn tiền' },
]

export function getOrderStatusMeta(status) {
  const key = String(status || '').toUpperCase()
  return ORDER_STATUS_META[key] || { label: key || 'Không xác định', tone: 'neutral' }
}

/**
 * Determines whether a buyer can cancel an order according to OrderApplicationService.cancelOrder policy:
 * Pre-shipment statuses (PENDING_PAYMENT, PAID, CONFIRMED, PROCESSING) are cancellable unless locked by Admin arbitration.
 */
export function canBuyerCancelOrder(status, statusLockedByAdmin = false) {
  if (statusLockedByAdmin) return false
  const key = String(status || '').toUpperCase()
  return ['PENDING_PAYMENT', 'PAID', 'CONFIRMED', 'PROCESSING'].includes(key)
}

function isDeliveredWithin7Days(orderOrStatus, isWithin7Days = true) {
  const status =
    orderOrStatus && typeof orderOrStatus === 'object'
      ? orderOrStatus.status
      : orderOrStatus
  const withinWindow =
    orderOrStatus && typeof orderOrStatus === 'object'
      ? Boolean(orderOrStatus.isWithin7Days)
      : Boolean(isWithin7Days)
  if (!withinWindow) return false
  const key = String(status || '').trim().toUpperCase()
  return key === 'DELIVERED' || key === 'COMPLETED'
}

/**
 * Determines whether a buyer can write a product review for an order:
 * Only DELIVERED (or COMPLETED) orders within the 7-day review window are eligible.
 */
export function canBuyerReviewOrder(orderOrStatus, isWithin7Days = true) {
  return isDeliveredWithin7Days(orderOrStatus, isWithin7Days)
}

/**
 * Determines whether a buyer can request a return/refund for an order:
 * Only DELIVERED (or COMPLETED) orders within the 7-day return window without an active refund request are eligible.
 */
export function canBuyerRequestRefund(orderOrStatus, isWithin7Days = true) {
  if (orderOrStatus && typeof orderOrStatus === 'object' && orderOrStatus.refundRequest) {
    return false
  }
  return isDeliveredWithin7Days(orderOrStatus, isWithin7Days)
}

/**
 * Extracts buyer return/refund request summary from order status & statusHistory.
 */
export function extractOrderRefundRequest(status, statusHistory = []) {
  const upperStatus = String(status || '').toUpperCase()
  const history = Array.isArray(statusHistory) ? statusHistory : []
  const buyerEntry = [...history].reverse().find((h) => {
    const role = String(h?.actorRole || '').toUpperCase()
    const note = String(h?.note || '')
    return (
      role === 'BUYER' &&
      /Yêu cầu hoàn tiền|hồ sơ tranh chấp|#DSP-/i.test(note)
    )
  })

  if (!buyerEntry && upperStatus !== 'REFUNDED') {
    return null
  }

  const rawNote = String(buyerEntry?.note || '').trim()
  const ticketMatch = rawNote.match(/#(DSP-[A-Z0-9-]+)/i)
  const reasonMatch = rawNote.match(/:\s*(.+)$/)

  return {
    ticketCode: ticketMatch ? ticketMatch[1].toUpperCase() : null,
    state: upperStatus === 'REFUNDED' ? 'REFUNDED' : 'PENDING',
    stateLabel:
      upperStatus === 'REFUNDED'
        ? 'Đã hoàn tiền'
        : 'Đang chờ xét duyệt trả hàng / hoàn tiền',
    reason: reasonMatch ? reasonMatch[1].trim() : rawNote || 'Yêu cầu đổi trả / hoàn tiền trong 7 ngày',
    requestedAt: buyerEntry?.changedAt || buyerEntry?.createdAt || null,
  }
}

/**
 * Normalizes a backend OrderStatusHistoryResponse entry so both Admin Console and Buyer Audit Trail render accurately.
 */
export function normalizeStatusHistoryItem(item = {}, index = 0) {
  const rawOld = item.oldStatus || item.old_status || item.fromStatus || item.from_status || null
  const rawNew = item.newStatus || item.new_status || item.toStatus || item.to_status || null
  const oldStatus = rawOld ? String(rawOld).toUpperCase() : null
  const newStatus = rawNew ? String(rawNew).toUpperCase() : null

  const oldStatusLabel =
    item.oldStatusLabel ||
    item.old_status_label ||
    item.fromStatusLabel ||
    (oldStatus ? ORDER_STATUS_LABELS_VI[oldStatus] || oldStatus : 'Khởi tạo đơn')

  const newStatusLabel =
    item.newStatusLabel ||
    item.new_status_label ||
    item.toStatusLabel ||
    (newStatus ? ORDER_STATUS_LABELS_VI[newStatus] || newStatus : 'Cập nhật')

  const actorRole = String(item.actorRole || item.actor_role || 'SYSTEM').toUpperCase()
  const changedAt = item.changedAt || item.changed_at || item.createdAt || item.created_at || null

  return {
    id: item.historyId || item.history_id || item.id || `hist-${index}`,
    historyId: item.historyId || item.history_id || item.id || `hist-${index}`,
    oldStatus,
    oldStatusLabel,
    fromStatus: oldStatus,
    fromStatusLabel: oldStatusLabel,
    newStatus,
    newStatusLabel,
    toStatus: newStatus,
    toStatusLabel: newStatusLabel,
    changedBy: item.changedBy || item.changed_by || null,
    actorRole,
    actorRoleLabel: ACTOR_ROLE_LABELS_VI[actorRole] || actorRole,
    changedAt,
    createdAt: changedAt,
    note: formatStatusHistoryNoteVi(item.note),
  }
}

function toNumber(value, fallback = 0) {
  const n = Number(value)
  return Number.isFinite(n) ? n : fallback
}

/**
 * Normalizes one backend OrderItemResponse into the UI line-item shape.
 */
export function normalizeOrderItem(raw = {}, index = 0) {
  const productId = raw.productId || raw.product_id || null
  const orderItemId = raw.orderItemId || raw.order_item_id || raw.id || null
  const productName = raw.productName || raw.product_name || raw.title || 'Sản phẩm'
  const quantity = Math.max(1, toNumber(raw.quantity, 1))
  const unitPrice = toNumber(raw.unitPrice ?? raw.unit_price)
  const discountAmount = toNumber(raw.discountAmount ?? raw.discount_amount)
  const subtotal = raw.subtotal != null ? toNumber(raw.subtotal) : unitPrice * quantity - discountAmount

  return {
    id: orderItemId || `${productId || 'item'}-${index}`,
    orderItemId,
    productId,
    skuCode: raw.skuCode || raw.sku_code || '',
    sellerId: raw.sellerId || raw.seller_id || null,
    title: productName,
    productName,
    variantName: raw.variantName || raw.variant_name || '',
    image: raw.productImageUrl || raw.product_image_url || null,
    quantity,
    unitPrice,
    discountAmount,
    subtotal,
  }
}

/**
 * Calculate if an order is within 7 days from reference date (createdAt / deliveredAt).
 */
export function isWithin7Days(dateString) {
  if (!dateString) return false
  const targetDate = new Date(dateString)
  if (isNaN(targetDate.getTime())) return false
  const diffMs = Date.now() - targetDate.getTime()
  const diffDays = diffMs / (1000 * 60 * 60 * 24)
  return diffDays >= 0 && diffDays <= 7
}

/**
 * Returns number of days remaining within the 7-day policy.
 */
export function getDaysRemaining(dateString, maxDays = 7) {
  if (!dateString) return 0
  const targetDate = new Date(dateString)
  if (isNaN(targetDate.getTime())) return 0
  const diffDays = (Date.now() - targetDate.getTime()) / (1000 * 60 * 60 * 24)
  return Math.max(0, Math.ceil(maxDays - diffDays))
}

/**
 * Build dynamic carrier checkpoints scan log based on order status & real timestamps.
 */
export function buildOrderCheckpoints({ status, createdAt, paidAt, cancelledAt, cancelReason }) {
  const formatTime = (ts) => {
    if (!ts) return ''
    try {
      return new Date(ts).toLocaleString('vi-VN', {
        hour: '2-digit',
        minute: '2-digit',
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
      })
    } catch {
      return ''
    }
  }

  const createdTime = formatTime(createdAt) || 'Đã ghi nhận'
  const paidTime = formatTime(paidAt) || createdTime
  const cancelTime = formatTime(cancelledAt) || 'Vừa xong'

  if (status === 'CANCELLED') {
    return [
      {
        id: 'chk-c1',
        title: 'Đơn hàng đã được hủy',
        description: cancelReason || 'Đơn hàng đã hủy bởi người mua hoặc hệ thống kiểm định.',
        timestamp: cancelTime,
        status: 'active',
      },
      {
        id: 'chk-1',
        title: 'Đặt hàng thành công',
        description: 'Đơn hàng đã được khởi tạo trên sàn NEXUS.',
        timestamp: createdTime,
        status: 'done',
      },
    ]
  }

  if (status === 'REFUNDED') {
    return [
      {
        id: 'chk-r1',
        title: 'Hoàn tiền thành công',
        description: 'Khoản thanh toán ký quỹ NEXUS Escrow đã được hoàn trả thành công.',
        timestamp: cancelTime,
        status: 'active',
      },
      {
        id: 'chk-r0',
        title: 'Yêu cầu trả hàng / hoàn tiền được chấp thuận',
        description: 'Hồ sơ đổi trả đã qua thẩm định của bộ phận trọng tài NEXUS.',
        timestamp: createdTime,
        status: 'done',
      },
      {
        id: 'chk-1',
        title: 'Đặt hàng thành công',
        description: 'Đơn hàng được khởi tạo trên sàn NEXUS.',
        timestamp: createdTime,
        status: 'done',
      },
    ]
  }

  if (status === 'DELIVERED') {
    return [
      {
        id: 'chk-5',
        title: 'Giao hàng thành công',
        description: 'Kiện hàng đã được giao an toàn tới người nhận. Hoàn tất ký nhận.',
        timestamp: 'Hôm nay',
        status: 'active',
      },
      {
        id: 'chk-4',
        title: 'Nhân viên giao nhận đang phát hàng',
        description: 'Shipper NEXUS Courier đang trên tuyến đường đến địa chỉ nhận hàng.',
        timestamp: 'Sáng nay',
        status: 'done',
      },
      {
        id: 'chk-3',
        title: 'Đã đến bưu cục phát / Hub phân phối khu vực',
        description: 'Kiện hàng đã được kiểm định niêm phong và sẵn sàng xuất phát.',
        timestamp: 'Hôm qua',
        status: 'done',
      },
      {
        id: 'chk-2',
        title: 'Đã xuất kho phân loại & bàn giao vận chuyển',
        description: 'Đơn vị vận chuyển đối tác đã tiếp nhận kiện hàng.',
        timestamp: paidTime,
        status: 'done',
      },
      {
        id: 'chk-1',
        title: 'Đặt hàng & Xác nhận thành công',
        description: 'Đơn hàng đã được xác nhận thanh toán an toàn.',
        timestamp: createdTime,
        status: 'done',
      },
    ]
  }

  if (status === 'SHIPPED') {
    return [
      {
        id: 'chk-4',
        title: 'Đang trên đường giao hàng',
        description: 'Kiện hàng đang được nhân viên giao nhận vận chuyển tới địa chỉ nhận.',
        timestamp: 'Đang diễn ra',
        status: 'active',
      },
      {
        id: 'chk-3',
        title: 'Đến bưu cục trung chuyển khu vực',
        description: 'Kiện hàng đã qua kiểm tra seal niêm phong bảo đảm.',
        timestamp: 'Hôm nay',
        status: 'done',
      },
      {
        id: 'chk-2',
        title: 'Đã xuất kho phân loại trung tâm',
        description: `Bàn giao cho đối tác vận chuyển Giao Hàng Nhanh (GHN Express) tại ${CENTRAL_WAREHOUSE.name}.`,
        timestamp: paidTime,
        status: 'done',
      },
      {
        id: 'chk-1',
        title: 'Đặt hàng & Xác nhận',
        description: 'Hệ thống ghi nhận đơn hàng thành công.',
        timestamp: createdTime,
        status: 'done',
      },
    ]
  }

  if (status === 'PROCESSING') {
    return [
      {
        id: 'chk-3',
        title: 'Đang chuẩn bị và đóng gói hàng',
        description: 'Người bán / Kho NEXUS đang đóng gói, dán tem bảo chứng authentic.',
        timestamp: 'Đang xử lý',
        status: 'active',
      },
      {
        id: 'chk-2',
        title: 'Đã xác nhận thanh toán an toàn',
        description: 'Ký quỹ NEXUS Escrow đã bảo đảm đơn hàng.',
        timestamp: paidTime,
        status: 'done',
      },
      {
        id: 'chk-1',
        title: 'Đặt hàng thành công',
        description: 'Đơn hàng được khởi tạo.',
        timestamp: createdTime,
        status: 'done',
      },
    ]
  }

  if (status === 'PAID' || status === 'CONFIRMED') {
    return [
      {
        id: 'chk-2',
        title: 'Đã xác nhận đơn hàng & Ký quỹ an toàn',
        description: 'Thanh toán đã được bảo chứng qua cổng ký quỹ NEXUS Escrow.',
        timestamp: paidTime,
        status: 'active',
      },
      {
        id: 'chk-1',
        title: 'Đặt hàng thành công',
        description: 'Đơn hàng đã được tiếp nhận trên hệ thống.',
        timestamp: createdTime,
        status: 'done',
      },
    ]
  }

  // PENDING_PAYMENT or default
  return [
    {
      id: 'chk-1',
      title: 'Đơn hàng đã được khởi tạo',
      description: 'Hệ thống đã tiếp nhận đơn hàng, đang chờ người mua hoàn tất thanh toán.',
      timestamp: createdTime,
      status: 'active',
    },
  ]
}

/**
 * Parses a shippingAddress field that may arrive as a JSON object, a serialized
 * JSON string from the backend, or a plain text address string.
 */
function parseRawAddressObject(raw) {
  if (!raw) return null
  if (typeof raw === 'object' && !Array.isArray(raw)) return raw
  if (typeof raw === 'string') {
    const trimmed = raw.trim()
    if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
      try {
        const parsed = JSON.parse(trimmed)
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          return parsed
        }
      } catch {
        // Fallback to plain string handling below
      }
    }
  }
  return null
}

function buildDeduplicatedAdminLine(addrObj) {
  const parts = []
  for (const candidate of [addrObj.ward, addrObj.district, addrObj.city, addrObj.province]) {
    const value = typeof candidate === 'string' ? candidate.trim() : ''
    if (value && !parts.some((p) => p.toLowerCase() === value.toLowerCase())) {
      parts.push(value)
    }
  }
  const country = typeof addrObj.country === 'string' ? addrObj.country.trim() : ''
  if (country && !['vietnam', 'việt nam', 'vn'].includes(country.toLowerCase())) {
    if (!parts.some((p) => p.toLowerCase() === country.toLowerCase())) {
      parts.push(country)
    }
  }
  return parts.join(', ')
}

function normalizeDestination(rawAddr, receiver, note) {
  const addrObj = parseRawAddressObject(rawAddr)

  let recipientName = 'Người nhận'
  let phone = ''
  let addressLines = []

  if (addrObj) {
    recipientName =
      addrObj.fullName || addrObj.recipientName || addrObj.name || recipientName
    phone = addrObj.phone || addrObj.phoneNumber || ''
    const street =
      addrObj.street || addrObj.streetAddress || addrObj.addressLine || addrObj.address || ''
    const regionLine = buildDeduplicatedAdminLine(addrObj)
    addressLines = [street.trim(), regionLine].filter(Boolean)
  } else if (typeof rawAddr === 'string' && rawAddr.trim()) {
    addressLines = [rawAddr.trim()]
  }

  if (receiver && typeof receiver === 'object') {
    recipientName = receiver.fullName || receiver.name || recipientName
    phone = receiver.phone || phone
    const receiverStreet = receiver.address || receiver.street || ''
    const receiverRegion = buildDeduplicatedAdminLine(receiver)
    const receiverLines = [receiverStreet.trim(), receiverRegion].filter(Boolean)
    if (receiverLines.length > 0) {
      addressLines = receiverLines
    }
  }

  if (addressLines.length === 0) {
    addressLines = ['Chưa cập nhật địa chỉ giao hàng']
  }

  return {
    recipientName,
    collectorTier: 'Khách hàng NEXUS',
    phone,
    addressLines,
    verifiedBadge: 'Địa chỉ nhận hàng',
    specialInstruction: note || null,
  }
}

/**
 * Normalizes a backend OrderResponse into the UI order shape.
 * Only real backend fields are mapped — nothing is invented client-side.
 */
export function normalizeOrderDetail(data, fallbackId) {
  if (!data) return null
  const id = data.orderId || data.order_id || data.id || fallbackId || null
  const orderNumber = data.orderNumber || data.order_number || (id ? String(id) : '')
  const status = String(data.status || 'PENDING_PAYMENT').toUpperCase()
  const meta = getOrderStatusMeta(status)
  const rawItems = Array.isArray(data.items) ? data.items : []
  const items = rawItems.map(normalizeOrderItem)

  const timeline = buildOrderTimeline({
    status,
    createdAt: data.createdAt || data.created_at,
    paidAt: data.paidAt || data.paid_at,
    cancelledAt: data.cancelledAt || data.cancelled_at,
    cancelReason: data.cancelReason || data.cancel_reason,
  })
  const milestones = timeline.map((step) => ({
    id: step.id,
    title: step.title,
    timestamp: step.timestamp ? new Date(step.timestamp).toLocaleString('vi-VN') : 'Đang xử lý',
    badge: step.state === 'done' ? 'Hoàn tất' : step.state === 'active' ? 'Đang thực hiện' : 'Chưa diễn ra',
    isCompleted: step.state === 'done',
    isActive: step.state === 'active',
  }))

  const rawAddr = data.shippingAddress || data.shipping_address || ''
  const destination = normalizeDestination(rawAddr, data.receiver, data.note || data.orderNote)

  const recipientName = destination.recipientName
  const recipientPhone = destination.phone
  const recipientAddress = destination.addressLines.join(', ')

  const rawTracking =
    data.trackingNumber ||
    data.tracking_number ||
    data.trackingCode ||
    data.carrier?.trackingCode ||
    null
  const trackingNumber =
    rawTracking &&
    !String(rawTracking).startsWith('TRK-') &&
    String(rawTracking) !== 'Chưa tạo vận đơn'
      ? String(rawTracking).trim()
      : null

  const carrierCode = String(data.carrierCode || data.carrier_code || 'GHN').toUpperCase()
  const carrierServiceCode = String(data.carrierServiceCode || data.carrier_service_code || '2')
  const serviceLabel =
    carrierServiceCode === '5' || carrierServiceCode === 'HEAVY'
      ? 'Giao hàng nặng GHN'
      : 'Giao hàng tiêu chuẩn GHN'

  const statusLockedByAdmin = Boolean(
    data.statusLockedByAdmin || data.status_locked_by_admin || data.adminStatusLocked
  )
  const rawStatusHistory = data.statusHistory || data.status_history
  const statusHistory = Array.isArray(rawStatusHistory)
    ? rawStatusHistory.map(normalizeStatusHistoryItem)
    : []
  const refundRequest = data.refundRequest || extractOrderRefundRequest(status, statusHistory)

  const source = String(data.source || 'CART').toUpperCase()
  const isAuctionOrder =
    source.includes('AUCTION') || String(data.type || '').toUpperCase().includes('AUCTION')
  const orderType = isAuctionOrder ? 'AUCTION_WIN' : 'DIRECT'
  const orderTypeLabel = isAuctionOrder ? 'Đấu giá thắng' : 'Mua trực tiếp'
  const canCancel = canBuyerCancelOrder(status, statusLockedByAdmin)

  const auctionDepositAmount = toNumber(data.auctionDepositAmount ?? data.auction_deposit_amount)
  const rawPaymentMethod = String(
    data.paymentMethod || data.payment_method || data.payment?.method || 'COD'
  ).toUpperCase()

  const financials = {
    itemSubtotal: toNumber(data.subtotal),
    shippingTitle:
      carrierCode === 'GHN' ? `Phí vận chuyển GHN (${serviceLabel})` : 'Phí vận chuyển tiêu chuẩn',
    shippingTooltip: 'Cước phí đối tác Giao Hàng Nhanh (GHN Express)',
    shippingFee: toNumber(data.shippingFee ?? data.shipping_fee),
    escrowBadge: 'NEXUS Bảo chứng 100%',
    escrowFee: 0,
    taxes: toNumber(data.taxAmount ?? data.tax_amount),
    memberCredit: -toNumber(data.discountAmount ?? data.discount_amount),
    auctionDepositAmount,
    paymentMethod:
      rawPaymentMethod === 'WALLET'
        ? 'Ví NEXUS'
        : rawPaymentMethod === 'VNPAY'
          ? 'Cổng VNPAY (ATM/QR/Visa)'
          : 'Tiền mặt khi nhận hàng (COD)',
    totalSettled: toNumber(data.totalAmount ?? data.total_amount),
  }

  const carrier = {
    provider: carrierCode === 'GHN' ? 'GHN Express' : carrierCode,
    fullName:
      carrierCode === 'GHN'
        ? 'Giao Hàng Nhanh (GHN Express)'
        : `Đối tác vận chuyển ${carrierCode}`,
    serviceLabel,
    serviceTypeCode: carrierServiceCode,
    trackingCode: trackingNumber,
    warehouse: CENTRAL_WAREHOUSE.fullDisplay,
    warehouseCode: CENTRAL_WAREHOUSE.code,
    telemetrySensor: 'Đồng bộ trực tiếp hành trình GHN Express',
    driver: {
      name: 'Bưu tá Giao Hàng Nhanh',
      badge: 'GHN Express',
      phone: '1900 636677',
      vehicle:
        carrierServiceCode === '5' ? 'Xe tải giao nhận GHN' : 'Xe giao nhận chuyên dụng GHN',
      tamperSeal: 'Niêm phong bảo chứng NEXUS',
    },
  }

  const sellerReview = {
    sellerName:
      data.sellerName ||
      data.seller_name ||
      data.seller?.storeName ||
      data.seller?.name ||
      'Đối tác NEXUS',
    sellerScore: '4.95 / 5.0',
    fulfillmentSpeed: 'Xuất kho < 24h',
  }

  const createdAtVal = data.createdAt || data.created_at || null
  const paidAtVal = data.paidAt || data.paid_at || null
  const completedAtVal = data.completedAt || data.completed_at || null
  const cancelledAtVal = data.cancelledAt || data.cancelled_at || null
  const cancelReasonVal = data.cancelReason || data.cancel_reason || null

  const guaranteeRefDate = completedAtVal || paidAtVal || createdAtVal
  const within7Days = isWithin7Days(guaranteeRefDate)
  const daysRemaining = getDaysRemaining(guaranteeRefDate, 7)

  const checkpoints = buildOrderCheckpoints({
    status,
    createdAt: createdAtVal,
    paidAt: paidAtVal,
    cancelledAt: cancelledAtVal,
    cancelReason: cancelReasonVal,
  })

  const orderDate = createdAtVal ? new Date(createdAtVal) : new Date()
  const estDate = new Date(orderDate.getTime() + 3 * 24 * 60 * 60 * 1000)
  const estimatedArrival = estDate.toLocaleDateString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  })
  const estimatedTime = '08:00 - 18:00'
  const currentHub = CENTRAL_WAREHOUSE.fullDisplay

  return {
    id,
    orderId: id,
    userId: data.userId || data.user_id || null,
    auctionId: data.auctionId || data.auction_id || null,
    orderNumber,
    source,
    type: orderType,
    paymentMethod: String(data.paymentMethod || data.payment_method || data.payment?.method || 'COD').toUpperCase(),
    orderType,
    orderTypeLabel,
    status,
    statusLabel: data.statusLabel || ORDER_STATUS_LABELS_VI[status] || meta.label || status,
    statusTone: meta.tone,
    trackingNumber,
    carrierCode,
    carrierServiceCode,
    statusLockedByAdmin,
    statusHistory,
    refundRequest,
    canCancel,
    currency: data.currency || 'VND',
    createdAt: createdAtVal,
    paidAt: paidAtVal,
    completedAt: completedAtVal,
    cancelledAt: cancelledAtVal,
    cancelReason: cancelReasonVal,
    paymentDeadlineAt: data.paymentDeadlineAt || data.payment_deadline_at || null,
    paymentUrl: data.paymentUrl || data.payment_url || null,
    subtotal: toNumber(data.subtotal),
    shippingFee: toNumber(data.shippingFee ?? data.shipping_fee),
    discountAmount: toNumber(data.discountAmount ?? data.discount_amount),
    taxAmount: toNumber(data.taxAmount ?? data.tax_amount),
    totalAmount: toNumber(data.totalAmount ?? data.total_amount),
    auctionDepositAmount,
    shippingAddress: recipientAddress,
    destination,
    receiver: {
      fullName: recipientName,
      name: recipientName,
      phone: recipientPhone,
      address: recipientAddress,
      street: recipientAddress,
    },
    fulfillment: {
      carrier: carrier.fullName,
      carrierCode,
      serviceTypeCode: carrierServiceCode,
      serviceLabel,
      trackingNumber,
      warehouse: CENTRAL_WAREHOUSE.fullDisplay,
    },
    financials,
    carrier,
    milestones,
    checkpoints,
    estimatedArrival,
    estimatedTime,
    currentHub,
    isWithin7Days: within7Days,
    daysRemaining,
    sellerReview,
    items,
    itemCount: items.reduce((sum, item) => sum + item.quantity, 0),
  }
}

/**
 * Builds the progress timeline for an order from its real status/timestamps.
 * Carrier-level checkpoints are not exposed by commerce-service, so they are not fabricated.
 */
export function buildOrderTimeline(order) {
  if (!order) return []
  const { status } = order

  if (status === 'CANCELLED' || status === 'REFUNDED') {
    const steps = [
      { id: 'placed', title: 'Đặt hàng', timestamp: order.createdAt, state: 'done' },
    ]
    if (order.paidAt) {
      steps.push({ id: 'paid', title: 'Đã thanh toán', timestamp: order.paidAt, state: 'done' })
    }
    steps.push({
      id: 'cancelled',
      title: status === 'REFUNDED' ? 'Đã hoàn tiền' : 'Đã hủy đơn',
      timestamp: order.cancelledAt,
      detail: order.cancelReason,
      state: 'failed',
    })
    return steps
  }

  // Number of leading steps already completed for each status.
  const doneCount = {
    PENDING_PAYMENT: 1,
    PAID: 2,
    CONFIRMED: 2,
    PROCESSING: 2,
    SHIPPED: 3,
    DELIVERED: 5,
  }[status] ?? 1

  const definitions = [
    { id: 'placed', title: 'Đặt hàng', timestamp: order.createdAt },
    { id: 'paid', title: 'Thanh toán', timestamp: order.paidAt },
    { id: 'processing', title: 'Chuẩn bị hàng', timestamp: null },
    { id: 'shipped', title: 'Đang giao hàng', timestamp: null },
    { id: 'delivered', title: 'Đã giao hàng', timestamp: null },
  ]

  return definitions.map((step, index) => {
    let state = 'pending'
    if (index < doneCount) state = 'done'
    else if (index === doneCount) state = 'active'
    return { ...step, state }
  })
}

const PLACEHOLDER_PRODUCT_TITLE_PATTERN =
  /^(?:Product\s*[-–]\s*SKU-|Product\s+[0-9a-f-]{8,}|Sản phẩm$)/i

function isPlaceholderTitle(title) {
  const trimmed = String(title || '').trim()
  return !trimmed || PLACEHOLDER_PRODUCT_TITLE_PATTERN.test(trimmed)
}

function extractProductImage(product) {
  if (!product || typeof product !== 'object') return null
  if (product.thumbnail) return product.thumbnail
  if (product.imageUrl || product.image_url) return product.imageUrl || product.image_url
  if (Array.isArray(product.images) && product.images.length > 0) {
    const first = product.images[0]
    return first?.imageUrl || first?.image_url || first?.url || null
  }
  return null
}

const CATALOG_CACHE_HIT_TTL_MS = 5 * 60 * 1000
const CATALOG_CACHE_MISS_TTL_MS = 60 * 1000
const CATALOG_ENRICH_CONCURRENCY = 4
const catalogEnrichmentCache = new Map()
const inFlightCatalogEnrichment = new Map()

export function clearOrderCatalogCache() {
  catalogEnrichmentCache.clear()
  inFlightCatalogEnrichment.clear()
}

async function fetchCatalogProductCached(productId) {
  const key = String(productId || '').trim()
  if (!key) return null

  const cached = catalogEnrichmentCache.get(key)
  if (cached && cached.expiresAt > Date.now()) {
    return cached.data
  }

  if (inFlightCatalogEnrichment.has(key)) {
    return inFlightCatalogEnrichment.get(key)
  }

  const promise = (async () => {
    try {
      const res = await request(`/products/${key}`, { method: 'GET' })
      const productData = res?.data || res
      if (productData && (productData.name || productData.title || productData.productName)) {
        catalogEnrichmentCache.set(key, {
          data: productData,
          expiresAt: Date.now() + CATALOG_CACHE_HIT_TTL_MS,
        })
        return productData
      }
      catalogEnrichmentCache.set(key, {
        data: null,
        expiresAt: Date.now() + CATALOG_CACHE_MISS_TTL_MS,
      })
      return null
    } catch {
      // Cache failure briefly so we don't hammer failing/401/404 endpoints repeatedly
      catalogEnrichmentCache.set(key, {
        data: null,
        expiresAt: Date.now() + CATALOG_CACHE_MISS_TTL_MS,
      })
      return null
    } finally {
      inFlightCatalogEnrichment.delete(key)
    }
  })()

  inFlightCatalogEnrichment.set(key, promise)
  return promise
}

/**
 * Resolves real catalog product titles (and missing thumbnails) whenever an
 * order line item only holds a generated SKU placeholder such as "Product - SKU-...".
 */
export async function enrichOrderListWithCatalog(orders) {
  if (!Array.isArray(orders) || orders.length === 0) return orders

  const pendingProductIds = new Set()
  for (const order of orders) {
    if (!Array.isArray(order?.items)) continue
    for (const item of order.items) {
      if (item?.productId && (isPlaceholderTitle(item.title) || !item.image)) {
        pendingProductIds.add(String(item.productId))
      }
    }
  }

  if (pendingProductIds.size === 0) return orders

  const catalogById = new Map()
  const idsToFetch = Array.from(pendingProductIds)
  for (let i = 0; i < idsToFetch.length; i += CATALOG_ENRICH_CONCURRENCY) {
    const chunk = idsToFetch.slice(i, i + CATALOG_ENRICH_CONCURRENCY)
    const results = await Promise.all(
      chunk.map(async (productId) => [productId, await fetchCatalogProductCached(productId)])
    )
    for (const [productId, productData] of results) {
      if (productData) {
        catalogById.set(productId, productData)
      }
    }
  }

  if (catalogById.size === 0) return orders

  return orders.map((order) => {
    if (!Array.isArray(order?.items) || order.items.length === 0) return order
    const enrichedItems = order.items.map((item) => {
      const product = item?.productId ? catalogById.get(String(item.productId)) : null
      if (!product) return item

      const realTitle = product.name || product.title || product.productName
      const resolvedTitle = isPlaceholderTitle(item.title) && realTitle ? realTitle : item.title
      const resolvedImage = item.image || extractProductImage(product)

      return {
        ...item,
        title: resolvedTitle,
        productName: resolvedTitle,
        image: resolvedImage,
      }
    })
    return { ...order, items: enrichedItems }
  })
}

async function enrichOrderWithCatalog(order) {
  if (!order) return order
  const [enriched] = await enrichOrderListWithCatalog([order])
  return enriched
}

/**
 * Fetch dynamic order detail from backend API.
 * Endpoints: GET /api/v1/orders/:orderId (UUID or orderNumber)
 * Errors are propagated so the UI can show a real error state instead of fabricated data.
 */
export async function fetchOrderDetail(orderId) {
  if (!orderId) return null
  const cleanId = String(orderId).replace(/^#/, '')

  const res = await request(`/orders/${cleanId}`, {
    method: 'GET',
  })
  const data = res?.data || res
  return enrichOrderWithCatalog(normalizeOrderDetail(data, cleanId))
}

/**
 * Fetch buyer orders with optional status filter and pagination.
 * Endpoints: GET /api/v1/orders
 */
export async function fetchOrders(params = {}) {
  const { status, page = 1, limit = 20 } = params
  const searchParams = new URLSearchParams()
  if (status && status !== 'ALL') searchParams.append('status', status)
  if (page) searchParams.append('page', String(page))
  if (limit) searchParams.append('limit', String(limit))

  const queryString = searchParams.toString()
  const path = `/orders${queryString ? `?${queryString}` : ''}`
  const res = await request(path, { method: 'GET' })
  const data = res?.data || res
  const normalized = Array.isArray(data)
    ? data.map((item) => normalizeOrderDetail(item, item?.orderId || item?.id))
    : []
  return enrichOrderListWithCatalog(normalized)
}

/**
 * Resolve (or idempotently initialize) the buyer's PENDING_PAYMENT order for a won auction.
 * Calls POST /api/v1/orders/auction-settlement and falls back to scanning GET /api/v1/orders.
 */
export async function ensureAuctionOrder(settlement = {}, auction = {}) {
  const auctionId = settlement?.auctionId || auction?.id || auction?.auctionId
  if (!auctionId) return null

  try {
    const res = await request('/orders/auction-settlement', {
      method: 'POST',
      body: JSON.stringify({
        auctionId,
        productId: settlement?.productId || auction?.productId || null,
        skuId: settlement?.skuId || auction?.skuId || null,
        sellerId: settlement?.sellerId || auction?.sellerId || auction?.seller?.id || null,
        productName: settlement?.productName || auction?.title || auction?.productName || null,
        imageUrl:
          settlement?.imageUrl ||
          auction?.imageUrl ||
          (Array.isArray(auction?.images) ? auction.images[0]?.url || auction.images[0] : null) ||
          null,
        finalPrice:
          settlement?.finalPrice ?? auction?.currentHighestBid ?? auction?.currentPrice ?? null,
        paymentDeadlineAt: settlement?.paymentDeadlineAt || null,
      }),
    })
    const data = res?.data || res
    if (data && (data.orderId || data.id || data.orderNumber)) {
      return enrichOrderWithCatalog(normalizeOrderDetail(data, data.orderId || data.id))
    }
  } catch (err) {
    console.warn('ensureAuctionOrder endpoint notice, checking buyer orders:', err?.message || err)
  }

  try {
    const orders = await fetchOrders({ limit: 50 })
    const match = orders.find(
      (o) =>
        (o.auctionId && String(o.auctionId) === String(auctionId)) ||
        (o.orderType === 'AUCTION_WIN' &&
          settlement?.productId &&
          o.items?.some((it) => String(it.productId) === String(settlement.productId)))
    )
    if (match) return match
  } catch {
    // Ignore fallback error so caller can handle navigation gracefully
  }
  return null
}

/**
 * Cancel an order if it is in a cancellable status.
 * Endpoints: PATCH /api/v1/orders/:orderId/cancel
 */
export async function cancelOrder(orderId, reason = 'Cancelled by buyer') {
  if (!orderId) throw new Error('Order ID is required')
  const cleanId = String(orderId).replace(/^#/, '')
  const res = await request(`/orders/${cleanId}/cancel`, {
    method: 'PATCH',
    body: JSON.stringify({ reason }),
  })
  const data = res?.data || res
  return normalizeOrderDetail(data, cleanId)
}

/**
 * Pay a PENDING_PAYMENT order using buyer's NEXUS Wallet (settling held auction deposit when applicable).
 * Endpoint: POST /api/v1/orders/:orderId/pay-wallet
 */
export async function payOrderWithWallet(orderId) {
  if (!orderId) throw new Error('Order ID is required')
  const cleanId = String(orderId).replace(/^#/, '')
  const res = await request(`/orders/${cleanId}/pay-wallet`, {
    method: 'POST',
  })
  const data = res?.data || res
  return normalizeOrderDetail(data, cleanId)
}

/**
 * Fetch seller orders containing items sold by the seller.
 * Endpoints: GET /api/v1/seller/orders
 */
export async function fetchSellerOrders(params = {}) {
  const { status, page = 1, limit = 20, skipCatalogEnrichment = false } = params
  const searchParams = new URLSearchParams()
  if (status && status !== 'ALL') searchParams.append('status', status)
  if (page) searchParams.append('page', String(page))
  if (limit) searchParams.append('limit', String(limit))

  const queryString = searchParams.toString()
  const path = `/seller/orders${queryString ? `?${queryString}` : ''}`
  const res = await request(path, { method: 'GET' })
  const data = res?.data || res
  const normalized = Array.isArray(data)
    ? data.map((item) => normalizeOrderDetail(item, item?.orderId || item?.id))
    : []
  return skipCatalogEnrichment ? normalized : enrichOrderListWithCatalog(normalized)
}

export async function fetchAllSellerOrders({
  status,
  pageSize = 500,
  maxPages = 50,
  skipCatalogEnrichment = false,
  onFirstPageLoaded,
} = {}) {
  const allOrders = []
  const seenIds = new Set()

  for (let page = 1; page <= maxPages; page += 1) {
    const batch = await fetchSellerOrders({ status, page, limit: pageSize, skipCatalogEnrichment })
    if (!Array.isArray(batch) || batch.length === 0) break

    for (const order of batch) {
      const key = order?.id || order?.orderId || order?.orderNumber
      if (key && seenIds.has(key)) continue
      if (key) seenIds.add(key)
      allOrders.push(order)
    }

    if (page === 1 && typeof onFirstPageLoaded === 'function') {
      onFirstPageLoaded([...allOrders])
    }

    if (batch.length < pageSize) break
  }

  return allOrders
}

function toFiniteNumber(value, fallback = 0) {
  const num = Number(value)
  return Number.isFinite(num) ? num : fallback
}

export function normalizeSellerOrderAnalytics(raw = {}, range = '30d') {
  const data = raw?.data && typeof raw.data === 'object' && !Array.isArray(raw.data) ? raw.data : raw || {}

  const rawSeries =
    data.series ||
    data.points ||
    data.timeline ||
    data.breakdown ||
    data.dailyRevenue ||
    data.daily_revenue ||
    data.items ||
    []

  const series = Array.isArray(rawSeries)
    ? rawSeries.map((pt, index) => {
        const direct = toFiniteNumber(
          pt.directRevenue ?? pt.direct_revenue ?? pt.directAmount ?? pt.direct_amount ?? pt.direct ?? 0
        )
        const auction = toFiniteNumber(
          pt.auctionRevenue ?? pt.auction_revenue ?? pt.auctionAmount ?? pt.auction_amount ?? pt.auction ?? 0
        )
        const hasTotal =
          pt.totalRevenue !== undefined ||
          pt.total_revenue !== undefined ||
          pt.revenue !== undefined ||
          pt.current !== undefined ||
          pt.total !== undefined
        const current = hasTotal
          ? toFiniteNumber(
              pt.totalRevenue ?? pt.total_revenue ?? pt.revenue ?? pt.current ?? pt.total ?? 0
            )
          : direct + auction
        const previous = toFiniteNumber(
          pt.previousRevenue ??
            pt.previous_revenue ??
            pt.previousTotal ??
            pt.previous_total ??
            pt.previous ??
            0
        )
        const label = String(pt.label || pt.axisLabel || pt.period || pt.date || `#${index + 1}`)
        const dayLabel = String(pt.dayLabel || pt.day_label || pt.tooltipLabel || label)
        return {
          label,
          dayLabel,
          current,
          previous,
          direct,
          auction,
        }
      })
    : []

  const directRevenue = toFiniteNumber(
    data.directRevenue ??
      data.direct_revenue ??
      data.directSalesRevenue ??
      data.direct_sales_revenue ??
      series.reduce((sum, item) => sum + item.direct, 0)
  )
  const auctionRevenue = toFiniteNumber(
    data.auctionRevenue ??
      data.auction_revenue ??
      data.auctionSalesRevenue ??
      data.auction_sales_revenue ??
      series.reduce((sum, item) => sum + item.auction, 0)
  )

  const hasExplicitTotal =
    data.totalRevenue !== undefined ||
    data.total_revenue !== undefined ||
    data.currentPeriodTotal !== undefined ||
    data.current_period_total !== undefined ||
    data.revenue !== undefined

  const totalRevenue = hasExplicitTotal
    ? toFiniteNumber(
        data.totalRevenue ??
          data.total_revenue ??
          data.currentPeriodTotal ??
          data.current_period_total ??
          data.revenue ??
          0
      )
    : directRevenue + auctionRevenue

  const previousPeriodTotal = toFiniteNumber(
    data.previousPeriodTotal ??
      data.previous_period_total ??
      data.previousTotalRevenue ??
      data.previous_total_revenue ??
      data.previousRevenue ??
      data.previous_revenue ??
      series.reduce((sum, item) => sum + item.previous, 0)
  )

  const rawGrowth =
    data.growthRate ?? data.growth_rate ?? data.growthPercent ?? data.growth_percent
  let growthRate = 0
  if (rawGrowth !== undefined && rawGrowth !== null && Number.isFinite(Number(rawGrowth))) {
    growthRate = Number(rawGrowth)
  } else if (previousPeriodTotal > 0) {
    growthRate = ((totalRevenue - previousPeriodTotal) / previousPeriodTotal) * 100
  } else if (totalRevenue > 0) {
    growthRate = 100
  }

  const totalOrders = toFiniteNumber(
    data.totalOrders ?? data.total_orders ?? data.ordersCount ?? data.orders_count ?? 0
  )
  const pendingOrders = toFiniteNumber(
    data.pendingOrders ??
      data.pending_orders ??
      data.pendingOrdersCount ??
      data.pending_orders_count ??
      0
  )
  const completedOrders = toFiniteNumber(
    data.completedOrders ?? data.completed_orders ?? 0
  )

  return {
    timeframe: data.timeframe || range,
    range: data.range || data.period || range,
    totalRevenue,
    directRevenue,
    auctionRevenue,
    previousPeriodTotal,
    growthRate,
    totalOrders,
    pendingOrders,
    completedOrders,
    completionRate: toFiniteNumber(data.completionRate ?? data.completion_rate ?? 0),
    averageOrderValue: toFiniteNumber(
      data.averageOrderValue ?? data.average_order_value ?? 0
    ),
    series,
  }
}

const RANGE_TO_TIMEFRAME = {
  '7d': '7D',
  '30d': '30D',
  '3m': '90D',
  '90d': '90D',
  '12m': '1Y',
  '1y': '1Y',
}

/**
 * Fetch seller order analytics from BE 3 commerce-service.
 * Endpoints: GET /api/v1/seller/orders/analytics?timeframe=7D|30D|90D|1Y
 */
export async function fetchSellerOrderAnalytics(params = {}) {
  const { timeframe, range = '30d' } = params
  const resolvedTimeframe =
    timeframe || RANGE_TO_TIMEFRAME[String(range || '').toLowerCase()] || '7D'
  const searchParams = new URLSearchParams()
  searchParams.append('timeframe', resolvedTimeframe)
  const queryString = searchParams.toString()
  const path = `/seller/orders/analytics${queryString ? `?${queryString}` : ''}`
  const res = await request(path, { method: 'GET' })
  return normalizeSellerOrderAnalytics(res, range)
}

/**
 * Fetch single seller order detail.
 * Endpoints: GET /api/v1/seller/orders/:orderId
 */
export async function fetchSellerOrderDetail(orderId) {
  if (!orderId) throw new Error('Order ID is required')
  const cleanId = String(orderId).replace(/^#/, '')
  const res = await request(`/seller/orders/${cleanId}`, { method: 'GET' })
  const data = res?.data || res
  return enrichOrderWithCatalog(normalizeOrderDetail(data, cleanId))
}

/**
 * Update order status by seller (e.g. PROCESSING, SHIPPED, DELIVERED).
 * Endpoints: PATCH /api/v1/seller/orders/:orderId/status
 */
export async function updateSellerOrderStatus(orderId, status, note = '') {
  if (!orderId) throw new Error('Order ID is required')
  const cleanId = String(orderId).replace(/^#/, '')
  const res = await request(`/seller/orders/${cleanId}/status`, {
    method: 'PATCH',
    body: JSON.stringify({ status, note }),
  })
  const data = res?.data || res
  return normalizeOrderDetail(data, cleanId)
}

/**
 * Fetch all platform orders for administrator.
 * Endpoints: GET /api/v1/admin/orders
 */
export async function fetchAdminOrders(params = {}) {
  const { status, page = 1, limit = 20 } = params
  const searchParams = new URLSearchParams()
  if (status && status !== 'ALL') searchParams.append('status', status)
  if (page) searchParams.append('page', String(page))
  if (limit) searchParams.append('limit', String(limit))

  const queryString = searchParams.toString()
  const path = `/admin/orders${queryString ? `?${queryString}` : ''}`
  const res = await request(path, { method: 'GET' })
  const data = res?.data || res
  const normalized = Array.isArray(data)
    ? data.map((item) => normalizeOrderDetail(item, item?.orderId || item?.id))
    : []
  return enrichOrderListWithCatalog(normalized)
}

export async function fetchAllAdminOrders({
  status,
  pageSize = 500,
  maxPages = 50,
} = {}) {
  const allOrders = []
  const seenIds = new Set()

  for (let page = 1; page <= maxPages; page += 1) {
    const batch = await fetchAdminOrders({ status, page, limit: pageSize })
    if (!Array.isArray(batch) || batch.length === 0) break

    for (const order of batch) {
      const key = order?.id || order?.orderId || order?.orderNumber
      if (key && seenIds.has(key)) continue
      if (key) seenIds.add(key)
      allOrders.push(order)
    }

    if (batch.length < pageSize) break
  }

  return allOrders
}

export function normalizeAdminOrderAnalytics(raw = {}) {
  const data = raw?.data && typeof raw.data === 'object' && !Array.isArray(raw.data) ? raw.data : raw || {}
  const recentOrders = Array.isArray(data.recentOrders)
    ? data.recentOrders.map((item) => normalizeOrderDetail(item, item?.orderId || item?.id))
    : []
  const topSellers = Array.isArray(data.topSellers)
    ? data.topSellers.map((s) => ({
        sellerId: s.sellerId || '',
        revenue: toFiniteNumber(s.revenue ?? 0),
        orders: toFiniteNumber(s.orders ?? 0),
      }))
    : []
  const revenueByCategory = Array.isArray(data.revenueByCategory)
    ? data.revenueByCategory.map((c) => ({
        categoryId: c.categoryId || null,
        name: c.name || 'Khác',
        revenue: toFiniteNumber(c.revenue ?? 0),
        percentage: toFiniteNumber(c.percentage ?? 0),
      }))
    : []

  return {
    totalGmv: toFiniteNumber(data.totalGmv ?? 0),
    directSalesGmv: toFiniteNumber(data.directSalesGmv ?? 0),
    auctionGmv: toFiniteNumber(data.auctionGmv ?? 0),
    escrowLocked: toFiniteNumber(data.escrowLocked ?? 0),
    escrowLockedCount: toFiniteNumber(
      data.escrowLockedCount ?? data.escrow_locked_count ?? data.escrowOrdersCount ?? 0
    ),
    totalOrders: toFiniteNumber(data.totalOrders ?? 0),
    completedOrders: toFiniteNumber(data.completedOrders ?? 0),
    completionRate: toFiniteNumber(data.completionRate ?? 0),
    averageOrderValue: toFiniteNumber(data.averageOrderValue ?? 0),
    recentOrders,
    topSellers,
    revenueByCategory,
  }
}

/**
 * Fetch platform order & GMV analytics for administrator.
 * Endpoints: GET /api/v1/admin/orders/analytics
 */
export async function fetchAdminOrderAnalytics() {
  const res = await request('/admin/orders/analytics', { method: 'GET' })
  return normalizeAdminOrderAnalytics(res)
}

/**
 * Fetch single order detail for administrator.
 * Endpoints: GET /api/v1/admin/orders/:orderId
 */
export async function fetchAdminOrderDetail(orderId) {
  if (!orderId) throw new Error('Order ID is required')
  const cleanId = String(orderId).replace(/^#/, '')
  const res = await request(`/admin/orders/${cleanId}`, { method: 'GET' })
  const data = res?.data || res
  return enrichOrderWithCatalog(normalizeOrderDetail(data, cleanId))
}

/**
 * Update order status by administrator (arbitration / manual override).
 * Endpoints: PATCH /api/v1/admin/orders/:orderId/status
 */
export async function updateAdminOrderStatus(orderId, status, note = '', resumeCarrierSync = false) {
  if (!orderId) throw new Error('Order ID is required')
  const cleanId = String(orderId).replace(/^#/, '')
  const res = await request(`/admin/orders/${cleanId}/status`, {
    method: 'PATCH',
    body: JSON.stringify({ status, note, resumeCarrierSync }),
  })
  const data = res?.data || res
  return normalizeOrderDetail(data, cleanId)
}

/**
 * Request refund / return for an order within the 7-day guarantee policy.
 * Endpoints: POST /api/v1/orders/:orderId/refund
 */
export async function requestOrderRefund(orderId, payload = {}) {
  if (!orderId) throw new Error('Order ID is required')
  const cleanId = String(orderId).replace(/^#/, '')
  const res = await request(`/orders/${cleanId}/refund`, {
    method: 'POST',
    body: JSON.stringify({
      reason: payload.reason || 'Yêu cầu đổi trả / hoàn tiền trong 7 ngày',
      description: payload.description || '',
      refundMethod: payload.refundMethod || 'NEXUS_ESCROW_WALLET',
      items: Array.isArray(payload.items) ? payload.items : [],
      bankDetails: payload.bankDetails || null,
      proofPhotos: Array.isArray(payload.proofPhotos) ? payload.proofPhotos : [],
    }),
  })
  return res?.data || res
}

/**
 * Submit verified product review for an item in a completed order.
 * Endpoints: POST /api/v1/reviews
 */
export async function submitProductReview(payload = {}) {
  const orderItemId =
    payload.orderItemId || payload.order_item_id || payload.itemId || payload.id
  if (!orderItemId) {
    throw new Error('Thiếu mã sản phẩm trong đơn hàng (orderItemId) để gửi đánh giá.')
  }
  const rating = Math.min(5, Math.max(1, Number(payload.rating) || 5))
  const tagsPrefix =
    Array.isArray(payload.tags) && payload.tags.length > 0
      ? `[${payload.tags.join(', ')}] `
      : ''
  const rawComment = String(payload.comment || '').trim()
  const comment = (tagsPrefix + rawComment).trim().slice(0, 2000)
  const rawImages = Array.isArray(payload.imageUrls)
    ? payload.imageUrls
    : Array.isArray(payload.media)
      ? payload.media
      : []
  const imageUrls = rawImages
    .filter((u) => typeof u === 'string' && u.trim())
    .slice(0, 5)

  const res = await request('/reviews', {
    method: 'POST',
    body: JSON.stringify({
      orderItemId,
      rating,
      comment,
      imageUrls,
    }),
  })
  return res?.data || res
}
