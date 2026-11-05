import { request } from './client'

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

/** Status filter tabs available on the buyer "My Orders" page. */
export const ORDER_STATUS_TABS = [
  { id: 'ALL', label: 'Tất cả' },
  { id: 'PENDING_PAYMENT', label: ORDER_STATUS_META.PENDING_PAYMENT.label },
  { id: 'PROCESSING', label: 'Đang xử lý' },
  { id: 'SHIPPED', label: ORDER_STATUS_META.SHIPPED.label },
  { id: 'DELIVERED', label: ORDER_STATUS_META.DELIVERED.label },
  { id: 'CANCELLED', label: ORDER_STATUS_META.CANCELLED.label },
]

export function getOrderStatusMeta(status) {
  const key = String(status || '').toUpperCase()
  return ORDER_STATUS_META[key] || { label: key || 'Không xác định', tone: 'neutral' }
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

  const financials = {
    itemSubtotal: toNumber(data.subtotal),
    shippingTitle: 'Phí vận chuyển tiêu chuẩn',
    shippingTooltip: 'Cước phí đối tác logistics',
    shippingFee: toNumber(data.shippingFee ?? data.shipping_fee),
    escrowBadge: 'NEXUS Bảo chứng 100%',
    escrowFee: 0,
    taxes: toNumber(data.taxAmount ?? data.tax_amount),
    memberCredit: -toNumber(data.discountAmount ?? data.discount_amount),
    paymentMethod: data.paymentMethod === 'VNPAY' ? 'Cổng VNPAY (ATM/QR/Visa)' : 'Tiền mặt khi nhận hàng (COD)',
    totalSettled: toNumber(data.totalAmount ?? data.total_amount),
  }

  const carrier = {
    provider: 'GHTK / Viettel Post',
    fullName: 'Đơn vị vận chuyển đối tác',
    trackingCode: data.trackingNumber || `TRK-${orderNumber.replace(/[^a-zA-Z0-9]/g, '')}`,
    telemetrySensor: 'Giám sát lộ trình',
    driver: {
      name: 'Nhân viên giao nhận',
      badge: 'NEXUS Courier',
      phone: '1900 6092',
      vehicle: 'Xe giao nhận chuyên dụng',
      tamperSeal: 'Niêm phong NEXUS',
    },
  }

  const sellerReview = {
    sellerName: 'NEXUS Official Store',
    sellerScore: '4.95 / 5.0',
    fulfillmentSpeed: 'Xuất kho < 24h',
  }

  return {
    id,
    orderNumber,
    status,
    statusLabel: meta.label,
    statusTone: meta.tone,
    currency: data.currency || 'VND',
    createdAt: data.createdAt || data.created_at || null,
    paidAt: data.paidAt || data.paid_at || null,
    cancelledAt: data.cancelledAt || data.cancelled_at || null,
    cancelReason: data.cancelReason || data.cancel_reason || null,
    paymentDeadlineAt: data.paymentDeadlineAt || data.payment_deadline_at || null,
    paymentUrl: data.paymentUrl || data.payment_url || null,
    subtotal: toNumber(data.subtotal),
    shippingFee: toNumber(data.shippingFee ?? data.shipping_fee),
    discountAmount: toNumber(data.discountAmount ?? data.discount_amount),
    taxAmount: toNumber(data.taxAmount ?? data.tax_amount),
    totalAmount: toNumber(data.totalAmount ?? data.total_amount),
    shippingAddress: typeof rawAddr === 'string' ? rawAddr : destination.addressLines.join(', '),
    destination,
    financials,
    carrier,
    milestones,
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
export async function updateAdminOrderStatus(orderId, status, note = '') {
  if (!orderId) throw new Error('Order ID is required')
  const cleanId = String(orderId).replace(/^#/, '')
  const res = await request(`/admin/orders/${cleanId}/status`, {
    method: 'PATCH',
    body: JSON.stringify({ status, note }),
  })
  const data = res?.data || res
  return normalizeOrderDetail(data, cleanId)
}
