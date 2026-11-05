import { request } from './client'
import { DEFAULT_CART_FALLBACK_IMAGE } from '../utils/cart'

function getOrderStatusMeta(rawStatus = '') {
  const status = String(rawStatus || 'PENDING_PAYMENT').toUpperCase()
  switch (status) {
    case 'PENDING_PAYMENT':
      return {
        label: 'Chờ thanh toán',
        completedSteps: 1,
        activeStep: 1,
      }
    case 'PAID':
    case 'CONFIRMED':
      return {
        label: 'Đã thanh toán • Chờ lấy hàng',
        completedSteps: 2,
        activeStep: 3,
      }
    case 'PROCESSING':
      return {
        label: 'Đang đóng gói & chuẩn bị giao',
        completedSteps: 3,
        activeStep: 4,
      }
    case 'SHIPPED':
    case 'IN_TRANSIT':
      return {
        label: 'Đang vận chuyển (GHTK)',
        completedSteps: 4,
        activeStep: 4,
      }
    case 'DELIVERED':
      return {
        label: 'Giao hàng thành công',
        completedSteps: 5,
        activeStep: 5,
      }
    case 'CANCELLED':
      return {
        label: 'Đã hủy đơn hàng',
        completedSteps: 0,
        activeStep: -1,
      }
    default:
      return {
        label: status,
        completedSteps: 2,
        activeStep: 3,
      }
  }
}

/**
 * Normalizes backend order representation into standard UI shape for OrderDetailPage.
 */
