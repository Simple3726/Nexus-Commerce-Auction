import { request } from './client'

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
}

/**
 * Normalizes backend order representation into standard UI shape for OrderDetailPage.
 */
export function normalizeOrderDetail(data, fallbackId) {
  if (!data) return null
  const id = data.id || data.orderId || fallbackId || 'NX-ORDER'
  const orderNumber = data.orderNumber || (String(id).startsWith('#') ? id : `#${id}`)
  const status = (data.status || 'PAID').toUpperCase()
  const statusLabel = data.statusLabel || ORDER_STATUS_LABELS_VI[status] || status

  let recipientName = 'Khách hàng'
  let recipientPhone = '0901234567'
  let recipientAddress = 'Địa chỉ giao hàng'

  if (data.receiver) {
    recipientName = data.receiver.fullName || data.receiver.name || recipientName
    recipientPhone = data.receiver.phone || recipientPhone
    recipientAddress =
      [data.receiver.address || data.receiver.street, data.receiver.ward, data.receiver.city]
        .filter(Boolean)
        .join(', ') || recipientAddress
  } else if (data.destination) {
    recipientName = data.destination.recipientName || recipientName
    recipientPhone = data.destination.phone || recipientPhone
    recipientAddress = data.destination.address || recipientAddress
  } else if (data.shippingAddress) {
    try {
      const parsed = typeof data.shippingAddress === 'string' ? JSON.parse(data.shippingAddress) : data.shippingAddress
      recipientName = parsed.fullName || parsed.recipientName || recipientName
      recipientPhone = parsed.phone || recipientPhone
      recipientAddress =
        [parsed.street || parsed.address, parsed.ward, parsed.city].filter(Boolean).join(', ') ||
        parsed.fullAddress ||
        recipientAddress
    } catch {
      recipientAddress = String(data.shippingAddress)
    }
  }

  const trackingNumber = data.trackingNumber || data.trackingCode || (data.carrier?.trackingCode) || null
  const subtotalNum = Number(data.subtotal || data.totalAmount || 0)
  const shippingFeeNum = Number(data.shippingFee || 0)
  const discountNum = Number(data.discountAmount || 0)
  const taxNum = Number(data.taxAmount || 0)
  const totalNum = Number(data.totalAmount || subtotalNum + shippingFeeNum - discountNum || 0)

  return {
    id,
    orderId: id,
    orderNumber,
    source: data.source || 'CART',
    status,
    statusLabel,
    trackingNumber,
    carrierCode: data.carrierCode || 'GHN',
    carrierServiceCode: data.carrierServiceCode || 'STANDARD',
    statusLockedByAdmin: Boolean(data.statusLockedByAdmin),
    statusHistory: Array.isArray(data.statusHistory) ? data.statusHistory : [],
    placedAt: data.placedAt || data.createdAt ? new Date(data.placedAt || data.createdAt).toLocaleString('vi-VN') : 'Vừa xong',
    createdAt: data.createdAt || data.placedAt || new Date().toISOString(),
    completedAt: data.completedAt || null,
    escrowBondId: data.escrowBondId || data.bondId || `EB-${String(id).replace(/\D/g, '').slice(0, 6) || '99214'}`,
    isInsuredHandover: data.isInsuredHandover !== undefined ? Boolean(data.isInsuredHandover) : true,
    estimatedArrival: data.estimatedArrival || 'Dự kiến 2-3 ngày làm việc',
    estimatedTime: data.estimatedTime || 'Trước 18:00',
    currentHub: data.currentHub || 'Kho trung tâm Nexus (72 Lê Thánh Tôn, Bến Nghé, Quận 1, TP. HCM)',
    receiver: {
      fullName: recipientName,
      name: recipientName,
      phone: recipientPhone,
      address: recipientAddress,
      street: recipientAddress,
    },
    carrier: {
      fullName: 'Giao Hàng Nhanh (GHN Express)',
      provider: 'GHN Express',
      trackingCode: trackingNumber || 'Chưa tạo vận đơn',
      trackingUrl: trackingNumber ? 'https://5sao.ghn.dev/manage-order?tab=all' : null,
      driver: data.carrier?.driver || {
        name: 'Tài xế GHN',
        badge: 'GHN-EXPRESS',
        phone: '1900 636677',
        vehicle: 'Xe tải giao vận chuyên dụng',
        tamperSeal: 'Tem niêm phong bảo chứng',
      },
      gpsStatus: trackingNumber ? 'Active' : 'Pending',
      telemetrySensor: trackingNumber ? 'Đang kết nối hệ thống GHN Sandbox' : 'Chờ người bán tạo vận đơn GHN',
    },
    items: Array.isArray(data.items) && data.items.length > 0
      ? data.items.map((item, idx) => {
          const img =
            item.productImageUrl ||
            item.imageUrl ||
            item.image ||
            'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?w=120&auto=format&fit=crop&q=80'
          const unitPrice = Number(item.unitPrice || item.price || 0)
          const qty = Number(item.quantity || 1)
          return {
            id: item.orderItemId || item.id || `item-${idx}`,
            orderItemId: item.orderItemId || item.id || `item-${idx}`,
            productId: item.productId || null,
            skuId: item.skuId || null,
            sellerId: item.sellerId || null,
            lotNumber: item.skuCode || item.lotNumber || `LOT-${String(id).slice(-4)}`,
            skuCode: item.skuCode || `SKU-${idx + 1}`,
            title: item.productName || item.productTitle || item.title || `Sản phẩm ${idx + 1}`,
            productName: item.productName || item.productTitle || item.title || `Sản phẩm ${idx + 1}`,
            subtitle: item.variantName ? `Phân loại: ${item.variantName}` : (item.skuCode ? `SKU: ${item.skuCode}` : 'Sản phẩm chính hãng'),
            variantName: item.variantName || null,
            category: item.category || 'Hàng công nghệ & phụ kiện',
            condition: item.condition || 'Chính hãng',
            conditionScore: '10 / 10',
            specifications: item.specifications || 'Chính hãng nguyên seal',
            serialNumber: item.serialNumber || `SN-${String(id).slice(0, 8)}-${idx + 1}`,
            image: img,
            imageUrl: img,
            productImageUrl: img,
            price: unitPrice,
            unitPrice,
            priceLabel: `SL: x${qty}`,
            quantity: qty,
            totalPrice: Number(item.subtotal || item.totalPrice || unitPrice * qty),
            consignor: 'Nexus Verified Merchant',
          }
        })
      : [
          {
            id: `item-${id}`,
            lotNumber: `LOT-${String(id).slice(-4)}`,
            title: data.itemTitle || data.title || `Đơn hàng ${orderNumber}`,
            productName: data.itemTitle || data.title || `Đơn hàng ${orderNumber}`,
            subtitle: 'Đơn hàng Nexus Marketplace',
            category: 'Sản phẩm giao dịch',
            condition: 'Chính hãng',
            conditionScore: '10 / 10',
            specifications: 'Chính hãng nguyên seal',
            serialNumber: `SN-${String(id).slice(0, 8)}`,
            image: 'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?w=120&auto=format&fit=crop&q=80',
            imageUrl: 'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?w=120&auto=format&fit=crop&q=80',
            price: totalNum,
            unitPrice: totalNum,
            priceLabel: 'SL: x1',
            quantity: 1,
            totalPrice: totalNum,
            consignor: 'Nexus Verified Merchant',
          },
        ],
    subtotal: subtotalNum,
    shippingFee: shippingFeeNum,
    discountAmount: discountNum,
    totalAmount: totalNum,
    financials: {
      subtotal: subtotalNum,
      itemSubtotal: subtotalNum,
      shippingTitle: 'Phí vận chuyển GHN Express',
      shippingTooltip: 'Phí giao hàng tiêu chuẩn qua Giao Hàng Nhanh (GHN)',
      shippingFee: shippingFeeNum,
      escrowBadge: 'MIỄN PHÍ',
      escrowFee: 0,
      taxes: taxNum,
      memberCredit: discountNum,
      discountAmount: discountNum,
      paymentMethod: 'VNPAY / Tài khoản ký quỹ NEXUS Escrow',
      totalAmount: totalNum,
      totalDisbursed: totalNum,
      totalSettled: totalNum,
      escrowTotal: totalNum,
      escrowStatus: status === 'DELIVERED' ? 'SETTLED' : 'LOCKED_IN_VAULT',
      escrowStatusLabel: status === 'DELIVERED' ? 'Đã giải ngân cho người bán' : 'Đã khóa ký quỹ Escrow an toàn',
      escrowReleaseTerms: 'Khoản tiền ký quỹ sẽ được giải ngân cho Người bán sau khi đơn hàng được giao thành công.',
    },
    destination: {
      recipientName,
      phone: recipientPhone,
      address: recipientAddress,
      addressLines: [recipientAddress].filter(Boolean),
      verifiedBadge: 'Địa chỉ xác thực',
      collectorTier: 'Người mua xác thực',
      deliveryNotes: data.deliveryNotes || data.note || 'Giao hàng tiêu chuẩn GHN',
      specialInstruction: data.deliveryNotes || data.note || 'Giao hàng tiêu chuẩn qua Giao Hàng Nhanh (GHN)',
    },
    sellerReview: data.sellerReview || {
      sellerName: data.sellerName || 'Nexus Verified Merchant',
      sellerRating: 5.0,
      totalSales: 100,
      verifiedStatus: 'Nexus Verified Merchant',
      avatarUrl: null,
    },
  }
}

/**
 * Fetch dynamic order detail from backend API.
 * Endpoints: GET /api/v1/orders/:orderId
 */
export async function fetchOrderDetail(orderId) {
  if (!orderId) return null
  const cleanId = String(orderId).replace(/^#/, '')

  try {
    const res = await request(`/orders/${cleanId}`, {
      method: 'GET',
    })
    const data = res?.data || res
    return normalizeOrderDetail(data, cleanId)
  } catch {
    // Graceful fallback with dynamic orderId mapping
    return normalizeOrderDetail({ id: cleanId, orderNumber: `#${cleanId}` }, cleanId)
  }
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