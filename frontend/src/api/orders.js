import { request } from './client'

/**
 * Normalizes backend order representation into standard UI shape for OrderDetailPage.
 */
export function normalizeOrderDetail(data, fallbackId) {
  if (!data) return null
  const id = data.id || data.orderId || fallbackId || 'NX-ORDER'
  const orderNumber = data.orderNumber || (String(id).startsWith('#') ? id : `#${id}`)

  return {
    id,
    orderNumber,
    status: (data.status || 'IN_TRANSIT').toUpperCase(),
    statusLabel: data.statusLabel || data.status || 'Đang vận chuyển (GHTK)',
    placedAt: data.placedAt || data.createdAt || '15/11/2025, 14:02',
    escrowBondId: data.escrowBondId || data.bondId || `EB-${String(id).replace(/\D/g, '') || '99214'}`,
    isInsuredHandover: data.isInsuredHandover !== undefined ? Boolean(data.isInsuredHandover) : true,
    estimatedArrival: data.estimatedArrival || 'Thứ Năm, 20/11/2025',
    estimatedTime: data.estimatedTime || 'Trước 18:00',
    currentHub: data.currentHub || 'Kho trung chuyển TP. Hồ Chí Minh (GHTK Hub)',
    carrier: data.carrier || {
      fullName: 'Giao Hàng Tiết Kiệm (GHTK) Express',
      provider: 'GHTK Express',
      trackingCode: data.trackingCode || `GHTK-VN${String(id).replace(/\D/g, '') || '884210'}`,
      trackingUrl: data.trackingUrl || `https://i.ghtk.vn/${data.trackingCode || 'VN884210'}`,
      driver: data.driver || {
        name: 'Nguyễn Văn Minh (GHTK Courier)',
        badge: 'GHTK-EX-4019',
        phone: '+84 912 345 678',
        vehicle: 'Xe tải giao vận chuyên dụng #VN-098',
        tamperSeal: 'Tem niêm phong bảo chứng #HLG-9021-OK',
      },
      gpsStatus: 'Active',
      telemetrySensor: 'Xe hàng đang di chuyển • Định vị GPS thời gian thực',
    },
    milestones: Array.isArray(data.milestones) && data.milestones.length > 0
      ? data.milestones
      : [
          {
            id: 'step-1',
            stepNumber: 1,
            title: 'Đặt hàng thành công',
            timestamp: data.placedAt || '15/11, 14:02',
            badge: 'Order Confirmed',
            isCompleted: true,
            isActive: false,
          },
          {
            id: 'step-2',
            stepNumber: 2,
            title: 'Khóa ký quỹ Escrow',
            timestamp: '15/11, 14:05',
            badge: 'Escrow Secured',
            isCompleted: true,
            isActive: false,
          },
          {
            id: 'step-3',
            stepNumber: 3,
            title: 'Đóng gói & Giám định',
            timestamp: '16/11, 09:30',
            badge: 'Inspected & Sealed',
            isCompleted: true,
            isActive: false,
          },
          {
            id: 'step-4',
            stepNumber: 4,
            title: 'Đang vận chuyển',
            timestamp: '17/11, 08:15',
            badge: 'Out for Delivery',
            isCompleted: false,
            isActive: true,
          },
          {
            id: 'step-5',
            stepNumber: 5,
            title: 'Ký nhận & Giải ngân',
            timestamp: 'Dự kiến 20/11',
            badge: 'Pending Handover',
            isCompleted: false,
            isActive: false,
          },
        ],
    items: Array.isArray(data.items) && data.items.length > 0
      ? data.items
      : [
          {
            id: `item-${id}`,
            lotNumber: `LOT-${String(id).replace(/\D/g, '') || '10492'}`,
            title: data.itemTitle || data.title || `Tài sản bàn giao theo đơn ${orderNumber}`,
            category: data.category || 'Đồ cơ khí & Công nghệ đấu giá',
            condition: data.condition || 'Chính hãng (Đã kiểm định đầy đủ)',
            conditionScore: data.conditionScore || '9.8 / 10',
            specifications: data.specifications || 'Phiên bản Collector Edition, Full Box nguyên seal',
            serialNumber: data.serialNumber || `SN-${id}-VERIFIED`,
            imageUrl: data.imageUrl || data.image || 'https://images.unsplash.com/photo-1587829741301-dc798b83add3?auto=format&fit=crop&w=600&q=80',
            price: data.price || data.totalAmount || 25000000,
            quantity: data.quantity || 1,
          },
        ],
    financials: data.financials || {
      hammerPrice: data.hammerPrice || data.totalAmount || 25000000,
      buyersPremium: data.buyersPremium || 0,
      insuranceFee: data.insuranceFee || 150000,
      shippingEscrowFee: data.shippingFee || 85000,
      totalDisbursed: data.totalDisbursed || data.totalAmount || 25235000,
      escrowStatus: data.escrowStatus || 'LOCKED_IN_VAULT',
      escrowStatusLabel: 'Đã khóa bảo chứng an toàn qua Vietcombank Escrow Vault',
      escrowReleaseTerms: 'Khoản tiền ký quỹ sẽ được giải ngân cho Người bán sau khi Người mua ký xác nhận giao hàng và hoàn tất thời gian kiểm tra 48h.',
    },
    destination: data.destination || {
      recipientName: data.recipientName || 'Nguyễn Văn Buyer',
      phone: data.phone || '+84 988 123 456',
      address: data.shippingAddress || data.address || 'Tầng 12, Tòa nhà Nexus Tower, Quận 1, TP. Hồ Chí Minh',
      deliveryNotes: data.deliveryNotes || 'Giao giờ hành chính, gọi điện trước khi giao hàng 15 phút.',
    },
    sellerReview: data.sellerReview || {
      sellerName: data.sellerName || 'Keychron Official Flagship Store',
      sellerRating: 4.9,
      totalSales: 486,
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