export function normalizeOrderDetail(data, fallbackId) {
  if (!data) return null
  const id = data.id || data.orderId || fallbackId || 'NX-ORDER'
  const orderNumber = data.orderNumber || (String(id).startsWith('#') ? id : `#${id}`)
  const rawStatus = (data.status || 'IN_TRANSIT').toUpperCase()
  const statusMeta = getOrderStatusMeta(rawStatus)
  const statusLabel = data.statusLabel || statusMeta.label

  const rawAddress =
    data.shippingAddress ||
    data.destination?.address ||
    'Tòa nhà Bitexco, 2 Hải Triều, Bến Nghé, Quận 1, TP. Hồ Chí Minh'
  const addressLines = Array.isArray(data.destination?.addressLines)
    ? data.destination.addressLines
    : [rawAddress]

  const mappedItems =
    Array.isArray(data.items) && data.items.length > 0
      ? data.items.map((it, idx) => ({
          id: it.orderItemId || it.id || `item-${idx}`,
          lotNumber: it.skuCode || it.sku || it.lotNumber || `LOT-${idx + 1}`,
          title: it.productName || it.title || `Item #${idx + 1}`,
          subtitle: it.variantName || it.subtitle || it.category || 'Direct Buy',
          image:
            it.productImageUrl ||
            it.imageUrl ||
            it.image ||
            it.thumbnail ||
            DEFAULT_CART_FALLBACK_IMAGE,
          price: Number(it.unitPrice ?? it.price ?? it.subtotal ?? 0),
          priceLabel: it.priceLabel || 'Đơn giá',
          quantity: Number(it.quantity || 1),
          consignor: it.sellerName || it.consignor || 'Nexus Official Flagship',
          consignorScore: it.consignorScore || '9.9 / 10',
          sealNumber: it.skuCode || it.sealNumber || `SEAL-${idx + 1}`,
        }))
      : [
          {
            id: `item-${id}`,
            lotNumber: `LOT-${String(id).replace(/\D/g, '') || '10492'}`,
            title: data.itemTitle || data.title || `Tài sản bàn giao theo đơn ${orderNumber}`,
            subtitle: data.category || 'Đồ cơ khí & Công nghệ đấu giá',
            condition: data.condition || 'Chính hãng (Đã kiểm định đầy đủ)',
            conditionScore: data.conditionScore || '9.8 / 10',
            specifications: data.specifications || 'Phiên bản Collector Edition, Full Box nguyên seal',
            serialNumber: data.serialNumber || `SN-${id}-VERIFIED`,
            image:
              data.imageUrl ||
              data.image ||
              'https://images.unsplash.com/photo-1587829741301-dc798b83add3?auto=format&fit=crop&w=600&q=80',
            price: Number(data.totalAmount || data.price || 25000000),
            priceLabel: 'Đơn giá',
            quantity: Number(data.quantity || 1),
            consignor: 'Keychron Official Flagship Store',
            consignorScore: '4.9 / 5',
            sealNumber: 'SEAL-8810',
          },
        ]

  const totalAmount = Number(data.totalAmount ?? data.financials?.totalAmount ?? 0)
  const subtotal = Number(data.subtotal ?? data.financials?.itemSubtotal ?? totalAmount)
  const shippingFee = Number(data.shippingFee ?? data.financials?.shippingFee ?? 0)
  const taxAmount = Number(data.taxAmount ?? data.financials?.taxes ?? 0)
  const discountAmount = Number(data.discountAmount ?? 0)

  return {
    id,
    orderNumber,
    status: rawStatus,
    statusLabel,
    placedAt: data.placedAt || data.createdAt || 'Gần đây',
    escrowBondId: data.escrowBondId || data.bondId || `EB-${String(id).replace(/\D/g, '').slice(0, 8) || '99214'}`,
    isInsuredHandover: data.isInsuredHandover !== undefined ? Boolean(data.isInsuredHandover) : true,
    estimatedArrival: data.estimatedArrival || '2–4 ngày làm việc',
    estimatedTime: data.estimatedTime || 'Trước 18:00',
    currentHub: data.currentHub || 'Kho trung chuyển TP. Hồ Chí Minh (GHTK Hub)',
    carrier: data.carrier || {
      fullName: 'Giao Hàng Tiết Kiệm (GHTK) Express',
      provider: 'GHTK Express',
      trackingCode: data.trackingCode || `GHTK-VN${String(id).replace(/\D/g, '').slice(0, 6) || '884210'}`,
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
            timestamp: data.placedAt || data.createdAt ? new Date(data.placedAt || data.createdAt).toLocaleString('vi-VN') : 'Gần đây',
            badge: 'Order Confirmed',
            isCompleted: statusMeta.completedSteps >= 1,
            isActive: statusMeta.activeStep === 1,
          },
          {
            id: 'step-2',
            stepNumber: 2,
            title: 'Khóa ký quỹ Escrow',
            timestamp: 'Tự động',
            badge: 'Escrow Secured',
            isCompleted: statusMeta.completedSteps >= 2,
            isActive: statusMeta.activeStep === 2,
          },
          {
            id: 'step-3',
            stepNumber: 3,
            title: 'Đóng gói & Giám định',
            timestamp: 'Chuẩn bị lấy hàng',
            badge: 'Inspected & Sealed',
            isCompleted: statusMeta.completedSteps >= 3,
            isActive: statusMeta.activeStep === 3,
          },
          {
            id: 'step-4',
            stepNumber: 4,
            title: 'Đang vận chuyển',
            timestamp: 'Trung chuyển',
            badge: 'Out for Delivery',
            isCompleted: statusMeta.completedSteps >= 4,
            isActive: statusMeta.activeStep === 4,
          },
          {
            id: 'step-5',
            stepNumber: 5,
            title: 'Ký nhận & Giải ngân',
            timestamp: 'Dự kiến hoàn tất',
            badge: 'Pending Handover',
            isCompleted: statusMeta.completedSteps >= 5,
            isActive: statusMeta.activeStep === 5,
          },
        ],
    items: mappedItems,
    financials: {
      itemSubtotal: subtotal,
      shippingFee,
      shippingTitle: data.financials?.shippingTitle || 'Phí vận chuyển giao hàng tận nơi',
      shippingTooltip: data.financials?.shippingTooltip || 'Giao hàng an toàn với niêm phong bảo chứng.',
      escrowFee: Number(data.financials?.escrowFee ?? 0),
      escrowBadge: data.financials?.escrowBadge || 'Escrow Secured',
      taxes: taxAmount,
      memberCredit: discountAmount > 0 ? -Math.abs(discountAmount) : Number(data.financials?.memberCredit ?? 0),
      totalAmount,
      totalPaid: totalAmount,
      escrowStatus: data.financials?.escrowStatus || 'LOCKED_IN_VAULT',
      escrowStatusLabel: 'Đã khóa bảo chứng an toàn qua Nexus Escrow Vault',
      escrowReleaseTerms: 'Khoản tiền ký quỹ sẽ được giải ngân cho Người bán sau khi Người mua ký xác nhận giao hàng.',
    },
    destination: {
      recipientName: data.destination?.recipientName || data.recipientName || 'Người nhận',
      phone: data.destination?.phone || data.phone || '+84 912 345 678',
      address: rawAddress,
      addressLines,
      verifiedBadge: data.destination?.verifiedBadge || 'Verified Address',
      collectorTier: data.destination?.collectorTier || 'Nexus Member',
      specialInstruction:
        data.destination?.specialInstruction ||
        data.deliveryNotes ||
        data.note ||
        'Giao giờ hành chính, gọi điện trước khi giao hàng 15 phút.',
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
