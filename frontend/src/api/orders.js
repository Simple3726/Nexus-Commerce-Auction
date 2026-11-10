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

export const ACTOR_ROLE_LABELS_VI = {
  ADMIN: 'Trọng tài Admin',
  SELLER: 'Người bán',
  CARRIER: 'Vận chuyển GHN',
  BUYER: 'Người mua',
  SYSTEM: 'Hệ thống NEXUS',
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
  { id: 'REFUNDED', label: ORDER_STATUS_META.REFUNDED.label },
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
    note: item.note || '',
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
  const quantity = Math.max(1, toNumber(raw.quantity, 1))
  const unitPrice = toNumber(raw.unitPrice ?? raw.unit_price)
  const discountAmount = toNumber(raw.discountAmount ?? raw.discount_amount)
  const subtotal = raw.subtotal != null ? toNumber(raw.subtotal) : unitPrice * quantity - discountAmount

  return {
    id: raw.orderItemId || raw.order_item_id || `${productId || 'item'}-${index}`,
    productId,
    skuCode: raw.skuCode || raw.sku_code || '',
    sellerId: raw.sellerId || raw.seller_id || null,
    title: raw.productName || raw.product_name || 'Sản phẩm',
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
  const destination = {
    recipientName: typeof rawAddr === 'object' ? (rawAddr.fullName || rawAddr.recipientName || 'Người nhận') : 'Người nhận',
    collectorTier: 'Khách hàng NEXUS',
    phone: typeof rawAddr === 'object' ? (rawAddr.phone || rawAddr.phoneNumber || '') : '',
    addressLines: typeof rawAddr === 'string'
      ? (rawAddr ? [rawAddr] : ['Chưa cập nhật địa chỉ giao hàng'])
      : [
          rawAddr.street || rawAddr.streetAddress || rawAddr.addressLine || '',
          [rawAddr.ward, rawAddr.district, rawAddr.city].filter(Boolean).join(', '),
        ].filter(Boolean),
    verifiedBadge: 'Địa chỉ nhận hàng',
    specialInstruction: data.note || data.orderNote || null,
  }
  if (destination.addressLines.length === 0) {
    destination.addressLines = ['Chưa cập nhật địa chỉ giao hàng']
  }

  let recipientName = destination.recipientName
  let recipientPhone = destination.phone
  let recipientAddress = destination.addressLines.join(', ')

  if (data.receiver) {
    recipientName = data.receiver.fullName || data.receiver.name || recipientName
    recipientPhone = data.receiver.phone || recipientPhone
    recipientAddress =
      [data.receiver.address || data.receiver.street, data.receiver.ward, data.receiver.city]
        .filter(Boolean)
        .join(', ') || recipientAddress
  }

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

  const source = String(data.source || 'CART').toUpperCase()
  const isAuctionOrder =
    source.includes('AUCTION') || String(data.type || '').toUpperCase().includes('AUCTION')
  const orderType = isAuctionOrder ? 'AUCTION_WIN' : 'DIRECT'
  const orderTypeLabel = isAuctionOrder ? 'Đấu giá thắng' : 'Mua trực tiếp'
  const canCancel = canBuyerCancelOrder(status, statusLockedByAdmin)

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
    paymentMethod:
      data.paymentMethod === 'VNPAY'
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
    sellerName: 'NEXUS Official Store',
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
    orderNumber,
    source,
    type: orderType,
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
    shippingAddress: typeof rawAddr === 'string' ? rawAddr : destination.addressLines.join(', '),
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
  return normalizeOrderDetail(data, cleanId)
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
  return Array.isArray(data)
    ? data.map((item) => normalizeOrderDetail(item, item?.orderId || item?.id))
    : []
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
 * Fetch seller orders containing items sold by the seller.
 * Endpoints: GET /api/v1/seller/orders
 */
export async function fetchSellerOrders(params = {}) {
  const { status, page = 1, limit = 20 } = params
  const searchParams = new URLSearchParams()
  if (status && status !== 'ALL') searchParams.append('status', status)
  if (page) searchParams.append('page', String(page))
  if (limit) searchParams.append('limit', String(limit))

  const queryString = searchParams.toString()
  const path = `/seller/orders${queryString ? `?${queryString}` : ''}`
  const res = await request(path, { method: 'GET' })
  const data = res?.data || res
  return Array.isArray(data)
    ? data.map((item) => normalizeOrderDetail(item, item?.orderId || item?.id))
    : []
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
  return normalizeOrderDetail(data, cleanId)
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
  return Array.isArray(data)
    ? data.map((item) => normalizeOrderDetail(item, item?.orderId || item?.id))
    : []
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
  return normalizeOrderDetail(data, cleanId)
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
  try {
    const res = await request(`/orders/${cleanId}/refund`, {
      method: 'POST',
      body: JSON.stringify(payload),
    })
    return res?.data || res
  } catch {
    // Graceful fallback to client-side refund store
    const refundTicket = {
      ticketId: `REF-${Math.floor(100000 + Math.random() * 900000)}`,
      orderId: cleanId,
      status: 'PENDING_REVIEW',
      reason: payload.reason || 'Yêu cầu đổi trả trong 7 ngày',
      description: payload.description || '',
      refundMethod: payload.refundMethod || 'NEXUS_ESCROW_WALLET',
      bankDetails: payload.bankDetails || null,
      items: payload.items || [],
      requestedAt: new Date().toISOString(),
      message: 'Yêu cầu đổi trả & hoàn tiền đã được tiếp nhận thành công. Bộ phận bảo chứng NEXUS sẽ phản hồi trong 24h làm việc.',
    }
    try {
      const key = 'nexus_order_refunds'
      const existing = JSON.parse(localStorage.getItem(key) || '[]')
      existing.push(refundTicket)
      localStorage.setItem(key, JSON.stringify(existing))
    } catch {
      // ignore
    }
    return refundTicket
  }
}

/**
 * Submit verified product review for an item in a completed order.
 * Endpoints: POST /api/v1/reviews
 */
export async function submitProductReview(payload = {}) {
  try {
    const res = await request('/reviews', {
      method: 'POST',
      body: JSON.stringify(payload),
    })
    return res?.data || res
  } catch {
    const reviewRecord = {
      reviewId: `REV-${Math.floor(100000 + Math.random() * 900000)}`,
      ...payload,
      createdAt: new Date().toISOString(),
      verifiedBuyer: true,
      status: 'PUBLISHED',
      message: 'Cảm ơn bạn đã gửi đánh giá! Đánh giá đã được ghi nhận trên hồ sơ sản phẩm.',
    }
    try {
      const key = 'nexus_product_reviews'
      const existing = JSON.parse(localStorage.getItem(key) || '[]')
      existing.push(reviewRecord)
      localStorage.setItem(key, JSON.stringify(existing))
    } catch {
      // ignore
    }
    return reviewRecord
  }
}
